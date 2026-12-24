/**
 * CivicTrack - Community Project Attendance System
 * Mock Seed Database & LocalStorage Persistence Handler
 */

const STORAGE_KEYS = {
  PROJECTS: 'civictrack_projects_v1',
  STUDENTS: 'civictrack_students_v1',
  ATTENDANCE: 'civictrack_attendance_v1',
  SUPERVISOR_SESSIONS: 'civictrack_sessions_v1'
};

const SEED_PROJECTS = [
  {
    id: 'proj-1',
    title: 'Rural Digital Literacy Drive',
    category: 'Education & Digital Inclusion',
    partner: 'Gram Panchayat & Chandapura Govt High School',
    locationName: 'Chandapura Govt High School Campus',
    coordinates: { lat: 12.9249, lng: 77.6749 },
    geofenceRadiusMeters: 150,
    requiredHours: 60,
    activeStudents: 24,
    completedHoursTotal: 840,
    supervisor: {
      name: 'Ramesh Kulkarni',
      role: 'Village Development Officer',
      phone: '+91 98451 22345',
      email: 'ramesh.k@grampanchayat.gov.in'
    },
    facultyInCharge: 'Dr. Ananya Sharma (Dept. of CSE)',
    status: 'Active',
    description: 'Empowering 6th-10th grade rural students and women self-help groups with foundational computer skills, cyber hygiene, and UPI banking literacy.'
  },
  {
    id: 'proj-2',
    title: 'Green Canopy Urban Reforestation',
    category: 'Environment & Ecological Restoration',
    partner: 'EcoAction Foundation & State Forest Dept',
    locationName: 'Bellandur Lake Eco-Buffer Zone, Gate 3',
    coordinates: { lat: 12.9372, lng: 77.6738 },
    geofenceRadiusMeters: 250,
    requiredHours: 40,
    activeStudents: 32,
    completedHoursTotal: 1120,
    supervisor: {
      name: 'Priya Sundaram',
      role: 'Field Operations Lead, EcoAction',
      phone: '+91 97412 88910',
      email: 'priya.s@ecoaction.org'
    },
    facultyInCharge: 'Prof. Vikram Hegde (Dept. of Civil Engg)',
    status: 'Active',
    description: 'Sapling plantation, drip irrigation pipe laying, soil pH testing, and geo-tagging indigenous tree species to restore lake watershed biodiversity.'
  },
  {
    id: 'proj-3',
    title: 'Preventive Health & Child Nutrition',
    category: 'Public Health & Rural Sanitation',
    partner: 'Red Cross Youth Wing & Anekal Primary Health Center',
    locationName: 'Anekal Rural Health Center, Block C',
    coordinates: { lat: 12.7107, lng: 77.6974 },
    geofenceRadiusMeters: 100,
    requiredHours: 50,
    activeStudents: 18,
    completedHoursTotal: 620,
    supervisor: {
      name: 'Dr. Farooq Khan',
      role: 'Chief Medical Officer, Rural Health',
      phone: '+91 94483 11209',
      email: 'farooq.khan@redcross.org'
    },
    facultyInCharge: 'Dr. Meenakshi Sundar (Dept. of Biotech)',
    status: 'Active',
    description: 'Assisting public doctors in child immunization drives, community hemoglobin screening camps, maternal nutrition surveys, and first-aid education.'
  },
  {
    id: 'proj-4',
    title: 'Elderly Care & Community Food Security',
    category: 'Social Welfare & Geriatric Support',
    partner: 'Karuna Senior Care & Hope Community Kitchen',
    locationName: 'Karuna Senior Living Campus, Sector 5',
    coordinates: { lat: 12.9304, lng: 77.5835 },
    geofenceRadiusMeters: 90,
    requiredHours: 45,
    activeStudents: 15,
    completedHoursTotal: 490,
    supervisor: {
      name: 'Sister Mary Thomas',
      role: 'Community Outreach Director',
      phone: '+91 99002 44321',
      email: 'sister.mary@karunacare.org'
    },
    facultyInCharge: 'Prof. Arvind Rao (Dept. of Humanities)',
    status: 'Active',
    description: 'Daily nutritional meal assembly, companionship therapy, recreational physical therapy support, and health monitoring for elderly residents.'
  }
];

