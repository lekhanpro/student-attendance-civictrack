// Runs the real data.js and app.js against a minimal DOM stand-in. This covers
// the attendance rules; layout and browser APIs need a real browser.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const read = (file) => fs.readFileSync(path.join(__dirname, '..', 'js', file), 'utf8');

function fakeElement() {
  const attributes = {};
  return {
    value: '', innerText: '', innerHTML: '', className: '', style: {}, dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    setAttribute(name, value) { attributes[name] = value; },
    getAttribute: name => attributes[name],
    removeAttribute() {}, appendChild() {}, addEventListener() {}, remove() {}, focus() {},
    querySelector: () => fakeElement()
  };
}

function startApp({ storage = new Map(), confirm = true, quota = false } = {}) {
  const elements = new Map();
  const toasts = [];
  let ready;
  const context = {
    console: { ...console, warn() {} }, crypto, TextEncoder, URL, Blob,
    setTimeout() {}, setInterval() {}, clearInterval() {},
    confirm: () => confirm,
    navigator: {},
    localStorage: {
      getItem: key => storage.get(key) ?? null,
      setItem: (key, value) => { if (quota) throw new Error('QuotaExceededError'); storage.set(key, value); },
      removeItem: key => storage.delete(key)
    },
    document: {
      getElementById(id) {
        if (!elements.has(id)) elements.set(id, fakeElement());
        return elements.get(id);
      },
      createElement(tag) {
        const el = fakeElement();
        if (tag === 'span') Object.defineProperty(el, 'textContent', { set: text => toasts.push(text) });
        return el;
      },
      querySelectorAll: () => [], querySelector: () => null,
      addEventListener(type, handler) { if (type === 'DOMContentLoaded') ready = handler; }
    }
  };
  context.window = context;
  context.self = context;
  context.scrollTo = () => {};
  vm.createContext(context);
  for (const file of ['core.js', 'data.js', 'app.js']) vm.runInContext(read(file), context, { filename: file });
  ready();

  const state = vm.runInContext('appState', context);
  return {
    app: context, state, storage, toasts,
    el: id => context.document.getElementById(id),
    student: id => state.students.find(s => s.id === id)
  };
}

function checkIn(t, studentId, distance, token = t.state.supervisorToken) {
  t.app.changeStudentProfile(studentId);
  t.app.updateGeofenceSimulation(distance);
  t.el('manual-token-input').value = token;
  t.app.handleStudentScanToken();
}
const session = (t, id) => t.state.sessions.find(s => s.studentId === id);

test('only the current station token starts a session', () => {
  const t = startApp();
  checkIn(t, 'std-3', 20, 'CKT-0000-XXX');
  assert.equal(session(t, 'std-3'), undefined);
  checkIn(t, 'std-3', 20);
  assert.equal(session(t, 'std-3').projectId, 'proj-2');
});

test('regenerating the code makes the old one useless', () => {
  const t = startApp();
  const old = t.state.supervisorToken;
  t.app.handleRefreshSupervisorToken();
  // 1 in 5000 random keys gives a colliding 4-digit code, so check the key too
  assert.ok(t.state.stationKey);
  if (t.app.CivicTrackCore.isTokenValid(old, Date.now(), t.state.stationKey)) return;
  checkIn(t, 'std-3', 20, old);
  assert.equal(session(t, 'std-3'), undefined);
});

test('a rolling code does not overwrite what the student typed', () => {
  const t = startApp();
  t.el('manual-token-input').value = 'CKT-12';
  t.app.handleRefreshSupervisorToken();
  assert.equal(t.el('manual-token-input').value, 'CKT-12');
});

test('sessions belong to one student and cannot be restarted while open', () => {
  const t = startApp();
  const startedAt = session(t, 'std-1').startedAt;
  checkIn(t, 'std-1', 20);
  assert.equal(session(t, 'std-1').startedAt, startedAt);
  t.app.changeStudentProfile('std-4');
  t.app.handleCheckOutCurrentStudent();
  assert.equal(t.state.attendance.length, 6);
});

test('check-out records the real duration and waits for approval', () => {
  const t = startApp();
  t.app.handleCheckOutCurrentStudent();
  const record = t.state.attendance[0];
  assert.equal(record.studentId, 'std-1');
  assert.equal(record.hoursEarned, 3.8);
  assert.equal(record.verificationStatus, 'pending');
  assert.equal(record.proofPhoto, null);
  assert.equal(t.student('std-1').completedHours, 48.5);

  t.app.handleBatchApprovePending();
  assert.equal(t.student('std-1').completedHours, 52.3);
  assert.equal(t.student('std-5').completedHours, 37, 'the seeded pending record is credited too');
  t.app.handleBatchApprovePending();
  assert.equal(t.student('std-1').completedHours, 52.3, 'hours are credited once');
});

test("each site's own geofence radius decides, not a fixed 150 m", () => {
  const t = startApp();
  checkIn(t, 'std-5', 120); // proj-4 allows 90 m
  t.app.handleCheckOutCurrentStudent();
  assert.equal(t.state.attendance[0].verificationStatus, 'flagged');
  assert.equal(t.state.attendance[0].supervisorName, 'Sister Mary Thomas');
  checkIn(t, 'std-3', 200); // proj-2 allows 250 m
  t.app.handleCheckOutCurrentStudent();
  assert.equal(t.state.attendance[0].verificationStatus, 'pending');
});

