import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, signInWithEmailAndPassword, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getDatabase, ref, get, set, update, push, onValue, query, orderByChild, limitToLast, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-database.js";

/*
  ISI firebaseConfig.apiKey dan firebaseConfig.appId dari Firebase Console > Project settings.
  databaseURL sudah diisi sesuai project GPS Tracker milikmu.
  Jangan masukkan password Firebase ke source code.
*/
const firebaseConfig = {
  apiKey: "AIzaSyBvrtD2M1ygYbCSbrpWkQzQV0tMMF_LAsk",
  authDomain: "gps-tracker-962db.firebaseapp.com",
  databaseURL: "https://gps-tracker-962db-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "gps-tracker-962db",
  storageBucket: "gps-tracker-962db.firebasestorage.app",
  messagingSenderId: "262342836223",
  appId: "1:262342836223:web:50b2ab627ec7eff1c4b1ca",
  measurementId: "G-P9ES12YPPQ"
};

const TRACKER_ID = "CHRONOS_01";
const SEND_INTERVAL_MS = 10000; // 10 detik; browser harus tetap aktif
const MAX_ACCURACY_METERS = 100; // abaikan fix yang sangat tidak akurat
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getDatabase(app);

const $ = id => document.getElementById(id);
let watchId = null, lastSentAt = 0, lastPosition = null;
let stopCurrentListener = null, stopHistoryListener = null;
let map, marker, pathLine;

function setBadge(text, ok=false) {
  $("cloudBadge").textContent = text;
  $("cloudBadge").className = "badge " + (ok ? "good" : "bad");
}
function showMessage(id, text) { $(id).textContent = text; }

function initMap() {
  if (map) return;
  map = L.map("map").setView([-2.5, 118], 5);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19, attribution: '&copy; OpenStreetMap contributors'
  }).addTo(map);
  pathLine = L.polyline([], {color:"#38bdf8", weight:4}).addTo(map);
}
function trackerRef(uid) { return ref(db, `trackers/${TRACKER_ID}`); }

async function ensureOwner(uid) {
  const ownerRef = ref(db, `trackers/${TRACKER_ID}/ownerUid`);
  const snap = await get(ownerRef);
  if (!snap.exists()) {
    await set(ownerRef, uid);
  } else if (snap.val() !== uid) {
    throw new Error("Tracker ini sudah terdaftar untuk akun Firebase lain.");
  }
}

function listenTracker(uid) {
  initMap();
  if (stopCurrentListener) stopCurrentListener();
  if (stopHistoryListener) stopHistoryListener();

  stopCurrentListener = onValue(ref(db, `trackers/${TRACKER_ID}/current`), snap => {
    const p = snap.val();
    if (!p || typeof p.latitude !== "number" || typeof p.longitude !== "number") return;
    updateDisplay(p);
    const point = [p.latitude, p.longitude];
    marker ? marker.setLatLng(point) : marker = L.marker(point).addTo(map).bindPopup("Lokasi GPS Tracker");
    map.setView(point, Math.max(map.getZoom(), 15));
  }, err => setBadge("DATABASE ERROR", false));

  const historyQuery = query(ref(db, `trackers/${TRACKER_ID}/history`), orderByChild("timestamp"), limitToLast(500));
  stopHistoryListener = onValue(historyQuery, snap => {
    const items = [];
    snap.forEach(child => { const v = child.val(); if (v && Number.isFinite(v.latitude) && Number.isFinite(v.longitude)) items.push(v); });
    items.sort((a,b) => (a.timestamp || 0) - (b.timestamp || 0));
    pathLine.setLatLngs(items.map(p => [p.latitude,p.longitude]));
    $("historyList").innerHTML = items.slice().reverse().slice(0,25).map(p =>
      `<div>${new Date(p.timestamp || Date.now()).toLocaleString("id-ID")} · ${p.latitude.toFixed(6)}, ${p.longitude.toFixed(6)} · ${Number(p.speed || 0).toFixed(1)} km/j</div>`
    ).join("") || "Belum ada data.";
  }, err => showMessage("trackingMessage", "Gagal membaca riwayat: " + err.message));
}

function updateDisplay(p) {
  $("lat").textContent = Number(p.latitude).toFixed(6);
  $("lng").textContent = Number(p.longitude).toFixed(6);
  $("speed").textContent = `${Number(p.speed || 0).toFixed(1)} km/j`;
  $("accuracy").textContent = `${Number(p.accuracy || 0).toFixed(0)} m`;
  $("updated").textContent = new Date(p.timestamp || Date.now()).toLocaleTimeString("id-ID");
}

