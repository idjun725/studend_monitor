import { initializeApp } from "https://www.gstatic.com/firebasejs/10.13.0/firebase-app.js";
import {
  getFirestore, collection, query, orderBy, limit, onSnapshot
} from "https://www.gstatic.com/firebasejs/10.13.0/firebase-firestore.js";

// FILL IN with your Firebase Web app config (Project settings → Your apps → Web)
const firebaseConfig = {
  apiKey: "AIzaSyD-GfspMa3_tRPrO5yIaS0U4vurfPGgjwU",
  authDomain: "junhyeok-d714d.firebaseapp.com",
  projectId: "junhyeok-d714d",
  storageBucket: "junhyeok-d714d.firebasestorage.app",
  messagingSenderId: "324049540864",
  appId: "1:324049540864:web:761f1c446f7b6324cd45e5",
  measurementId: "G-NVJE03JM25"
};

const firebaseReady = firebaseConfig.projectId !== "YOUR_PROJECT_ID";
let db = null;
if (firebaseReady) {
  const app = initializeApp(firebaseConfig);
  db = getFirestore(app);
}

const list = document.getElementById('list');
const alertsEl = document.getElementById('alerts');
const backendInput = document.getElementById('backendUrl');
const blocklistEl = document.getElementById('blocklist');
const blocklistStatus = document.getElementById('blocklistStatus');

function backend() {
  return backendInput.value.replace(/\/$/, '');
}

async function loadStudents() {
  try {
    const res = await fetch(backend() + '/students');
    const data = await res.json();
    renderStudents(data);
  } catch (e) {
    list.innerHTML = '<p style="color:red">Failed to fetch students. Backend running?</p>';
  }
}

function renderStudents(students) {
  if (!students || students.length === 0) {
    list.innerHTML = '<p class="muted">No students found.</p>';
    return;
  }
  list.innerHTML = '';
  students.forEach((s) => {
    const el = document.createElement('div');
    el.className = 'student';
    const h = document.createElement('h3');
    h.textContent = s.student_id;
    el.appendChild(h);
    s.events.forEach((ev) => {
      const p = document.createElement('div');
      p.className = 'event';
      p.textContent = `${ev.timestamp} — ${ev.title || ''} — ${ev.url}`;
      el.appendChild(p);
    });
    list.appendChild(el);
  });
}

async function loadBlocklist() {
  try {
    const res = await fetch(backend() + '/blocklist');
    const data = await res.json();
    blocklistEl.value = (data.patterns || []).join('\n');
  } catch (e) {
    blocklistStatus.textContent = 'Failed to load blocklist.';
  }
}

async function saveBlocklist() {
  const patterns = blocklistEl.value.split('\n').map((s) => s.trim()).filter(Boolean);
  blocklistStatus.textContent = 'Saving…';
  try {
    const res = await fetch(backend() + '/blocklist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ patterns }),
    });
    const data = await res.json();
    blocklistEl.value = (data.patterns || []).join('\n');
    blocklistStatus.textContent = 'Saved.';
    setTimeout(() => (blocklistStatus.textContent = ''), 2000);
  } catch (e) {
    blocklistStatus.textContent = 'Save failed.';
  }
}

function renderAlerts(docs) {
  if (docs.length === 0) {
    alertsEl.innerHTML = '<p class="muted">알림 없음.</p>';
    return;
  }
  alertsEl.innerHTML = '';
  docs.forEach((a) => {
    const el = document.createElement('div');
    el.className = 'alert';
    el.innerHTML =
      `<div><span class="pattern">${a.pattern}</span> 매치 — ${a.student_id}</div>` +
      `<div class="muted">${a.timestamp} · ${a.title || ''}</div>` +
      `<div><a href="${a.url}" target="_blank" rel="noreferrer">${a.url}</a></div>`;
    alertsEl.appendChild(el);
  });
}

function subscribeAlerts() {
  if (!firebaseReady) return;
  const q = query(collection(db, 'alerts'), orderBy('timestamp', 'desc'), limit(50));
  onSnapshot(q, (snap) => {
    const docs = snap.docs.map((d) => d.data());
    renderAlerts(docs);
  });
}

document.getElementById('refresh').addEventListener('click', loadStudents);
document.getElementById('saveBlocklist').addEventListener('click', saveBlocklist);

loadStudents();
loadBlocklist();
subscribeAlerts();
