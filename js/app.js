/**
 * CivicTrack - Application Controller & Interactive Logic
 * Features: Landing Page Routing, Role Switcher, Real Live Camera Access,
 * Geofence GPS Radar, Dynamic Rolling QR, and NAAC Audit Reports.
 */

const Core = window.CivicTrackCore;
const { escapeHtml } = Core;

const DEFAULT_DISTANCE_METERS = 38;
const TOKEN_PATTERN = /^CKT-\d{4}-VLG$/;

// Application State
let appState = {
  currentRole: 'overview',
  activeView: 'overview',
  currentStudentId: 'std-1',
  currentProjectId: 'proj-1',
  simulatedDistance: DEFAULT_DISTANCE_METERS,
  gpsAccuracy: null, // metres, only while the distance above comes from the device
  supervisorToken: '',
  stationKey: undefined, // undefined = the shared demo key in core.js
  projects: [],
  students: [],
  attendance: [],
  sessions: [], // one entry per student who is on site right now
  isCameraLive: false,
  isCameraStarting: false,
  cameraMediaStream: null
};

// Global timers
let rollingQRInterval = null;
let stopwatchInterval = null;

// Initialize on DOM Ready
document.addEventListener('DOMContentLoaded', () => {
  initData();
  setupEventListeners();
  startRollingQRTimer();
  startStopwatch();
  renderAll();
});

function initData() {
  appState.projects = window.CivicTrackDB.getProjects();
  appState.students = window.CivicTrackDB.getStudents();
  appState.attendance = window.CivicTrackDB.getAttendanceRecords();
  appState.sessions = window.CivicTrackDB.getSessions().map(session =>
    session.elapsedMs ? { ...session, startedAt: Date.now() - session.elapsedMs } : session);
  useSessionDistance();

  // Populate student selector in Student Portal
  const studentSelect = document.getElementById('student-selector');
  const modalStudentSelect = document.getElementById('modal-student-select');
  if (studentSelect) {
    studentSelect.innerHTML = appState.students.map(s => `
      <option value="${s.id}" ${s.id === appState.currentStudentId ? 'selected' : ''}>
        ${escapeHtml(s.name)} (${escapeHtml(s.rollNo)})
      </option>
    `).join('');
  }
  if (modalStudentSelect) {
    modalStudentSelect.innerHTML = appState.students.map(s => `
      <option value="${s.id}">${s.name} - ${s.rollNo} (${s.department})</option>
    `).join('');
  }

  // Populate project selector in Modal
  const modalProjectSelect = document.getElementById('modal-project-select');
  if (modalProjectSelect) {
    modalProjectSelect.innerHTML = appState.projects.map(p => `
      <option value="${p.id}">${p.title} - ${p.locationName}</option>
    `).join('');
  }
}

// -------------------------------------------------------------
// SHARED LOOKUPS & RECORD KEEPING
// -------------------------------------------------------------

function currentStudent() {
  return appState.students.find(s => s.id === appState.currentStudentId) || appState.students[0];
}

function currentSession() {
  return appState.sessions.find(s => s.studentId === currentStudent().id) || null;
}

/** Starts from the running session's distance, or else the simulated default. */
function useSessionDistance() {
  appState.simulatedDistance = currentSession()?.distanceMeters ?? DEFAULT_DISTANCE_METERS;
  appState.gpsAccuracy = null;
}

/** The site the current student is checked in at, or else is assigned to. */
function currentSite() {
  const projectId = currentSession()?.projectId ?? currentStudent().projectId;
  return appState.projects.find(p => p.id === projectId) || appState.projects[0];
}

function persist() {
  const saved = [
    window.CivicTrackDB.saveAttendance(appState.attendance),
    window.CivicTrackDB.saveStudents(appState.students),
    window.CivicTrackDB.saveSessions(appState.sessions)
  ].every(Boolean);
  if (!saved) {
    showToast('This browser could not save the change. It will be lost when the page is closed.', 'warning');
  }
}

/** Records made by earlier versions had their hours credited on creation. */
function isCredited(record) {
  if (record.verificationStatus === 'verified') return true;
  return record.hoursCredited ?? !window.SEED_ATTENDANCE.some(seed => seed.id === record.id);
}

function creditHours(record) {
  const student = appState.students.find(s => s.id === record.studentId);
  if (student) student.completedHours = Core.roundHours(student.completedHours + record.hoursEarned);
  record.hoursCredited = true;
}

/** Hours count towards the student's total only once a record is verified. */
function verifyRecord(record) {
  if (!isCredited(record)) creditHours(record);
  record.verificationStatus = 'verified';
}

function addRecord({ student, project, start, end, hours, distance, verified, ...details }) {
  const isInside = distance <= project.geofenceRadiusMeters;
  let id = `att-${end.getTime()}`;
  while (appState.attendance.some(a => a.id === id)) id += 'x';

  const record = {
    id,
    studentId: student.id,
    studentName: student.name,
    rollNo: student.rollNo,
    department: student.department.split(' ')[0],
    projectId: project.id,
    projectName: project.title,
    date: Core.localDate(start),
    checkInTime: Core.clockTime(start),
    checkOutTime: Core.clockTime(end),
    hoursEarned: hours,
    hoursCredited: false,
    verificationStatus: isInside ? 'pending' : 'flagged',
    geoStatus: isInside ? 'inside_geofence' : 'out_of_bounds',
    distanceMeters: distance,
    supervisorName: project.supervisor.name,
    timestamp: end.toISOString(),
    ...details
  };
  if (isInside && verified) verifyRecord(record);
  appState.attendance.unshift(record);
  return record;
}

/** Ends a running session and files it as an attendance record. */
function closeSession(session, details) {
  const end = new Date();
  const record = addRecord({
    student: appState.students.find(s => s.id === session.studentId),
    project: appState.projects.find(p => p.id === session.projectId),
    start: new Date(session.startedAt),
    end,
    hours: Core.sessionHours(session.startedAt, end.getTime()),
    distance: session.distanceMeters,
    checkInMethod: 'Rolling Token + GPS Radar',
    taskCategory: session.task,
    proofPhoto: session.proofPhoto,
    ...details
  });
  appState.sessions = appState.sessions.filter(s => s !== session);
  return record;
}

function statusBadge(record, labels = {}) {
  const status = ['verified', 'flagged', 'rejected'].includes(record.verificationStatus)
    ? record.verificationStatus : 'pending';
  const label = { verified: 'Verified', flagged: 'Flagged', rejected: 'Rejected', pending: 'Pending Review', ...labels }[status];
  return `<span class="badge badge-${status}">${label}</span>`;
}

function resetDemoData() {
  if (!confirm('Reset the demo? Every check-in and approval saved in this browser is deleted.')) return;
  window.CivicTrackDB.resetDatabase();
  initData();
  renderAll();
  showToast('Demo data reset', 'success');
}

function setupEventListeners() {
  const headerDate = document.getElementById('header-date');
  if (headerDate) {
    const now = new Date();
    headerDate.innerText = now.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric'
    });
  }

  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    const open = document.querySelector('.modal-overlay.active');
    if (open) closeModal(open.id);
  });
  document.querySelectorAll('.modal-overlay').forEach(overlay => {
    overlay.addEventListener('mousedown', (event) => {
      if (event.target === overlay) closeModal(overlay.id);
    });
  });
}

