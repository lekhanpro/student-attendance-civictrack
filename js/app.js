/**
 * CivicTrack - Application Controller & Interactive Logic
 * Features: Landing Page Routing, Role Switcher, Real Live Camera Access,
 * Geofence GPS Radar, Dynamic Rolling QR, and NAAC Audit Reports.
 */

// Application State
let appState = {
  currentRole: 'overview',
  activeView: 'overview',
  currentStudentId: 'std-1',
  currentProjectId: 'proj-1',
  simulatedDistance: 38,
  supervisorToken: 'CKT-9281-VLG',
  tokenSecondsLeft: 26,
  projects: [],
  students: [],
  attendance: [],
  activeSessionStartTime: Date.now() - (3 * 3600 + 45 * 60 + 12) * 1000, // 3h 45m ago
  isCurrentlyCheckedIn: true,
  isCameraLive: false,
  cameraMediaStream: null,
  capturedPhotoProof: null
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

  // Populate student selector in Student Portal
  const studentSelect = document.getElementById('student-selector');
  const modalStudentSelect = document.getElementById('modal-student-select');
  if (studentSelect) {
    studentSelect.innerHTML = appState.students.map(s => `
      <option value="${s.id}" ${s.id === appState.currentStudentId ? 'selected' : ''}>
        ${s.name} (${s.rollNo})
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
}

// -------------------------------------------------------------
// LANDING PAGE & DEMO TRANSITION ROUTING
// -------------------------------------------------------------

function launchDemoApp(targetView = 'overview') {
  const landing = document.getElementById('landing-page-container');
  const demo = document.getElementById('demo-app-container');

  if (landing) landing.classList.add('hidden');
  if (demo) demo.classList.remove('hidden');

  if (targetView === 'student') {
    switchRole('student');
    switchView('student');
    showToast('Launched Demo in Student Volunteer mode. Camera Scanner Ready!', 'info');
  } else if (targetView === 'supervisor') {
    switchRole('supervisor');
    switchView('supervisor');
  } else if (targetView === 'coordinator') {
    switchRole('coordinator');
    switchView('coordinator');
  } else {
    switchRole('overview');
    switchView('overview');
    showToast('Entered CivicTrack Live Demo Console', 'info');
  }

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

  try {
    showToast('Requesting device camera permissions...', 'info');

    // Prefer environment/back camera if mobile, fallback to default
    let stream = null;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } }
      });
    } catch (e) {
      // Fallback to basic video constraint
      stream = await navigator.mediaDevices.getUserMedia({ video: true });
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

    showToast('✓ Live device camera stream active!', 'success');
  } catch (err) {
    console.error('Camera access error:', err);
    appState.isCameraLive = false;
    showToast('Camera access denied or unavailable. You can still scan tokens via input or simulator.', 'warning');
  }
}

function stopLiveCamera() {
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

  showToast('Live camera stopped', 'info');
}

function toggleLiveCamera() {
  if (appState.isCameraLive) {
    stopLiveCamera();
  } else {
    startLiveCamera();
  }
}

function captureCameraProof() {
  const flash = document.getElementById('camera-flash-overlay');
  const preview = document.getElementById('captured-proof-preview');
  const previewImg = document.getElementById('captured-proof-img');
  const canvas = document.getElementById('camera-snapshot-canvas');
  const video = document.getElementById('camera-video-element');

  // Trigger white flash animation
  if (flash) {
    flash.classList.remove('camera-flash');
    void flash.offsetWidth; // trigger reflow
    flash.classList.add('camera-flash');
  }

  if (appState.isCameraLive && video && canvas) {
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    appState.capturedPhotoProof = dataUrl;

    if (previewImg) previewImg.src = dataUrl;
    if (preview) preview.classList.remove('hidden');

    showToast('📸 Live frame captured as verified photo proof!', 'success');
  } else {
    // If camera not yet started, take simulated high-res photo proof
    const sampleProof = 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=400&auto=format&fit=crop&q=80';
    appState.capturedPhotoProof = sampleProof;

    if (previewImg) previewImg.src = sampleProof;
    if (preview) preview.classList.remove('hidden');

    showToast('📸 Photo proof attached to active session! (Tip: Start Live Camera for real device snapshot)', 'info');
  }
}

// -------------------------------------------------------------
// VIEW SWITCHING & ROLE PERSPECTIVE MANAGEMENT
// -------------------------------------------------------------

function switchView(viewId) {
  appState.activeView = viewId;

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
      if (id === viewId) {
        btn.className = 'px-3 py-1.5 rounded-lg transition-colors font-semibold text-emerald-700 bg-emerald-50';
      } else {
        btn.className = 'px-3 py-1.5 rounded-lg transition-colors hover:text-slate-900 hover:bg-slate-100 font-medium text-slate-600';
      }
    }
  });

  renderCurrentView(viewId);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function switchRole(roleId) {
  appState.currentRole = roleId;

  const roles = ['student', 'supervisor', 'coordinator', 'overview'];
  roles.forEach(r => {
    const btn = document.getElementById(`role-btn-${r}`);
    if (btn) {
      if (r === roleId) {
        btn.className = 'px-2.5 py-1.5 rounded-md font-medium text-white bg-slate-900 border border-slate-900 flex items-center space-x-1.5 shadow-sm';
      } else {
        btn.className = 'px-2.5 py-1.5 rounded-md font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 flex items-center space-x-1.5';
      }
    }
  });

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
    .reduce((sum, a) => sum + (parseFloat(a.hoursEarned) || 0), 0) + 3070;
  
  const metricHours = document.getElementById('metric-total-hours');
  if (metricHours) metricHours.innerText = totalVerifiedHours.toLocaleString();

  const flaggedOrPending = appState.attendance
    .filter(a => a.verificationStatus === 'flagged' || a.verificationStatus === 'pending').length;
  const metricPending = document.getElementById('metric-pending-reviews');
  if (metricPending) metricPending.innerText = flaggedOrPending;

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
    const recent = [...appState.attendance].reverse().slice(0, 4);
    feedContainer.innerHTML = recent.map(rec => {
      const isInside = rec.geoStatus === 'inside_geofence';
      const statusBadge = rec.verificationStatus === 'verified'
        ? '<span class="badge badge-verified">Verified</span>'
        : rec.verificationStatus === 'flagged'
        ? '<span class="badge badge-flagged">Flagged Out-of-Bounds</span>'
        : '<span class="badge badge-pending">Pending</span>';

      return `
        <div class="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1 text-xs">
          <div class="flex items-center justify-between">
            <span class="font-bold text-slate-900">${rec.studentName}</span>
            ${statusBadge}
          </div>
          <p class="text-[11px] text-slate-600">${rec.taskCategory} &bull; ${rec.hoursEarned} hrs</p>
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
  const student = appState.students.find(s => s.id === appState.currentStudentId) || appState.students[0];
  const project = appState.projects.find(p => p.id === student.projectId) || appState.projects[0];

  // Header info
  document.getElementById('student-name').innerText = student.name;
  document.getElementById('student-roll').innerText = student.rollNo;
  document.getElementById('student-dept').innerText = `${student.department} • ${student.semester}`;
  document.getElementById('student-project-name').innerText = project.title;
  document.getElementById('student-avatar').src = student.avatar;

  // Hours progress
  const pct = Math.min(100, Math.round((student.completedHours / student.requiredHours) * 100));
  document.getElementById('student-progress-pct').innerText = `${pct}%`;
  document.getElementById('student-completed-hours').innerText = student.completedHours.toFixed(1);
  document.getElementById('student-required-hours').innerText = student.requiredHours;
  document.getElementById('student-progress-bar').style.width = `${pct}%`;

  // Student history table
  const tbody = document.getElementById('student-history-tbody');
  if (tbody) {
    const studentRecords = appState.attendance.filter(a => a.studentId === student.id);
    if (studentRecords.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-4 text-center text-slate-400">No field sessions recorded yet. Scan QR code above to check in.</td></tr>`;
    } else {
      tbody.innerHTML = studentRecords.map(r => {
        const statusBadge = r.verificationStatus === 'verified'
          ? '<span class="badge badge-verified">Verified</span>'
          : r.verificationStatus === 'flagged'
          ? '<span class="badge badge-flagged">Flagged</span>'
          : '<span class="badge badge-pending">Pending Review</span>';

        const geoPill = r.geoStatus === 'inside_geofence'
          ? '<span class="text-emerald-700 font-mono text-[11px]">✓ ' + r.distanceMeters + 'm (Inside)</span>'
          : '<span class="text-rose-600 font-mono font-bold text-[11px]">⚠ ' + r.distanceMeters + 'm (Outside)</span>';

        return `
          <tr class="hover:bg-slate-50 transition-colors">
            <td class="py-2.5 px-3 font-mono">${r.date}</td>
            <td class="py-2.5 px-3">
              <div class="font-bold text-slate-800">${r.taskCategory}</div>
              <div class="text-[10px] text-slate-500">${r.projectName}</div>
            </td>
            <td class="py-2.5 px-3 font-mono text-slate-600">${r.checkInTime} &rarr; ${r.checkOutTime || 'Active'}</td>
            <td class="py-2.5 px-3 font-bold text-slate-900">${r.hoursEarned} hrs</td>
            <td class="py-2.5 px-3">${geoPill}</td>
            <td class="py-2.5 px-3">${statusBadge}</td>
            <td class="py-2.5 px-3 text-[11px] text-slate-500 max-w-xs truncate" title="${r.supervisorFeedback}">
              ${r.supervisorFeedback}
            </td>
          </tr>
        `;
      }).join('');
    }
  }

  // Active session card visibility
  const sessionCard = document.getElementById('student-active-session-card');
  if (sessionCard) {
    sessionCard.style.display = appState.isCurrentlyCheckedIn ? 'block' : 'none';
  }

  updateGeofenceSimulation(appState.simulatedDistance);
}

function changeStudentProfile(studentId) {
  appState.currentStudentId = studentId;
  renderStudentPortal();
  showToast(`Switched view to student ${studentId}`, 'info');
}

function updateGeofenceSimulation(distance) {
  appState.simulatedDistance = parseInt(distance, 10);
  const display = document.getElementById('slider-distance-display');
  const pill = document.getElementById('geofence-status-pill');
  const marker = document.getElementById('radar-student-marker');

  if (display) display.innerText = `${appState.simulatedDistance} meters`;

  // Perimeter boundary is 150m for demo site
  const isInside = appState.simulatedDistance <= 150;

  if (pill) {
    if (isInside) {
      pill.className = 'badge badge-verified';
      pill.innerText = `● Inside Site Boundary (${appState.simulatedDistance}m)`;
    } else {
      pill.className = 'badge badge-flagged';
      pill.innerText = `⚠ Outside Perimeter (${appState.simulatedDistance}m)`;
    }
  }

  // Position student marker on radar based on distance
  if (marker) {
    const scaleFactor = Math.min(1.8, appState.simulatedDistance / 100);
    const offsetX = Math.round(25 * scaleFactor);
    const offsetY = Math.round(-20 * scaleFactor);
    marker.style.transform = `translate(${offsetX}px, ${offsetY}px)`;
  }
}

function handleStudentScanToken() {
  const input = document.getElementById('manual-token-input');
  const token = input ? input.value.trim().toUpperCase() : '';

  if (!token) {
    showToast('Please enter or scan a valid station token', 'error');
    return;
  }

  const isInside = appState.simulatedDistance <= 150;

  // If outside boundary, warn but allow with flagged status
  if (!isInside) {
    const confirmOutside = confirm(
      `Warning: Your GPS coordinates indicate you are ${appState.simulatedDistance}m from the project center (outside 150m boundary).\n\nYour session will be FLAGGED for faculty audit review. Do you wish to continue?`
    );
    if (!confirmOutside) return;
  }

  // Set active check-in session
  appState.isCurrentlyCheckedIn = true;
  appState.activeSessionStartTime = Date.now();
  renderStudentPortal();

  if (isInside) {
    showToast(`✓ Check-In Success! Geofence verified (${appState.simulatedDistance}m). Session active.`, 'success');
  } else {
    showToast(`⚠ Checked in, but FLAGGED: ${appState.simulatedDistance}m outside site perimeter.`, 'warning');
  }
}

function handleCheckOutCurrentStudent() {
  if (!appState.isCurrentlyCheckedIn) return;

  const hours = 4.5;
  const isInside = appState.simulatedDistance <= 150;
  const student = appState.students.find(s => s.id === appState.currentStudentId);

  // Create new attendance record
  const newRecord = {
    id: `att-${Date.now().toString().slice(-4)}`,
    studentId: student.id,
    studentName: student.name,
    rollNo: student.rollNo,
    department: student.department.split(' ')[0],
    projectId: student.projectId,
    projectName: student.projectName,
    date: new Date().toISOString().split('T')[0],
    checkInTime: '09:00 AM',
    checkOutTime: '01:30 PM',
    hoursEarned: hours,
    verificationStatus: isInside ? 'verified' : 'flagged',
    geoStatus: isInside ? 'inside_geofence' : 'out_of_bounds',
    distanceMeters: appState.simulatedDistance,
    checkInMethod: 'Live Camera QR + GPS Radar',
    supervisorName: 'Ramesh Kulkarni',
    taskCategory: 'Field Project Work',
    activityNotes: 'Completed on-site assignment tasks and submitted photo evidence via device camera.',
    proofPhoto: appState.capturedPhotoProof || 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=400&auto=format&fit=crop&q=80',
    supervisorFeedback: isInside ? 'Verified and approved on site by supervisor.' : 'Supervisor flagged: outside standard boundary.',
    timestamp: new Date().toISOString()
  };

  appState.attendance.unshift(newRecord);
  student.completedHours += hours;
  appState.isCurrentlyCheckedIn = false;

  window.CivicTrackDB.saveAttendance(appState.attendance);
  window.CivicTrackDB.saveStudents(appState.students);

  renderAll();
  showToast(`🎉 Check-Out Completed! ${hours} service hours submitted.`, 'success');
}

// -------------------------------------------------------------
// VIEW 3: FIELD SUPERVISOR STATION (DYNAMIC ROLLING QR)
// -------------------------------------------------------------

function startRollingQRTimer() {
  if (rollingQRInterval) clearInterval(rollingQRInterval);

  rollingQRInterval = setInterval(() => {
    appState.tokenSecondsLeft--;

    if (appState.tokenSecondsLeft <= 0) {
      handleRefreshSupervisorToken(false);
      appState.tokenSecondsLeft = 30;
    }

    const secondsDisplay = document.getElementById('qr-seconds-left');
    const bar = document.getElementById('qr-countdown-bar');

    if (secondsDisplay) secondsDisplay.innerText = appState.tokenSecondsLeft;
    if (bar) {
      const pct = Math.round((appState.tokenSecondsLeft / 30) * 100);
      bar.style.width = `${pct}%`;
    }
  }, 1000);
}

function handleRefreshSupervisorToken(showNotification = true) {
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  appState.supervisorToken = `CKT-${randomSuffix}-VLG`;

  const tokenText = document.getElementById('supervisor-token-text');
  const manualInput = document.getElementById('manual-token-input');

  if (tokenText) tokenText.innerText = appState.supervisorToken;
  if (manualInput) manualInput.value = appState.supervisorToken;

  if (showNotification) {
    showToast(`New dynamic code generated: ${appState.supervisorToken}`, 'info');
  }
}

function renderSupervisorStation() {
  const rosterContainer = document.getElementById('supervisor-roster-list');
  if (rosterContainer) {
    const activeVolunteers = [
      { name: 'Aryan Verma', roll: '22CS084', task: 'Computer Lab Teaching', elapsed: '03h 45m', distance: 38 },
      { name: 'Aisha Siddiqui', roll: '22IS055', task: 'Cyber Hygiene Survey', elapsed: '02h 20m', distance: 45 },
      { name: 'Sneha Patel', roll: '22EC042', task: 'Network Equipment Setup', elapsed: '01h 10m', distance: 52 }
    ];

    rosterContainer.innerHTML = activeVolunteers.map(vol => `
      <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div class="flex items-center space-x-3">
          <div class="w-9 h-9 rounded-full bg-emerald-100 text-emerald-800 font-bold flex items-center justify-center text-xs">
            ${vol.name.split(' ').map(n=>n[0]).join('')}
          </div>
          <div>
            <div class="flex items-center space-x-2">
              <span class="font-bold text-slate-800 text-xs">${vol.name}</span>
              <span class="text-[10px] font-mono bg-slate-200 text-slate-700 px-1.5 py-0.2 rounded">${vol.roll}</span>
            </div>
            <p class="text-[11px] text-slate-500">${vol.task} &bull; Inside Geofence (±${vol.distance}m)</p>
          </div>
        </div>

        <div class="flex items-center space-x-2 w-full sm:w-auto justify-between sm:justify-end">
          <span class="font-mono text-xs font-bold text-emerald-700 bg-white px-2 py-1 rounded border border-slate-200">
            ${vol.elapsed}
          </span>
          <button onclick="supervisorApproveStudent('${vol.name}')" class="btn-primary text-xs py-1 px-3">
            <span>Sign-Off & Approve</span>
          </button>
        </div>
      </div>
    `).join('');
  }
}

function supervisorApproveStudent(name) {
  showToast(`Field supervisor sign-off granted for ${name}. Hours accredited.`, 'success');
}

function handleManualOverrideModal() {
  openCheckInModal();
}

// -------------------------------------------------------------
// VIEW 4: FACULTY COORDINATOR & AUDIT CENTER
// -------------------------------------------------------------

function renderCoordinator() {
  const anomalyContainer = document.getElementById('coordinator-anomaly-list');
  if (anomalyContainer) {
    const flagged = appState.attendance.filter(a => a.verificationStatus === 'flagged');
    if (flagged.length === 0) {
      anomalyContainer.innerHTML = `
        <div class="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center space-x-2">
          <span>✓ All student field check-ins are verified within designated geofences. No active anomalies.</span>
        </div>
      `;
    } else {
      anomalyContainer.innerHTML = flagged.map(rec => `
        <div class="p-4 rounded-xl bg-rose-50/50 border border-rose-200 space-y-3 text-xs">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div class="flex items-center space-x-2">
              <span class="font-bold text-slate-900">${rec.studentName} (${rec.rollNo})</span>
              <span class="text-[11px] bg-rose-100 text-rose-800 font-bold px-2 py-0.5 rounded">
                ${rec.distanceMeters}m from boundary (Outside 150m)
              </span>
            </div>
            <span class="text-slate-400 font-mono">${rec.date} &bull; ${rec.checkInTime}</span>
          </div>

          <p class="text-slate-700 bg-white p-2.5 rounded-lg border border-rose-100">
            <strong>Student Note:</strong> "${rec.activityNotes}"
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

  filterCoordinatorStudents('');
}

function filterCoordinatorStudents(searchQuery) {
  const tbody = document.getElementById('coordinator-student-tbody');
  if (!tbody) return;

  const query = searchQuery.toLowerCase().trim();
  const filtered = appState.students.filter(s =>
    s.name.toLowerCase().includes(query) || s.rollNo.toLowerCase().includes(query) || s.department.toLowerCase().includes(query)
  );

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
    rec.verificationStatus = 'verified';
    rec.supervisorFeedback += ' [Approved by Faculty Coordinator under field exemption]';
    window.CivicTrackDB.saveAttendance(appState.attendance);
    renderAll();
    showToast(`Approved session for ${rec.studentName} with coordinator exemption`, 'success');
  }
}

function handleRejectRecord(recordId) {
  const rec = appState.attendance.find(a => a.id === recordId);
  if (rec) {
    rec.verificationStatus = 'rejected';
    rec.supervisorFeedback += ' [Rejected by Coordinator: unverified perimeter breach]';
    window.CivicTrackDB.saveAttendance(appState.attendance);
    renderAll();
    showToast(`Record ${recordId} rejected`, 'warning');
  }
}

function handleBatchApprovePending() {
  let count = 0;
  appState.attendance.forEach(a => {
    if (a.verificationStatus === 'pending') {
      a.verificationStatus = 'verified';
      count++;
    }
  });

  window.CivicTrackDB.saveAttendance(appState.attendance);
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
    const statusBadge = r.verificationStatus === 'verified'
      ? '<span class="badge badge-verified">Verified</span>'
      : r.verificationStatus === 'flagged'
      ? '<span class="badge badge-flagged">Flagged</span>'
      : '<span class="badge badge-pending">Pending Review</span>';

    const isInside = r.geoStatus === 'inside_geofence';

    return `
      <tr class="hover:bg-slate-50 transition-colors">
        <td class="py-3 px-4 font-mono font-medium">${r.date}</td>
        <td class="py-3 px-4">
          <div class="font-bold text-slate-900">${r.studentName}</div>
          <div class="text-[10px] text-slate-400 font-mono">${r.rollNo} &bull; ${r.department}</div>
        </td>
        <td class="py-3 px-4">
          <div class="font-medium text-slate-800">${r.taskCategory}</div>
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
        <td class="py-3 px-4">${statusBadge}</td>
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

  stopwatchInterval = setInterval(() => {
    if (!appState.isCurrentlyCheckedIn) return;

    const diffMs = Date.now() - appState.activeSessionStartTime;
    const hours = Math.floor(diffMs / (1000 * 60 * 60));
    const minutes = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
    const seconds = Math.floor((diffMs % (1000 * 60)) / 1000);

    const pad = (n) => String(n).padStart(2, '0');
    const display = `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;

    const el = document.getElementById('session-stopwatch');
    if (el) el.innerText = display;
  }, 1000);
}

// -------------------------------------------------------------
// MODALS, EXPORTS & TRANSCRIPT GENERATION
// -------------------------------------------------------------

function openModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.add('active');
}

function closeModal(modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove('active');
}

function openCheckInModal() {
  openModal('modal-check-in');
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

  const newRecord = {
    id: `att-${Date.now().toString().slice(-4)}`,
    studentId: student.id,
    studentName: student.name,
    rollNo: student.rollNo,
    department: student.department.split(' ')[0],
    projectId: project.id,
    projectName: project.title,
    date: new Date().toISOString().split('T')[0],
    checkInTime: '09:15 AM',
    checkOutTime: '01:45 PM',
    hoursEarned: hours,
    verificationStatus: isInside ? 'verified' : 'flagged',
    geoStatus: isInside ? 'inside_geofence' : 'out_of_bounds',
    distanceMeters: distance,
    checkInMethod: 'Manual Field Simulator',
    supervisorName: project.supervisor.name,
    taskCategory: task,
    activityNotes: notes || 'Field attendance verified by coordinator.',
    proofPhoto: appState.capturedPhotoProof || 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=400&auto=format&fit=crop&q=80',
    supervisorFeedback: isInside ? 'Direct entry verified on site.' : 'Flagged out-of-perimeter check-in.',
    timestamp: new Date().toISOString()
  };

  appState.attendance.unshift(newRecord);
  student.completedHours += hours;

  window.CivicTrackDB.saveAttendance(appState.attendance);
  window.CivicTrackDB.saveStudents(appState.students);

  closeModal('modal-check-in');
  renderAll();
  showToast(`Recorded attendance for ${student.name} (${hours} hrs)`, 'success');
}

function openTranscriptModal() {
  openTranscriptForStudent(appState.currentStudentId);
}

function openTranscriptForStudent(studentId) {
  const student = appState.students.find(s => s.id === studentId) || appState.students[0];
  const nameEl = document.getElementById('transcript-student-name');
  const rollEl = document.getElementById('transcript-student-roll');
  const hoursEl = document.getElementById('transcript-hours-earned');

  if (nameEl) nameEl.innerText = student.name;
  if (rollEl) rollEl.innerText = student.rollNo;
  if (hoursEl) hoursEl.innerText = `${student.completedHours.toFixed(1)} Hours`;

  openModal('modal-transcript');
}

function exportCSV() {
  const headers = [
    'Attendance ID',
    'Date',
    'Student Name',
    'Roll Number',
    'Department',
    'Project ID',
    'Project Name',
    'Check-In Time',
    'Check-Out Time',
    'Hours Earned',
    'Verification Status',
    'Geofence Distance (Meters)',
    'Geofence Status',
    'Supervisor Name',
    'Task Category',
    'Activity Notes',
    'Supervisor Feedback'
  ];

  const rows = appState.attendance.map(a => [
    `"${a.id}"`,
    `"${a.date}"`,
    `"${a.studentName}"`,
    `"${a.rollNo}"`,
    `"${a.department}"`,
    `"${a.projectId}"`,
    `"${a.projectName}"`,
    `"${a.checkInTime}"`,
    `"${a.checkOutTime || ''}"`,
    a.hoursEarned,
    `"${a.verificationStatus}"`,
    a.distanceMeters,
    `"${a.geoStatus}"`,
    `"${a.supervisorName}"`,
    `"${a.taskCategory}"`,
    `"${(a.activityNotes || '').replace(/"/g, '""')}"`,
    `"${(a.supervisorFeedback || '').replace(/"/g, '""')}"`
  ]);

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `CivicTrack_Master_Attendance_Report_${new Date().toISOString().split('T')[0]}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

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
  toast.innerHTML = `
    <span>${message}</span>
  `;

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
window.handleFormCheckIn = handleFormCheckIn;
window.openTranscriptModal = openTranscriptModal;
window.openTranscriptForStudent = openTranscriptForStudent;
window.exportCSV = exportCSV;
window.showToast = showToast;