async function savePosition(position) {
  const c = position.coords;
  const now = Date.now();
  lastPosition = { latitude: c.latitude, longitude: c.longitude };
  $("gpsStatus").textContent = "GPS aktif";
  $("accuracy").textContent = `${Math.round(c.accuracy)} m`;
  $("lat").textContent = c.latitude.toFixed(6);
  $("lng").textContent = c.longitude.toFixed(6);
  $("speed").textContent = `${Math.max(0, (c.speed || 0) * 3.6).toFixed(1)} km/j`;
  if (c.accuracy > MAX_ACCURACY_METERS) {
    showMessage("trackingMessage", `GPS terbaca, tetapi akurasi ${Math.round(c.accuracy)} m. Menunggu sinyal lebih baik.`);
    return;
  }
  if (now - lastSentAt < SEND_INTERVAL_MS) return;
  const user = auth.currentUser;
  if (!user) return;
  const payload = {
    latitude: c.latitude,
    longitude: c.longitude,
    speed: Math.max(0, (c.speed || 0) * 3.6),
    accuracy: c.accuracy,
    heading: c.heading == null ? null : c.heading,
    timestamp: now
  };
try {
  await update(
    ref(db, `trackers/${TRACKER_ID}/current`),
    payload
  );
} catch (e) {
  setBadge("UPLOAD ERROR", false);
  showMessage(
    "trackingMessage",
    "GAGAL MENULIS CURRENT: " + e.code + " - " + e.message
  );
  return;
}

try {
  await set(
    push(ref(db, `trackers/${TRACKER_ID}/history`)),
    payload
  );
} catch (e) {
  setBadge("UPLOAD ERROR", false);
  showMessage(
    "trackingMessage",
    "GAGAL MENULIS HISTORY: " + e.code + " - " + e.message
  );
  return;
}

lastSentAt = now;
$("updated").textContent = new Date(now).toLocaleTimeString("id-ID");
setBadge("CLOUD ONLINE", true);
showMessage("trackingMessage", "Lokasi berhasil dikirim ke Firebase.");
}

function startTracking() {
  if (!("geolocation" in navigator)) {
    showMessage("trackingMessage", "Browser ini tidak mendukung GPS Geolocation.");
    return;
  }
  if (watchId !== null) return;
  $("gpsStatus").textContent = "Meminta izin...";
  showMessage("trackingMessage", "Izinkan akses lokasi saat Safari meminta izin. Biarkan halaman tetap terbuka.");
  watchId = navigator.geolocation.watchPosition(savePosition, err => {
    $("gpsStatus").textContent = "GPS error";
    showMessage("trackingMessage", `GPS error (${err.code}): ${err.message}`);
  }, { enableHighAccuracy:true, maximumAge:3000, timeout:20000 });
  $("startBtn").disabled = true;
  $("stopBtn").disabled = false;
}
function stopTracking() {
  if (watchId !== null) navigator.geolocation.clearWatch(watchId);
  watchId = null;
  $("gpsStatus").textContent = "Dihentikan";
  $("startBtn").disabled = false;
  $("stopBtn").disabled = true;
  showMessage("trackingMessage", "Tracking dihentikan.");
}

$("loginBtn").addEventListener("click", async () => {
  showMessage("loginMessage", "Memproses login...");
  try {
    await signInWithEmailAndPassword(auth, $("email").value.trim(), $("password").value);
    $("password").value = "";
    showMessage("loginMessage", "");
  } catch (e) { showMessage("loginMessage", "Login gagal: " + e.message); }
});
$("startBtn").addEventListener("click", startTracking);
$("stopBtn").addEventListener("click", stopTracking);
$("logoutBtn").addEventListener("click", async () => { stopTracking(); await signOut(auth); });
$("centerBtn").addEventListener("click", () => {
  if (lastPosition && map) map.setView([lastPosition.latitude,lastPosition.longitude],16);
});

onAuthStateChanged(auth, async user => {
  if (!user) {
    stopTracking();
    $("loginPanel").hidden = false;
    $("appPanel").hidden = true;
    setBadge("BELUM LOGIN", false);
    return;
  }
  $("loginPanel").hidden = true;
  $("appPanel").hidden = false;
  initMap();
  try {
    await ensureOwner(user.uid);
    listenTracker(user.uid);
    setBadge("FIREBASE SIAP", true);
  } catch (e) {
    showMessage("trackingMessage", e.message);
    setBadge("AKSES DITOLAK", false);
  }
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(console.warn));
}