// -------------------------------------------------------------
// LANDING PAGE & DEMO TRANSITION ROUTING
// -------------------------------------------------------------

function launchDemoApp(targetView = 'overview') {
  const landing = document.getElementById('landing-page-container');
  const demo = document.getElementById('demo-app-container');

  if (landing) landing.classList.add('hidden');
  if (demo) demo.classList.remove('hidden');

  switchRole(['student', 'supervisor', 'coordinator'].includes(targetView) ? targetView : 'overview');

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function returnToLandingHome() {
  // Stop camera if running
  if (appState.isCameraLive) {
    stopLiveCamera();
  }

  const landing = document.getElementById('landing-page-container');
  const demo = document.getElementById('demo-app-container');

  if (demo) demo.classList.add('hidden');
  if (landing) landing.classList.remove('hidden');

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function goToLandingHome() {
  returnToLandingHome();
}

// -------------------------------------------------------------
// REAL HTML5 DEVICE CAMERA INTEGRATION
// -------------------------------------------------------------

async function startLiveCamera() {
  const video = document.getElementById('camera-video-element');
  const placeholder = document.getElementById('camera-placeholder');
  const container = document.getElementById('camera-container');
  const btnText = document.getElementById('btn-toggle-camera-text');
  const btn = document.getElementById('btn-toggle-camera');
  const badge = document.getElementById('camera-status-badge');

  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showToast('Camera API is not supported in this browser environment. Using camera simulator.', 'warning');
    return;
  }

  if (appState.isCameraStarting) return;
  appState.isCameraStarting = true;
  let stream = null;

  try {
    showToast('Requesting device camera permissions...', 'info');

    // Prefer environment/back camera if mobile, fallback to default
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
    } catch (e) {
      // Fallback to basic video constraint
      stream = await navigator.mediaDevices.getUserMedia({ video: true });
    }

    // The user may have left the scanner while the permission prompt was open
    if (!isScannerVisible()) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }

    appState.cameraMediaStream = stream;
    appState.isCameraLive = true;

    if (video) {
      video.srcObject = stream;
      video.classList.remove('hidden');
      await video.play();
    }

    if (placeholder) placeholder.classList.add('hidden');
    if (container) container.classList.add('live-active');

    if (btnText) btnText.innerText = 'Stop Live Camera';
    if (btn) {
      btn.className = 'btn-danger text-xs py-2 px-3';
    }

    if (badge) {
      badge.className = 'badge badge-verified';
      badge.innerHTML = '<span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping"></span><span>Live Camera: Active</span>';
    }

    const canScan = await startQrScanning();
    showToast(canScan
      ? '✓ Live device camera stream active! Point it at the station QR code.'
      : '✓ Live device camera stream active! This browser cannot read QR codes from video, so type the token instead.', 'success');
  } catch (err) {
    console.error('Camera access error:', err);
    if (appState.isCameraLive) stopLiveCamera(false);
    showToast('Camera access denied or unavailable. You can still enter the station token by hand.', 'warning');
  } finally {
    appState.isCameraStarting = false;
  }
}

function isScannerVisible() {
  const demo = document.getElementById('demo-app-container');
  return appState.activeView === 'student' && !demo.classList.contains('hidden');
}

/**
 * Reads the station QR code from the live video with the browser's built-in
 * BarcodeDetector. Resolves to false where the browser has none.
 */
async function startQrScanning() {
  if (!('BarcodeDetector' in window)) return false;
  let detector;
  try {
    const formats = await window.BarcodeDetector.getSupportedFormats();
    if (!formats.includes('qr_code')) return false;
    detector = new window.BarcodeDetector({ formats: ['qr_code'] });
  } catch {
    return false;
  }

  const stream = appState.cameraMediaStream;
  const video = document.getElementById('camera-video-element');
  let lastToken = null;

  const scan = async () => {
    if (!appState.isCameraLive || appState.cameraMediaStream !== stream) return;
    try {
      const codes = await detector.detect(video);
      const token = codes.map(code => code.rawValue.trim().toUpperCase()).find(value => TOKEN_PATTERN.test(value));
      if (token && token !== lastToken && appState.isCameraLive) {
        lastToken = token;
        document.getElementById('manual-token-input').value = token;
        handleStudentScanToken();
      }
    } catch {
      // No frame available yet; try again on the next pass
    }
    setTimeout(scan, 400);
  };
  scan();
  return true;
}

function stopLiveCamera(notify = true) {
  if (appState.cameraMediaStream) {
    appState.cameraMediaStream.getTracks().forEach(track => track.stop());
    appState.cameraMediaStream = null;
  }

  appState.isCameraLive = false;

  const video = document.getElementById('camera-video-element');
  const placeholder = document.getElementById('camera-placeholder');
  const container = document.getElementById('camera-container');
  const btnText = document.getElementById('btn-toggle-camera-text');
  const btn = document.getElementById('btn-toggle-camera');
  const badge = document.getElementById('camera-status-badge');

  if (video) {
    video.pause();
    video.srcObject = null;
    video.classList.add('hidden');
  }

  if (placeholder) placeholder.classList.remove('hidden');
  if (container) container.classList.remove('live-active');

  if (btnText) btnText.innerText = 'Start Live Camera';
  if (btn) {
    btn.className = 'btn-primary text-xs py-2 px-3';
  }

  if (badge) {
    badge.className = 'badge badge-pending';
    badge.innerText = 'Camera: Standby';
  }

  if (notify) showToast('Live camera stopped', 'info');
}

function toggleLiveCamera() {
  if (appState.isCameraLive) {
    stopLiveCamera();
  } else {
    startLiveCamera();
  }
}

function captureCameraProof() {
  const session = currentSession();
  if (!session) {
    showToast('Check in first. A photo proof belongs to a running session.', 'warning');
    return;
  }

  const flash = document.getElementById('camera-flash-overlay');
  const canvas = document.getElementById('camera-snapshot-canvas');
  const video = document.getElementById('camera-video-element');

  // Trigger white flash animation
  if (flash) {
    flash.classList.remove('camera-flash');
    void flash.offsetWidth; // trigger reflow
    flash.classList.add('camera-flash');
  }

  if (appState.isCameraLive && video && canvas) {
    // 640px wide keeps a photo small enough for localStorage
    canvas.width = Math.min(640, video.videoWidth || 640);
    canvas.height = Math.round(canvas.width * ((video.videoHeight || 480) / (video.videoWidth || 640)));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    session.proofPhoto = canvas.toDataURL('image/jpeg', 0.8);
    showToast('📸 Live frame captured as photo proof!', 'success');
  } else {
    // If camera not yet started, attach a sample photo
    session.proofPhoto = 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=400&auto=format&fit=crop&q=80';
    showToast('📸 Sample photo attached to active session! (Tip: Start Live Camera for real device snapshot)', 'info');
  }

  persist();
  renderSessionCard();
}