const SEED_STUDENTS = [
  {
    id: 'std-1',
    name: 'Aryan Verma',
    rollNo: '22CS084',
    department: 'Computer Science & Engineering',
    semester: '6th Semester',
    email: 'aryan.v@college.edu',
    phone: '+91 98112 34567',
    avatar: 'https://images.unsplash.com/photo-1539571696357-5a69c17a67c6?w=150&auto=format&fit=crop&q=80',
    projectId: 'proj-1',
    projectName: 'Rural Digital Literacy Drive',
    requiredHours: 60,
    completedHours: 48.5,
    attendanceRate: 92
  },
  {
    id: 'std-2',
    name: 'Sneha Patel',
    rollNo: '22EC042',
    department: 'Electronics & Communication',
    semester: '6th Semester',
    email: 'sneha.p@college.edu',
    phone: '+91 98223 45678',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&auto=format&fit=crop&q=80',
    projectId: 'proj-2',
    projectName: 'Green Canopy Urban Reforestation',
    requiredHours: 40,
    completedHours: 36.0,
    attendanceRate: 95
  },
  {
    id: 'std-3',
    name: 'Rohan Nair',
    rollNo: '22ME019',
    department: 'Mechanical Engineering',
    semester: '6th Semester',
    email: 'rohan.n@college.edu',
    phone: '+91 98334 56789',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
    projectId: 'proj-2',
    projectName: 'Green Canopy Urban Reforestation',
    requiredHours: 40,
    completedHours: 28.0,
    attendanceRate: 78
  },
  {
    id: 'std-4',
    name: 'Tanvi Deshmukh',
    rollNo: '22BT008',
    department: 'Biotechnology & Biochemical Engg',
    semester: '6th Semester',
    email: 'tanvi.d@college.edu',
    phone: '+91 98445 67890',
    avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
    projectId: 'proj-3',
    projectName: 'Preventive Health & Child Nutrition',
    requiredHours: 50,
    completedHours: 50.0,
    attendanceRate: 100
  },
  {
    id: 'std-5',
    name: 'Karthik Iyer',
    rollNo: '22CV031',
    department: 'Civil & Environmental Engg',
    semester: '6th Semester',
    email: 'karthik.i@college.edu',
    phone: '+91 98556 78901',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150&auto=format&fit=crop&q=80',
    projectId: 'proj-4',
    projectName: 'Elderly Care & Community Food Security',
    requiredHours: 45,
    completedHours: 32.5,
    attendanceRate: 85
  },
  {
    id: 'std-6',
    name: 'Aisha Siddiqui',
    rollNo: '22IS055',
    department: 'Information Science & Engg',
    semester: '6th Semester',
    email: 'aisha.s@college.edu',
    phone: '+91 98667 89012',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=150&auto=format&fit=crop&q=80',
    projectId: 'proj-1',
    projectName: 'Rural Digital Literacy Drive',
    requiredHours: 60,
    completedHours: 54.0,
    attendanceRate: 98
  }
];

// Volunteers who are on site when the demo starts. elapsedMs is turned into a
// start time on every page load, so the demo always opens on a running shift.
const SEED_SESSIONS = [
  { studentId: 'std-1', projectId: 'proj-1', task: 'Computer Lab Teaching', elapsedMs: (3 * 3600 + 45 * 60 + 12) * 1000, distanceMeters: 38, proofPhoto: null },
  { studentId: 'std-6', projectId: 'proj-1', task: 'Cyber Hygiene Survey', elapsedMs: (2 * 3600 + 20 * 60) * 1000, distanceMeters: 45, proofPhoto: null },
  { studentId: 'std-2', projectId: 'proj-1', task: 'Network Equipment Setup', elapsedMs: (3600 + 10 * 60) * 1000, distanceMeters: 52, proofPhoto: null }
];