test('the GPS status says "online" only while the distance comes from the device', () => {
  const t = startApp();
  const status = () => t.el('gps-status').innerText;
  const site = t.state.projects[0].coordinates;
  const measure = () => {
    t.app.navigator.geolocation = {
      getCurrentPosition: done => done({ coords: { latitude: site.lat, longitude: site.lng, accuracy: 7.4 } })
    };
    t.app.measureDeviceDistance();
  };
  t.app.changeStudentProfile('std-1');
  assert.equal(status(), 'Field GPS: Simulated');
  measure();
  assert.equal(t.state.simulatedDistance, 0);
  t.app.switchView('student');
  assert.equal(status(), 'Field GPS: Online (±7m)');
  t.app.updateGeofenceSimulation('60');
  assert.equal(status(), 'Field GPS: Simulated');
  measure();
  t.app.changeStudentProfile('std-4');
  assert.equal(status(), 'Field GPS: Simulated');
});

test('moving back inside before check-out does not clear an out-of-bounds check-in', () => {
  const t = startApp();
  checkIn(t, 'std-3', 400);
  t.app.updateGeofenceSimulation(10);
  t.app.handleCheckOutCurrentStudent();
  assert.equal(t.state.attendance[0].verificationStatus, 'flagged');
});

test('flagged hours count only after an exemption, rejected hours never', () => {
  const t = startApp();
  t.app.handleRejectRecord('att-103');
  assert.equal(t.student('std-3').completedHours, 28);
  assert.match(t.el('master-logbook-tbody').innerHTML, /badge-rejected">Rejected/);
  t.app.handleApproveAnomaly('att-103');
  assert.equal(t.student('std-3').completedHours, 31.5);
});

test('records saved by the old version are not credited twice', () => {
  const t = startApp();
  t.state.attendance.unshift({ ...t.state.attendance[2], id: 'att-4821' });
  t.app.handleApproveAnomaly('att-4821');
  assert.equal(t.student('std-3').completedHours, 28);
});

test('supervisor sign-off closes the session and credits the hours', () => {
  const t = startApp();
  t.app.supervisorApproveStudent('std-6');
  assert.equal(session(t, 'std-6'), undefined);
  assert.equal(t.state.attendance[0].verificationStatus, 'verified');
  assert.equal(t.student('std-6').completedHours, 56.3);
  assert.doesNotMatch(t.el('supervisor-roster-list').innerHTML, /Aisha/);
});

function submitManualEntry(t, fields = {}) {
  const values = { 'student-select': 'std-4', 'project-select': 'proj-3', 'distance-input': '45',
    'hours-input': '2.5', 'task-input': 'Survey', 'notes-input': '', ...fields };
  for (const [id, value] of Object.entries(values)) t.el(`modal-${id}`).value = value;
  t.app.handleFormCheckIn({ preventDefault() {} });
}

test('typed text is escaped wherever records are shown', () => {
  const t = startApp();
  const markup = '<img src=x onerror=alert(1)>';
  submitManualEntry(t, { 'task-input': markup, 'notes-input': markup, 'distance-input': '400' });
  t.app.changeStudentProfile('std-4');
  for (const id of ['master-logbook-tbody', 'overview-recent-activity', 'coordinator-anomaly-list', 'student-history-tbody']) {
    assert.doesNotMatch(t.el(id).innerHTML, /<img src=x/, id);
  }
  assert.match(t.el('overview-recent-activity').innerHTML, /&lt;img src=x/, 'newest record is in the feed');
});

test('records created in the same instant get different ids', () => {
  const t = startApp();
  for (let i = 0; i < 5; i++) submitManualEntry(t);
  assert.equal(new Set(t.state.attendance.map(a => a.id)).size, t.state.attendance.length);
});

test('the transcript shows the chosen student, not a fixed example', () => {
  const t = startApp();
  t.app.openTranscriptForStudent('std-3');
  assert.equal(t.el('transcript-department').innerText, 'Mechanical Engineering');
  assert.equal(t.el('transcript-project').innerText, 'Green Canopy Urban Reforestation');
  assert.equal(t.el('transcript-hours-compliance').innerText, '70% Satisfied');
  assert.equal(t.el('transcript-geofence-compliance').innerText, 'Not met');
  assert.equal(t.el('transcript-faculty-name').innerText, 'Prof. Vikram Hegde');
});

test('state survives a reload, and corrupt or full storage does not break the app', () => {
  const first = startApp();
  first.app.handleCheckOutCurrentStudent();
  const reloaded = startApp({ storage: first.storage });
  assert.equal(reloaded.state.attendance.length, 7);
  assert.equal(session(reloaded, 'std-1'), undefined);

  const corrupt = startApp({ storage: new Map([['civictrack_students_v1', '{oops']]) });
  assert.equal(corrupt.state.students.length, 6);

  const full = startApp({ quota: true });
  full.app.handleCheckOutCurrentStudent();
  assert.equal(full.state.attendance.length, 7);
  assert.ok(full.toasts.some(text => /could not save/.test(text)));

  reloaded.app.resetDemoData();
  assert.equal(reloaded.state.attendance.length, 6);
  assert.ok(session(reloaded, 'std-1'));
});