function renderSessionCard() {
  const session = currentSession();
  const card = document.getElementById('student-active-session-card');
  if (card) card.style.display = session ? 'block' : 'none';
  if (!session) return;

  document.getElementById('session-start-time').innerText = Core.clockTime(new Date(session.startedAt));
  document.getElementById('session-task').innerText = session.task;
  document.getElementById('captured-proof-preview').classList.toggle('hidden', !session.proofPhoto);
  if (session.proofPhoto) {
    document.getElementById('captured-proof-img').src = session.proofPhoto;
    document.getElementById('captured-proof-label').innerText = session.proofPhoto.startsWith('data:')
      ? 'Live Camera Proof Attached ✓' : 'Sample Photo Attached';
  }
  updateElapsedTimes();
}

// -------------------------------------------------------------
// VIEW SWITCHING & ROLE PERSPECTIVE MANAGEMENT
// -------------------------------------------------------------

function switchView(viewId) {
  appState.activeView = viewId;

  // Do not leave the camera running behind another view
  if (viewId !== 'student' && appState.isCameraLive) stopLiveCamera();

  // Hide all view panels
  document.querySelectorAll('.view-panel').forEach(panel => {
    panel.classList.add('hidden');
  });

  // Show active view panel
  const target = document.getElementById(`view-${viewId}`);
  if (target) {
    target.classList.remove('hidden');
  }

  // Update nav buttons styling
  const navIds = ['overview', 'student', 'supervisor', 'coordinator', 'projects', 'logbook'];
  navIds.forEach(id => {
    const btn = document.getElementById(`nav-${id}`);
    if (btn) {
      const active = id === viewId;
      ['text-emerald-700', 'bg-emerald-50', 'font-semibold'].forEach(c => btn.classList.toggle(c, active));
      ['hover:text-slate-900', 'hover:bg-slate-100'].forEach(c => btn.classList.toggle(c, !active));
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    }
  });

  // The four role views also have a perspective button; keep it in step
  if (document.getElementById(`role-btn-${viewId}`)) highlightRole(viewId);

  renderCurrentView(viewId);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function highlightRole(roleId) {
  appState.currentRole = roleId;

  const roles = ['student', 'supervisor', 'coordinator', 'overview'];
  roles.forEach(r => {
    const btn = document.getElementById(`role-btn-${r}`);
    if (btn) {
      btn.setAttribute('aria-pressed', String(r === roleId));
      if (r === roleId) {
        btn.className = 'px-2.5 py-1.5 rounded-md font-medium text-white bg-slate-900 border border-slate-900 flex items-center space-x-1.5 shadow-sm';
      } else {
        btn.className = 'px-2.5 py-1.5 rounded-md font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 flex items-center space-x-1.5';
      }
    }
  });
}

function switchRole(roleId) {
  if (roleId === 'student') {
    switchView('student');
    showToast('Switched to Student Volunteer Mobile View', 'info');
  } else if (roleId === 'supervisor') {
    switchView('supervisor');
    showToast('Switched to Field Station Terminal View', 'info');
  } else if (roleId === 'coordinator') {
    switchView('coordinator');
    showToast('Switched to Faculty Audit Center View', 'info');
  } else {
    switchView('overview');
    showToast('Switched to Institutional Admin Dashboard', 'info');
  }
}

function renderAll() {
  renderOverview();
  renderStudentPortal();
  renderSupervisorStation();
  renderCoordinator();
  renderProjects();
  renderLogbook();
  updateHeaderBadges();
}

function renderCurrentView(viewId) {
  if (viewId === 'overview') renderOverview();
  else if (viewId === 'student') renderStudentPortal();
  else if (viewId === 'supervisor') renderSupervisorStation();
  else if (viewId === 'coordinator') renderCoordinator();
  else if (viewId === 'projects') renderProjects();
  else if (viewId === 'logbook') renderLogbook();
}

function updateHeaderBadges() {
  const flagged = appState.attendance.filter(a => a.verificationStatus === 'flagged').length;
  const badge = document.getElementById('nav-flagged-badge');
  if (badge) {
    badge.innerText = flagged;
    badge.style.display = flagged > 0 ? 'inline-block' : 'none';
  }
}

// -------------------------------------------------------------
// VIEW 1: OVERVIEW DASHBOARD
// -------------------------------------------------------------

function renderOverview() {
  const totalVerifiedHours = appState.attendance
    .filter(a => a.verificationStatus === 'verified')
    .reduce((sum, a) => sum + (parseFloat(a.hoursEarned) || 0), 0) +
    appState.projects.reduce((sum, p) => sum + p.completedHoursTotal, 0);

  const metricHours = document.getElementById('metric-total-hours');
  if (metricHours) metricHours.innerText = totalVerifiedHours.toLocaleString();

  const flaggedOrPending = appState.attendance
    .filter(a => a.verificationStatus === 'flagged' || a.verificationStatus === 'pending').length;
  const metricPending = document.getElementById('metric-pending-reviews');
  if (metricPending) metricPending.innerText = flaggedOrPending;

  const flagged = appState.attendance.filter(a => a.verificationStatus === 'flagged').length;
  const metricFlagged = document.getElementById('metric-flagged-note');
  if (metricFlagged) metricFlagged.innerText = `${flagged} geofence boundary warning${flagged === 1 ? '' : 's'}`;

  // Render Project Progress list
  const container = document.getElementById('overview-project-list');
  if (container) {
    container.innerHTML = appState.projects.map(proj => {
      const pct = Math.min(100, Math.round((proj.completedHoursTotal / (proj.requiredHours * proj.activeStudents)) * 100));
      return `
        <div class="p-4 rounded-xl border border-slate-200 bg-slate-50/50 hover:bg-white transition-all space-y-2.5">
          <div class="flex items-center justify-between text-xs">
            <div class="flex items-center space-x-2">
              <span class="font-bold text-slate-900">${proj.title}</span>
              <span class="text-[10px] px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 font-semibold">${proj.category}</span>
            </div>
            <span class="font-bold text-slate-700">${pct}% fulfilled</span>
          </div>
          <div class="w-full bg-slate-200 h-2 rounded-full overflow-hidden">
            <div class="bg-gradient-to-r from-emerald-500 to-teal-500 h-full rounded-full" style="width: ${pct}%;"></div>
          </div>
          <div class="flex items-center justify-between text-[11px] text-slate-500">
            <span>📍 ${proj.locationName} (±${proj.geofenceRadiusMeters}m geofence)</span>
            <span>${proj.activeStudents} Students &bull; <strong>${proj.completedHoursTotal} hrs</strong> logged</span>
          </div>
        </div>
      `;
    }).join('');
  }

  // Render Live Field Activity Feed
  const feedContainer = document.getElementById('overview-recent-activity');
  if (feedContainer) {
    const recent = appState.attendance.slice(0, 4); // newest first
    feedContainer.innerHTML = recent.map(rec => {
      const isInside = rec.geoStatus === 'inside_geofence';
      return `
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1 text-xs">
          <div class="flex items-center justify-between">
            <span class="font-bold text-slate-900">${escapeHtml(rec.studentName)}</span>
            ${statusBadge(rec, { flagged: 'Flagged Out-of-Bounds', pending: 'Pending' })}
          </div>
          <p class="text-[11px] text-slate-600">${escapeHtml(rec.taskCategory)} &bull; ${rec.hoursEarned} hrs</p>
          <div class="flex items-center justify-between text-[10px] text-slate-400 pt-1">
            <span>${isInside ? '🟢 Inside Perimeter (' + rec.distanceMeters + 'm)' : '🔴 ' + rec.distanceMeters + 'm Outside'}</span>
            <span>${rec.checkInTime}</span>
          </div>
        </div>
      `;
    }).join('');
  }
}

// -------------------------------------------------------------
// VIEW 2: STUDENT PORTAL LOGIC & GEOFENCE RADAR SIMULATION
// -------------------------------------------------------------

function renderStudentPortal() {
  const student = currentStudent();
  const project = appState.projects.find(p => p.id === student.projectId) || appState.projects[0];

  // Header info
  document.getElementById('student-name').innerText = student.name;
  document.getElementById('student-roll').innerText = student.rollNo;
  document.getElementById('student-dept').innerText = `${student.department} • ${student.semester}`;
  document.getElementById('student-project-name').innerText = project.title;
  document.getElementById('student-avatar').src = student.avatar;
  document.getElementById('student-avatar').alt = student.name;

  // Hours progress
  const pct = Math.min(100, Math.round((student.completedHours / student.requiredHours) * 100));
  document.getElementById('student-progress-pct').innerText = `${pct}%`;
  document.getElementById('student-completed-hours').innerText = student.completedHours.toFixed(1);
  document.getElementById('student-required-hours').innerText = student.requiredHours;
  document.getElementById('student-progress-bar').style.width = `${pct}%`;
  const remaining = Core.roundHours(student.requiredHours - student.completedHours);
  document.getElementById('student-hours-remaining').innerText = remaining > 0
    ? `✨ Only ${remaining} hours remaining to unlock your University Social Service Certificate.`
    : '✨ Required hours completed. Your University Social Service Certificate is unlocked.';

  // Student history table
  const tbody = document.getElementById('student-history-tbody');
  if (tbody) {
    const studentRecords = appState.attendance.filter(a => a.studentId === student.id);
    if (studentRecords.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-4 text-center text-slate-400">No field sessions recorded yet. Scan QR code above to check in.</td></tr>`;
    } else {
      tbody.innerHTML = studentRecords.map(r => {
        const geoPill = r.geoStatus === 'inside_geofence'
          ? '<span class="text-emerald-700 font-mono text-[11px]">✓ ' + r.distanceMeters + 'm (Inside)</span>'
          : '<span class="text-rose-600 font-mono font-bold text-[11px]">⚠ ' + r.distanceMeters + 'm (Outside)</span>';

        return `
          <tr class="hover:bg-slate-50 transition-colors">
            <td class="py-2.5 px-3 font-mono whitespace-nowrap">${r.date}</td>
            <td class="py-2.5 px-3">
              <div class="font-bold text-slate-800">${escapeHtml(r.taskCategory)}</div>
              <div class="text-[10px] text-slate-500">${r.projectName}</div>
            </td>
            <td class="py-2.5 px-3 font-mono text-slate-600">${r.checkInTime} &rarr; ${r.checkOutTime || 'Active'}</td>
            <td class="py-2.5 px-3 font-bold text-slate-900">${r.hoursEarned} hrs</td>
            <td class="py-2.5 px-3">${geoPill}</td>
            <td class="py-2.5 px-3">${statusBadge(r)}</td>
            <td class="py-2.5 px-3 text-[11px] text-slate-500 max-w-xs truncate" title="${escapeHtml(r.supervisorFeedback)}">
              ${escapeHtml(r.supervisorFeedback)}
            </td>
          </tr>
        `;
      }).join('');
    }
  }

  renderSessionCard();
  updateGeofenceSimulation(appState.simulatedDistance);
}

function changeStudentProfile(studentId) {
  appState.currentStudentId = studentId;
  useSessionDistance();
  renderStudentPortal();
  showToast(`Switched view to ${currentStudent().name}`, 'info');
}

function updateGeofenceSimulation(distance, gpsAccuracy = null) {
  const meters = parseInt(distance, 10);
  // Drawing the same distance again does not turn a GPS reading into a simulated one
  if (gpsAccuracy !== null || meters !== appState.simulatedDistance) appState.gpsAccuracy = gpsAccuracy;
  appState.simulatedDistance = meters;
  const slider = document.getElementById('geofence-slider');
  const display = document.getElementById('slider-distance-display');
  const perimeterLabel = document.getElementById('slider-perimeter-label');
  const pill = document.getElementById('geofence-status-pill');
  const marker = document.getElementById('radar-student-marker');

  const radius = currentSite().geofenceRadiusMeters;
  const isInside = appState.simulatedDistance <= radius;
  const metersText = meters.toLocaleString();

  if (slider) slider.value = appState.simulatedDistance;
  if (display) display.innerText = `${metersText} meters`;
  if (perimeterLabel) perimeterLabel.innerText = `${radius}m (Site Perimeter)`;

  if (pill) {
    if (isInside) {
      pill.className = 'badge badge-verified';
      pill.innerText = `● Inside Site Boundary (${metersText}m)`;
    } else {
      pill.className = 'badge badge-flagged';
      pill.innerText = `⚠ Outside Perimeter (${metersText}m)`;
    }
  }

  const gpsStatus = document.getElementById('gps-status');
  if (gpsStatus) {
    gpsStatus.innerText = appState.gpsAccuracy === null
      ? 'Field GPS: Simulated' : `Field GPS: Online (±${appState.gpsAccuracy}m)`;
  }

  // Position student marker on radar based on distance
  if (marker) {
    const scaleFactor = Math.min(1.8, appState.simulatedDistance / 100);
    const offsetX = Math.round(25 * scaleFactor);
    const offsetY = Math.round(-20 * scaleFactor);
    marker.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
  }
}

/** Replaces the simulated distance with the real one from the browser's GPS. */
function measureDeviceDistance() {
  if (!navigator.geolocation) {
    showToast('This browser has no location support. Use the slider instead.', 'warning');
    return;
  }
  showToast('Requesting device location...', 'info');
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      const site = currentSite();
      const distance = Core.distanceMeters({ lat: coords.latitude, lng: coords.longitude }, site.coordinates);
      updateGeofenceSimulation(Math.round(distance), Math.round(coords.accuracy));
      showToast(`You are ${Math.round(distance).toLocaleString()}m from ${site.locationName}`, 'info');
    },
    () => showToast('Location access denied or unavailable. Use the slider instead.', 'warning'),
    { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 }
  );
}