const SEED_ATTENDANCE = [
  {
    id: 'att-101',
    studentId: 'std-1',
    studentName: 'Aryan Verma',
    rollNo: '22CS084',
    department: 'CSE',
    projectId: 'proj-1',
    projectName: 'Rural Digital Literacy Drive',
    date: '2026-11-13',
    checkInTime: '09:05 AM',
    checkOutTime: '02:05 PM',
    hoursEarned: 5.0,
    verificationStatus: 'verified', // 'verified', 'pending', 'flagged', 'rejected'
    geoStatus: 'inside_geofence',   // 'inside_geofence', 'buffer_zone', 'out_of_bounds'
    distanceMeters: 38,
    checkInMethod: 'Dynamic QR + GPS Radar',
    supervisorName: 'Ramesh Kulkarni',
    taskCategory: 'Computer Lab Teaching',
    activityNotes: 'Taught 28 seventh-graders how to operate LibreOffice Writer and save files to local USB drives.',
    proofPhoto: 'https://images.unsplash.com/photo-1509062522246-3755977927d7?w=400&auto=format&fit=crop&q=80',
    supervisorFeedback: 'Aryan demonstrated exceptional patience with the students. Prompt check-in within designated lab perimeter.',
    timestamp: '2026-11-13T09:05:00Z'
  },
  {
    id: 'att-102',
    studentId: 'std-2',
    studentName: 'Sneha Patel',
    rollNo: '22EC042',
    department: 'ECE',
    projectId: 'proj-2',
    projectName: 'Green Canopy Urban Reforestation',
    date: '2026-11-13',
    checkInTime: '08:30 AM',
    checkOutTime: '12:30 PM',
    hoursEarned: 4.0,
    verificationStatus: 'verified',
    geoStatus: 'inside_geofence',
    distanceMeters: 64,
    checkInMethod: 'Dynamic QR + GPS Radar',
    supervisorName: 'Priya Sundaram',
    taskCategory: 'Tree Plantation & Geo-Tagging',
    activityNotes: 'Planted 35 native saplings (Neem & Pongamia) along the northern embankment and tagged survival QR codes.',
    proofPhoto: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=400&auto=format&fit=crop&q=80',
    supervisorFeedback: 'Highly proactive. Handled the sapling logistics meticulously.',
    timestamp: '2026-11-13T08:30:00Z'
  },
  {
    id: 'att-103',
    studentId: 'std-3',
    studentName: 'Rohan Nair',
    rollNo: '22ME019',
    department: 'ME',
    projectId: 'proj-2',
    projectName: 'Green Canopy Urban Reforestation',
    date: '2026-11-13',
    checkInTime: '09:45 AM',
    checkOutTime: '01:15 PM',
    hoursEarned: 3.5,
    verificationStatus: 'flagged',
    geoStatus: 'out_of_bounds',
    distanceMeters: 380, // Far outside geofence boundary!
    checkInMethod: 'Manual Override Request',
    supervisorName: 'Priya Sundaram',
    taskCategory: 'Water Irrigation Maintenance',
    activityNotes: 'Worked on pipeline leak repair at the main junction 380m outside the standard boundary.',
    proofPhoto: 'https://images.unsplash.com/photo-1464226184884-fa280b87c399?w=400&auto=format&fit=crop&q=80',
    supervisorFeedback: 'Recorded 380m outside boundary. Supervisor signed note; awaiting faculty coordinator review.',
    timestamp: '2026-11-13T09:45:00Z'
  },
  {
    id: 'att-104',
    studentId: 'std-4',
    studentName: 'Tanvi Deshmukh',
    rollNo: '22BT008',
    department: 'BT',
    projectId: 'proj-3',
    projectName: 'Preventive Health & Child Nutrition',
    date: '2026-11-12',
    checkInTime: '09:00 AM',
    checkOutTime: '03:00 PM',
    hoursEarned: 6.0,
    verificationStatus: 'verified',
    geoStatus: 'inside_geofence',
    distanceMeters: 22,
    checkInMethod: 'Dynamic QR + GPS Radar',
    supervisorName: 'Dr. Farooq Khan',
    taskCategory: 'Immunization Intake Desk',
    activityNotes: 'Logged vaccination histories for 42 infants and distributed supplementary iron tablets.',
    proofPhoto: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=400&auto=format&fit=crop&q=80',
    supervisorFeedback: 'Outstanding dedication. Reached 100% of community credit hours requirement.',
    timestamp: '2026-11-12T09:00:00Z'
  },
  {
    id: 'att-105',
    studentId: 'std-5',
    studentName: 'Karthik Iyer',
    rollNo: '22CV031',
    department: 'CV',
    projectId: 'proj-4',
    projectName: 'Elderly Care & Community Food Security',
    date: '2026-11-12',
    checkInTime: '10:00 AM',
    checkOutTime: '02:30 PM',
    hoursEarned: 4.5,
    verificationStatus: 'pending',
    geoStatus: 'inside_geofence',
    distanceMeters: 18,
    checkInMethod: 'Dynamic QR + GPS Radar',
    supervisorName: 'Sister Mary Thomas',
    taskCategory: 'Meal Prep & Companionship',
    activityNotes: 'Assisted in preparing 120 nutrition packages and held afternoon memory games for elderly residents.',
    proofPhoto: 'https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?w=400&auto=format&fit=crop&q=80',
    supervisorFeedback: 'Awaiting end-of-week supervisor signature approval.',
    timestamp: '2026-11-12T10:00:00Z'
  },
  {
    id: 'att-106',
    studentId: 'std-6',
    studentName: 'Aisha Siddiqui',
    rollNo: '22IS055',
    department: 'ISE',
    projectId: 'proj-1',
    projectName: 'Rural Digital Literacy Drive',
    date: '2026-11-11',
    checkInTime: '09:10 AM',
    checkOutTime: '01:40 PM',
    hoursEarned: 4.5,
    verificationStatus: 'verified',
    geoStatus: 'inside_geofence',
    distanceMeters: 45,
    checkInMethod: 'Dynamic QR + GPS Radar',
    supervisorName: 'Ramesh Kulkarni',
    taskCategory: 'Cyber Safety Workshop',
    activityNotes: 'Conducted interactive workshop on recognizing phishing SMS and protecting bank passwords.',
    proofPhoto: 'https://images.unsplash.com/photo-1577896851231-70ef18881754?w=400&auto=format&fit=crop&q=80',
    supervisorFeedback: 'Clear presentation, village participants gave very positive feedback.',
    timestamp: '2026-11-11T09:10:00Z'
  }
];