function handleStudentScanToken() {
  const input = document.getElementById('manual-token-input');
  const token = input ? input.value.trim().toUpperCase() : '';

  if (currentSession()) {
    showToast(`${currentStudent().name} is already checked in. Complete the running session first.`, 'warning');
    return;
  }
  if (!token) {
    showToast('Please enter or scan a valid station token', 'error');
    return;
  }
  if (!Core.isTokenValid(token, Date.now(), appState.stationKey)) {
    showToast('This token is wrong or has expired. Scan the code shown at the station now.', 'error');
    return;
  }

  const site = currentSite();
  const distance = appState.simulatedDistance;
  const radius = site.geofenceRadiusMeters;
  const isInside = distance <= radius;

  // If outside boundary, warn but allow with flagged status
  if (!isInside) {
    const confirmOutside = confirm(
      `Warning: Your GPS coordinates indicate you are ${distance}m from the project center (outside ${radius}m boundary).\n\nYour session will be FLAGGED for faculty audit review. Do you wish to continue?`
    );
    if (!confirmOutside) return;
  }

  appState.sessions.push({
    studentId: currentStudent().id,
    projectId: site.id,
    task: 'Field Project Work',
    startedAt: Date.now(),
    distanceMeters: distance,
    proofPhoto: null
  });
  persist();
  renderAll();

  if (isInside) {
    showToast(`✓ Check-In Success! Geofence verified (${distance}m). Session active.`, 'success');
  } else {
    showToast(`⚠ Checked in, but FLAGGED: ${distance}m outside site perimeter.`, 'warning');
  }
}

function handleCheckOutCurrentStudent() {
  const session = currentSession();
  if (!session) return;

  // Judge the session by its worst position, so that moving back inside
  // before check-out does not clear an out-of-bounds check-in.
  session.distanceMeters = Math.max(session.distanceMeters, appState.simulatedDistance);

  const record = closeSession(session, {
    activityNotes: session.proofPhoto
      ? 'Completed on-site assignment tasks and submitted photo evidence.'
      : 'Completed on-site assignment tasks.',
    supervisorFeedback: ''
  });
  const isInside = record.verificationStatus !== 'flagged';
  record.supervisorFeedback = isInside
    ? 'Awaiting supervisor sign-off.' : 'Outside the site boundary; awaiting faculty coordinator review.';

  persist();
  renderAll();
  showToast(`🎉 Check-Out Completed! ${record.hoursEarned} service hours submitted for ${isInside ? 'approval' : 'faculty review'}.`, 'success');
}

// -------------------------------------------------------------
// VIEW 3: FIELD SUPERVISOR STATION (DYNAMIC ROLLING QR)
// -------------------------------------------------------------

function startRollingQRTimer() {
  if (rollingQRInterval) clearInterval(rollingQRInterval);
  updateStationToken();
  rollingQRInterval = setInterval(updateStationToken, 1000);
}

/** Derives the token from the clock, so it stays right in throttled tabs. */
function updateStationToken() {
  const now = Date.now();
  const token = Core.stationToken(now, appState.stationKey);

  if (token !== appState.supervisorToken) {
    const previousToken = appState.supervisorToken;
    appState.supervisorToken = token;

    const tokenText = document.getElementById('supervisor-token-text');
    const qrPath = document.getElementById('supervisor-qr-path');
    const manualInput = document.getElementById('manual-token-input');

    if (tokenText) tokenText.innerText = token;
    if (qrPath) qrPath.setAttribute('d', Core.qrSvgPath(token));
    // Keep the demo field filled in, but never overwrite what somebody typed
    if (manualInput && manualInput.value === previousToken) manualInput.value = token;
  }

  const secondsLeft = Core.tokenSecondsLeft(now);
  const secondsDisplay = document.getElementById('qr-seconds-left');
  const bar = document.getElementById('qr-countdown-bar');
  if (secondsDisplay) secondsDisplay.innerText = secondsLeft;
  if (bar) bar.style.width = `${Math.round((secondsLeft / Core.TOKEN_STEP_SECONDS) * 100)}%`;
}

/** Switches this browser to a new random station key; older codes stop working. */
function handleRefreshSupervisorToken() {
  appState.stationKey = Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(36)).join('-');
  updateStationToken();
  showToast(`New dynamic code generated: ${appState.supervisorToken}`, 'info');
}