class DatabaseManager {
  /** Stored list, or a fresh copy of the seed if nothing usable is stored. */
  static load(key, seed) {
    try {
      const data = JSON.parse(localStorage.getItem(key));
      if (Array.isArray(data)) return data;
    } catch (err) {
      console.warn(`Could not read ${key}, using demo data:`, err);
    }
    DatabaseManager.save(key, seed);
    return JSON.parse(JSON.stringify(seed));
  }

  /** Returns false if the browser refused to store it (private mode, quota). */
  static save(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      console.warn(`Could not save ${key}:`, err);
      return false;
    }
  }

  static getProjects() {
    return DatabaseManager.load(STORAGE_KEYS.PROJECTS, SEED_PROJECTS);
  }

  static getStudents() {
    return DatabaseManager.load(STORAGE_KEYS.STUDENTS, SEED_STUDENTS);
  }

  static getAttendanceRecords() {
    return DatabaseManager.load(STORAGE_KEYS.ATTENDANCE, SEED_ATTENDANCE);
  }

  static getSessions() {
    return DatabaseManager.load(STORAGE_KEYS.SUPERVISOR_SESSIONS, SEED_SESSIONS);
  }

  static saveAttendance(records) {
    return DatabaseManager.save(STORAGE_KEYS.ATTENDANCE, records);
  }

  static saveStudents(students) {
    return DatabaseManager.save(STORAGE_KEYS.STUDENTS, students);
  }

  static saveProjects(projects) {
    return DatabaseManager.save(STORAGE_KEYS.PROJECTS, projects);
  }

  static saveSessions(sessions) {
    return DatabaseManager.save(STORAGE_KEYS.SUPERVISOR_SESSIONS, sessions);
  }

  static resetDatabase() {
    try {
      Object.values(STORAGE_KEYS).forEach(key => localStorage.removeItem(key));
    } catch (err) {
      console.warn('Could not clear stored data:', err);
    }
    return {
      projects: DatabaseManager.getProjects(),
      students: DatabaseManager.getStudents(),
      attendance: DatabaseManager.getAttendanceRecords(),
      sessions: DatabaseManager.getSessions()
    };
  }
}

// Global exposure for window
window.CivicTrackDB = DatabaseManager;
window.SEED_PROJECTS = SEED_PROJECTS;
window.SEED_STUDENTS = SEED_STUDENTS;
window.SEED_ATTENDANCE = SEED_ATTENDANCE;