function formatElapsed(startedAt) {
  const minutes = Math.max(0, Math.floor((Date.now() - startedAt) / 60000));
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(Math.floor(minutes / 60))}h ${pad(minutes % 60)}m`;
}

function renderSupervisorStation() {
  const site = currentSite();
  const siteName = document.getElementById('supervisor-site-name');
  const contact = document.getElementById('supervisor-contact-info');
  if (siteName) siteName.innerText = `${site.locationName} Field Station`;
  if (contact) {
    contact.innerHTML = `Supervisor: <strong>${escapeHtml(site.supervisor.name)}</strong> (${escapeHtml(site.supervisor.role)}) &bull; Geofence: ${site.geofenceRadiusMeters}m`;
  }

  const onSite = appState.sessions.filter(s => s.projectId === site.id);
  const count = document.getElementById('supervisor-active-count');
  if (count) count.innerText = `${onSite.length} Volunteer${onSite.length === 1 ? '' : 's'} Active`;

  const rosterContainer = document.getElementById('supervisor-roster-list');
  if (!rosterContainer) return;
  if (onSite.length === 0) {
    rosterContainer.innerHTML = '<p class="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">Nobody is checked in at this site right now.</p>';
    return;
  }

  rosterContainer.innerHTML = onSite.map(session => {
    const student = appState.students.find(s => s.id === session.studentId);
    const isInside = session.distanceMeters <= site.geofenceRadiusMeters;
    return `
      <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div class="flex items-center space-x-3">
          <div class="w-9 h-9 flex-shrink-0 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-xs">
            ${escapeHtml(student.name.split(' ').map(n => n[0]).join(''))}
          </div>
          <div>
            <div class="flex items-center space-x-2">
              <span class="font-bold text-slate-800 text-xs">${escapeHtml(student.name)}</span>
              <span class="text-[10px] font-mono bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded">${escapeHtml(student.rollNo)}</span>
            </div>
            <p class="text-[11px] ${isInside ? 'text-slate-500' : 'text-rose-600 font-bold'}">${escapeHtml(session.task)} &bull; ${isInside ? 'Inside' : 'Outside'} Geofence (${session.distanceMeters}m)</p>
          </div>
        </div>

        <div class="flex items-center space-x-2 w-full sm:w-auto justify-between sm:justify-end">
          <span data-session-start="${session.startedAt}" class="font-mono text-xs font-bold text-emerald-700 bg-white px-2 py-1 rounded border border-slate-200 whitespace-nowrap">
            ${formatElapsed(session.startedAt)}
          </span>
          <button onclick="supervisorApproveStudent('${escapeHtml(student.id)}')" class="btn-primary text-xs py-1 px-3">
            <span>Sign-Off & Approve</span>
          </button>
        </div>
      </div>
    `;
  }).join('');
}

/** Checks a volunteer out and attests the hours. Out-of-bounds sessions still go to faculty. */
function supervisorApproveStudent(studentId) {
  const session = appState.sessions.find(s => s.studentId === studentId);
  if (!session) return;

  const record = closeSession(session, {
    verified: true,
    activityNotes: 'On-site work checked by the field supervisor at sign-off.',
    supervisorFeedback: 'Signed off on site by the field supervisor.'
  });
  persist();
  renderAll();
  if (record.verificationStatus === 'verified') {
    showToast(`Field supervisor sign-off granted for ${record.studentName}. ${record.hoursEarned} hours accredited.`, 'success');
  } else {
    showToast(`${record.studentName} signed off, but the check-in was out of bounds. Sent to faculty review.`, 'warning');
  }
}

function handleManualOverrideModal() {
  openCheckInModal();
}

// -------------------------------------------------------------
// VIEW 4: FACULTY COORDINATOR & AUDIT CENTER
// -------------------------------------------------------------

function geofenceRadius(projectId) {
  return appState.projects.find(p => p.id === projectId)?.geofenceRadiusMeters ?? '?';
}

function renderCoordinator() {
  const anomalyContainer = document.getElementById('coordinator-anomaly-list');
  if (anomalyContainer) {
    const flagged = appState.attendance.filter(a => a.verificationStatus === 'flagged');
    const count = document.getElementById('coordinator-anomaly-count');
    if (count) {
      count.className = `badge ${flagged.length ? 'badge-flagged' : 'badge-verified'}`;
      count.innerText = `${flagged.length} Anomal${flagged.length === 1 ? 'y' : 'ies'} Detected`;
    }
    if (flagged.length === 0) {
      anomalyContainer.innerHTML = `
        <div class="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center space-x-2">
          <span>✓ No out-of-perimeter check-ins are waiting for review.</span>
        </div>
      `;
    } else {
      anomalyContainer.innerHTML = flagged.map(rec => `
        <div class="p-4 rounded-xl bg-rose-50/50 border border-rose-200 space-y-3 text-xs">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div class="flex items-center space-x-2">
              <span class="font-bold text-slate-900">${escapeHtml(rec.studentName)} (${escapeHtml(rec.rollNo)})</span>
              <span class="text-[11px] bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded">
                ${rec.distanceMeters}m from site center (Limit ${geofenceRadius(rec.projectId)}m)
              </span>
            </div>
            <span class="text-slate-400 font-mono">${rec.date} &bull; ${rec.checkInTime}</span>
          </div>

          <p class="text-slate-700 bg-white p-2.5 rounded-lg border border-rose-100">
            <strong>Student Note:</strong> "${escapeHtml(rec.activityNotes)}"
          </p>

          <div class="flex items-center justify-end space-x-2 pt-1">
            <button onclick="handleRejectRecord('${rec.id}')" class="btn-secondary text-rose-700 border-rose-300 hover:bg-rose-50 text-xs py-1 px-3">
              Reject Claim
            </button>
            <button onclick="handleApproveAnomaly('${rec.id}')" class="btn-primary text-xs py-1 px-3">
              Approve with Coordinator Exemption
            </button>
          </div>
        </div>
      `).join('');
    }
  }

  filterCoordinatorStudents(document.getElementById('coordinator-search-input')?.value || '');
}

function filterCoordinatorStudents(searchQuery) {
  const tbody = document.getElementById('coordinator-student-tbody');
  if (!tbody) return;

  const query = searchQuery.toLowerCase().trim();
  const filtered = appState.students.filter(s =>
    s.name.toLowerCase().includes(query) || s.rollNo.toLowerCase().includes(query) || s.department.toLowerCase().includes(query)
  );

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-slate-500">No students match your search.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(s => {
    const pct = Math.min(100, Math.round((s.completedHours / s.requiredHours) * 100));
    const isComplete = pct >= 100;

    return `
      <tr class="hover:bg-slate-50 transition-colors">
        <td class="py-2.5 px-3">
          <div class="font-bold text-slate-800">${s.name}</div>
          <div class="text-[10px] text-slate-400 font-mono">${s.email}</div>
        </td>
        <td class="py-2.5 px-3">
          <span class="font-mono font-bold text-slate-700">${s.rollNo}</span>
          <span class="text-[11px] text-slate-500 block">${s.department}</span>
        </td>
        <td class="py-2.5 px-3 text-slate-700">${s.projectName}</td>
        <td class="py-2.5 px-3">
          <div class="flex items-center space-x-2">
            <span class="font-bold text-slate-800">${s.completedHours}</span>
            <span class="text-slate-400">/ ${s.requiredHours} hrs</span>
            <span class="text-[10px] font-bold ${isComplete ? 'text-emerald-600' : 'text-slate-600'}">(${pct}%)</span>
          </div>
          <div class="w-24 bg-slate-200 h-1.5 rounded-full mt-1 overflow-hidden">
            <div class="${isComplete ? 'bg-emerald-500' : 'bg-blue-600'} h-full rounded-full" style="width: ${pct}%;"></div>
          </div>
        </td>
        <td class="py-2.5 px-3 font-bold text-slate-700">${s.attendanceRate}%</td>
        <td class="py-2.5 px-3">
          ${isComplete
            ? '<span class="badge badge-verified">Credits Fulfilled</span>'
            : '<span class="badge badge-pending">In Progress</span>'
          }
        </td>
        <td class="py-2.5 px-3 text-right">
          <button onclick="openTranscriptForStudent('${s.id}')" class="text-xs font-bold text-emerald-600 hover:text-emerald-800">
            View Certificate &rarr;
          </button>
        </td>
      </tr>
    `;
  }).join('');
}

function handleApproveAnomaly(recordId) {
  const rec = appState.attendance.find(a => a.id === recordId);
  if (rec) {
    const isExemption = rec.geoStatus !== 'inside_geofence';
    verifyRecord(rec);
    rec.supervisorFeedback += isExemption
      ? ' [Approved by Faculty Coordinator under field exemption]'
      : ' [Approved by Faculty Coordinator]';
    persist();
    renderAll();
    showToast(`Approved session for ${rec.studentName}${isExemption ? ' with coordinator exemption' : ''}`, 'success');
  }
}

function handleRejectRecord(recordId) {
  const rec = appState.attendance.find(a => a.id === recordId);
  if (rec) {
    rec.verificationStatus = 'rejected';
    rec.supervisorFeedback += ' [Rejected by Coordinator: unverified perimeter breach]';
    persist();
    renderAll();
    showToast(`Session for ${rec.studentName} rejected`, 'warning');
  }
}

function handleBatchApprovePending() {
  let count = 0;
  appState.attendance.forEach(a => {
    if (a.verificationStatus === 'pending') {
      verifyRecord(a);
      count++;
    }
  });

  persist();
  renderAll();
  showToast(`Successfully batch-approved ${count} pending attendance record(s)`, 'success');
}

// -------------------------------------------------------------
// VIEW 5: COMMUNITY PROJECTS DIRECTORY
// -------------------------------------------------------------

function renderProjects() {
  const grid = document.getElementById('projects-grid');
  if (!grid) return;

  grid.innerHTML = appState.projects.map(proj => `
    <div class="card-base p-6 space-y-4 flex flex-col justify-between">
      <div class="space-y-3">
        <div class="flex items-start justify-between gap-2">
          <div>
            <span class="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
              ${proj.category}
            </span>
            <h3 class="text-lg font-bold text-slate-900 mt-2 font-['Outfit',sans-serif]">${proj.title}</h3>
          </div>
          <span class="badge badge-verified">${proj.status}</span>
        </div>

        <p class="text-xs text-slate-600 leading-relaxed">${proj.description}</p>

        <div class="bg-slate-50 p-3 rounded-xl border border-slate-200 text-xs space-y-1.5">
          <div class="flex items-center justify-between">
            <span class="text-slate-500">Partner Organization:</span>
            <span class="font-bold text-slate-800">${proj.partner}</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-slate-500">Location & Geofence:</span>
            <span class="font-medium text-slate-800">📍 ${proj.locationName} (±${proj.geofenceRadiusMeters}m)</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-slate-500">Site Supervisor:</span>
            <span class="font-medium text-slate-800">${proj.supervisor.name} (${proj.supervisor.role})</span>
          </div>
          <div class="flex items-center justify-between">
            <span class="text-slate-500">Faculty Coordinator:</span>
            <span class="font-medium text-slate-800">${proj.facultyInCharge}</span>
          </div>
        </div>
      </div>

      <div class="pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
        <div>
          <span class="font-bold text-slate-900">${proj.activeStudents}</span>
          <span class="text-slate-500"> Volunteers &bull; </span>
          <span class="font-bold text-emerald-700">${proj.completedHoursTotal}</span>
          <span class="text-slate-500"> hrs completed</span>
        </div>
        <button onclick="switchView('student')" class="text-xs font-bold text-emerald-600 hover:text-emerald-700">
          Check In &rarr;
        </button>
      </div>
    </div>
  `).join('');
}

function openNewProjectModal() {
  showToast('Community Project Registry: Configure title, partner NGO, and GPS coordinates', 'info');
  alert("In production, this opens the Project Onboarding Wizard to define GPS polygon coordinates, partner MoUs, and credit requirements.");
}

// -------------------------------------------------------------
// VIEW 6: MASTER ATTENDANCE LOGBOOK & AUDIT TRAIL
// -------------------------------------------------------------

function renderLogbook() {
  applyLogbookFilters();
}

function applyLogbookFilters() {
  const tbody = document.getElementById('master-logbook-tbody');
  if (!tbody) return;

  const projectFilter = document.getElementById('logbook-project-filter')?.value || 'all';
  const statusFilter = document.getElementById('logbook-status-filter')?.value || 'all';
  const query = document.getElementById('logbook-search-input')?.value.toLowerCase().trim() || '';

  const filtered = appState.attendance.filter(r => {
    const matchesProject = projectFilter === 'all' || r.projectId === projectFilter;
    const matchesStatus = statusFilter === 'all' || r.verificationStatus === statusFilter;
    const matchesSearch = query === '' ||
      r.studentName.toLowerCase().includes(query) ||
      r.rollNo.toLowerCase().includes(query) ||
      r.taskCategory.toLowerCase().includes(query);

    return matchesProject && matchesStatus && matchesSearch;
  });

  if (filtered.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" class="py-6 text-center text-slate-400">No attendance records match your filter criteria.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered.map(r => {
    const isInside = r.geoStatus === 'inside_geofence';

    return `
      <tr class="hover:bg-slate-50 transition-colors">
        <td class="py-3 px-4 font-mono font-medium whitespace-nowrap">${r.date}</td>
        <td class="py-3 px-4">
          <div class="font-bold text-slate-900">${escapeHtml(r.studentName)}</div>
          <div class="text-[10px] text-slate-400 font-mono">${r.rollNo} &bull; ${r.department}</div>
        </td>
        <td class="py-3 px-4">
          <div class="font-medium text-slate-800">${escapeHtml(r.taskCategory)}</div>
          <div class="text-[10px] text-slate-500">${r.projectName}</div>
        </td>
        <td class="py-3 px-4 font-mono text-slate-600">
          ${r.checkInTime} &rarr; ${r.checkOutTime || 'Present'}
        </td>
        <td class="py-3 px-4 font-bold text-slate-900">${r.hoursEarned} hrs</td>
        <td class="py-3 px-4">
          <span class="inline-flex items-center space-x-1 text-[11px] font-mono ${isInside ? 'text-emerald-700' : 'text-rose-600 font-bold'}">
            <span>${isInside ? '✓' : '⚠'}</span>
            <span>${r.distanceMeters}m (${isInside ? 'Inside' : 'Outside'})</span>
          </span>
        </td>
        <td class="py-3 px-4">${statusBadge(r)}</td>
        <td class="py-3 px-4 text-right">
          ${r.verificationStatus !== 'verified'
            ? `<button onclick="handleApproveAnomaly('${r.id}')" class="text-xs text-emerald-600 hover:text-emerald-800 font-bold">Approve</button>`
            : `<span class="text-xs text-slate-400">Attested</span>`
          }
        </td>
      </tr>
    `;
  }).join('');
}

// -------------------------------------------------------------
// LIVE SESSION STOPWATCH TIMER
// -------------------------------------------------------------

function startStopwatch() {
  if (stopwatchInterval) clearInterval(stopwatchInterval);
  stopwatchInterval = setInterval(updateElapsedTimes, 1000);
}

function updateElapsedTimes() {
  document.querySelectorAll('[data-session-start]').forEach(el => {
    el.innerText = formatElapsed(Number(el.dataset.sessionStart));
  });

  const session = currentSession();
  const el = document.getElementById('session-stopwatch');
  if (!session || !el) return;

  const seconds = Math.max(0, Math.floor((Date.now() - session.startedAt) / 1000));
  el.innerText = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':');
}

// -------------------------------------------------------------
// MODALS, EXPORTS & TRANSCRIPT GENERATION
// -------------------------------------------------------------

let modalReturnFocus = null;

function setPageInert(inert) {
  ['landing-page-container', 'demo-app-container'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.inert = inert;
  });
}

function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modalReturnFocus = document.activeElement;
  modal.classList.add('active');
  setPageInert(true);
  modal.querySelector('.modal-content').focus();
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (!modal) return;
  modal.classList.remove('active');
  setPageInert(false);
  if (modalReturnFocus) modalReturnFocus.focus();
  modalReturnFocus = null;
}

function openCheckInModal() {
  updateModalBoundaryHint();
  openModal('modal-check-in');
}

function updateModalBoundaryHint() {
  const hint = document.getElementById('modal-boundary-hint');
  const projectId = document.getElementById('modal-project-select').value;
  if (hint) hint.innerText = `Up to ${geofenceRadius(projectId)}m is inside the boundary`;
}

function handleFormCheckIn(event) {
  event.preventDefault();

  const studentId = document.getElementById('modal-student-select').value;
  const projectId = document.getElementById('modal-project-select').value;
  const distance = parseInt(document.getElementById('modal-distance-input').value, 10);
  const hours = parseFloat(document.getElementById('modal-hours-input').value);
  const task = document.getElementById('modal-task-input').value;
  const notes = document.getElementById('modal-notes-input').value;

  const student = appState.students.find(s => s.id === studentId);
  const project = appState.projects.find(p => p.id === projectId);
  const isInside = distance <= project.geofenceRadiusMeters;
  const end = new Date();

  addRecord({
    student,
    project,
    start: new Date(end.getTime() - hours * 3600000),
    end,
    hours,
    distance,
    verified: true,
    checkInMethod: 'Manual Field Simulator',
    taskCategory: task,
    activityNotes: notes || 'Field attendance entered by coordinator.',
    proofPhoto: null,
    supervisorFeedback: isInside ? 'Direct entry verified on site.' : 'Flagged out-of-perimeter check-in.'
  });
  persist();

  closeModal('modal-check-in');
  renderAll();
  showToast(`Recorded attendance for ${student.name} (${hours} hrs)`, 'success');
}

function openTranscriptModal() {
  openTranscriptForStudent(appState.currentStudentId);
}

function openTranscriptForStudent(studentId) {
  const student = appState.students.find(s => s.id === studentId) || appState.students[0];
  const project = appState.projects.find(p => p.id === student.projectId);
  const records = appState.attendance.filter(a => a.studentId === student.id && a.verificationStatus !== 'rejected');
  const inside = records.filter(a => a.geoStatus === 'inside_geofence').length;
  const verified = records.filter(a => a.verificationStatus === 'verified').length;

  const hoursPct = Math.min(100, Math.round((student.completedHours / student.requiredHours) * 100));
  const insidePct = records.length ? Math.round((inside / records.length) * 100) : 0;
  const compliance = (passed, text) => ({ passed, text });

  const fields = {
    'transcript-student-name': student.name,
    'transcript-student-roll': student.rollNo,
    'transcript-department': student.department,
    'transcript-project': project.title,
    'transcript-hours-required': `${student.requiredHours.toFixed(1)} Hours`,
    'transcript-hours-earned': `${student.completedHours.toFixed(1)} Hours`,
    'transcript-hours-compliance': compliance(hoursPct >= 100, `${hoursPct}% Satisfied`),
    'transcript-geofence': records.length ? `${inside} of ${records.length} sessions (${insidePct}%)` : 'No sessions logged',
    'transcript-geofence-compliance': compliance(insidePct > 90, insidePct > 90 ? 'Passed' : 'Not met'),
    'transcript-signoffs': records.length ? `${verified} of ${records.length} sessions` : 'No sessions logged',
    'transcript-signoffs-compliance': compliance(records.length > 0 && verified === records.length,
      records.length > 0 && verified === records.length ? 'Verified' : 'Incomplete'),
    'transcript-supervisor-name': project.supervisor.name,
    'transcript-supervisor-role': `Field Supervisor & ${project.supervisor.role}`,
    'transcript-faculty-name': project.facultyInCharge.replace(/ \(.*\)$/, '')
  };
  for (const [id, value] of Object.entries(fields)) {
    const el = document.getElementById(id);
    if (!el) continue;
    if (typeof value === 'string') {
      el.innerText = value;
    } else {
      el.innerText = value.text;
      el.classList.toggle('text-emerald-700', value.passed);
      el.classList.toggle('text-amber-700', !value.passed);
    }
  }

  renderTranscriptHash(student, records);
  openModal('modal-transcript');
}

/** 128-bit fingerprint of the figures on the transcript. It changes if any of them change. */
async function renderTranscriptHash(student, records) {
  const el = document.getElementById('transcript-hash');
  if (!el) return;
  el.innerText = 'unavailable';
  if (!window.crypto?.subtle) return; // plain-http pages have no crypto.subtle

  const content = JSON.stringify([
    student.rollNo, student.name, student.department, student.completedHours, student.requiredHours,
    records.map(r => [r.id, r.date, r.projectId, r.hoursEarned, r.distanceMeters, r.verificationStatus])
  ]);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(content));
  el.innerText = Array.from(new Uint8Array(digest).slice(0, 16), b => b.toString(16).padStart(2, '0'))
    .join('').match(/.{4}/g).join('-');
}

function exportCSV() {
  const columns = [
    ['Attendance ID', a => a.id],
    ['Date', a => a.date],
    ['Student Name', a => a.studentName],
    ['Roll Number', a => a.rollNo],
    ['Department', a => a.department],
    ['Project ID', a => a.projectId],
    ['Project Name', a => a.projectName],
    ['Check-In Time', a => a.checkInTime],
    ['Check-Out Time', a => a.checkOutTime],
    ['Hours Earned', a => a.hoursEarned],
    ['Verification Status', a => a.verificationStatus],
    ['Geofence Distance (Meters)', a => a.distanceMeters],
    ['Geofence Status', a => a.geoStatus],
    ['Supervisor Name', a => a.supervisorName],
    ['Task Category', a => a.taskCategory],
    ['Activity Notes', a => a.activityNotes],
    ['Supervisor Feedback', a => a.supervisorFeedback]
  ];
  const csv = Core.toCsv([
    columns.map(([header]) => header),
    ...appState.attendance.map(record => columns.map(([, value]) => value(record)))
  ]);

  // The byte order mark makes Excel read the file as UTF-8
  const url = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `CivicTrack_Master_Attendance_Report_${Core.localDate(new Date())}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);

  showToast('Master Attendance CSV exported successfully!', 'success');
}

// -------------------------------------------------------------
// TOAST NOTIFICATIONS
// -------------------------------------------------------------

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type === 'error' ? 'toast-error' : type === 'warning' ? 'toast-warning' : ''}`;
  const text = document.createElement('span');
  text.textContent = message;
  toast.appendChild(text);

  container.appendChild(toast);

  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateX(100%)';
    toast.style.transition = 'all 0.3s ease';
    setTimeout(() => toast.remove(), 300);
  }, 4000);
}

// Global exposure for event handlers
window.launchDemoApp = launchDemoApp;
window.returnToLandingHome = returnToLandingHome;
window.goToLandingHome = goToLandingHome;
window.startLiveCamera = startLiveCamera;
window.stopLiveCamera = stopLiveCamera;
window.toggleLiveCamera = toggleLiveCamera;
window.captureCameraProof = captureCameraProof;
window.switchView = switchView;
window.switchRole = switchRole;
window.changeStudentProfile = changeStudentProfile;
window.updateGeofenceSimulation = updateGeofenceSimulation;
window.measureDeviceDistance = measureDeviceDistance;
window.handleStudentScanToken = handleStudentScanToken;
window.handleCheckOutCurrentStudent = handleCheckOutCurrentStudent;
window.handleRefreshSupervisorToken = handleRefreshSupervisorToken;
window.supervisorApproveStudent = supervisorApproveStudent;
window.handleManualOverrideModal = handleManualOverrideModal;
window.handleApproveAnomaly = handleApproveAnomaly;
window.handleRejectRecord = handleRejectRecord;
window.handleBatchApprovePending = handleBatchApprovePending;
window.filterCoordinatorStudents = filterCoordinatorStudents;
window.openNewProjectModal = openNewProjectModal;
window.applyLogbookFilters = applyLogbookFilters;
window.openModal = openModal;
window.closeModal = closeModal;
window.openCheckInModal = openCheckInModal;
window.updateModalBoundaryHint = updateModalBoundaryHint;
window.resetDemoData = resetDemoData;
window.handleFormCheckIn = handleFormCheckIn;
window.openTranscriptModal = openTranscriptModal;
window.openTranscriptForStudent = openTranscriptForStudent;
window.exportCSV = exportCSV;
window.showToast = showToast;
