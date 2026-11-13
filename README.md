# CivicTrack: Student Attendance & Impact Tracker for Community Projects

A complete, production-grade web application and strategic framework for tracking, verifying, and reporting student attendance and field hours during **Community Service Projects**, **National Service Scheme (NSS)**, **Unnat Bharat Abhiyan (UBA)**, and university-accredited social internships.

---

## 🌟 Key Highlights & Verification Pillars

1. **Triple-Factor Field Verification (3FV):**
   - **Dynamic Rolling TOTP QR Code:** Refreshed every 30 seconds at the supervisor's site station. Prevents circulating static QR photos.
   - **Precision GPS Geofencing:** HTML5 browser geolocation verified against site perimeter (100m–250m). Automatically flags out-of-bounds attempts for faculty review.
   - **Supervisor Attestation:** End-of-day task review and sign-off converting raw presence into verified academic service credits.

2. **Multi-Role Perspectives (Interactive Switcher in Header):**
   - 🎓 **Student Volunteer Mobile App:** One-tap scan, live GPS radar visualizer, session stopwatch, credit progress meter, and personal field ledger.
   - 📱 **Field Supervisor Station (NGO / Village Head):** High-contrast dynamic QR generator with countdown bar, real-time on-site volunteer roster, and one-click approvals.
   - 👨‍🏫 **Faculty Coordinator Audit Center:** Anomaly detection queue for geofence breaches, student credit completion matrix, and 1-click batch approvals.
   - 📊 **Institutional Admin & Compliance:** Master KPI analytics, CSV export, and official NAAC-compliant Service Learning Transcript generator.

---

## 🚀 How to Run the Website Demo

This application is built with zero external runtime dependencies. It runs instantly on any browser or local network.

### Option 1: Direct File Launch (No terminal required)
Double-click `index.html` or open it directly in Google Chrome, Microsoft Edge, Firefox, or Safari:
```text
file:///D:/Student%20Attendance/index.html
```

### Option 2: Run with Native Node.js HTTP Server
Run the built-in server script using Node.js:
```powershell
node server.js
```
Then open your browser at:
```text
http://localhost:3000
```

---

## 📂 Project Architecture

```text
D:\Student Attendance\
│
├── index.html            # Main Single-Page Web Application (Semantic HTML5)
├── server.js             # Native Node.js HTTP static server
├── README.md             # Documentation, user guide & feature reference
│
├── css/
│   └── styles.css        # Tailored design system, animations & print stylesheet
│
└── js/
    ├── data.js           # Seed database (4 community projects, 6 students, 12 sessions)
    └── app.js            # Reactive controller, GPS distance radar, TOTP timer & exports
```

---

## 📋 Comprehensive Strategic Plan Artifact

For detailed architectural specifications, stakeholder user journeys, data schemas, and university accreditation workflows (NAAC Criterion 3.6), refer to the strategic plan document:
- [community_project_attendance_plan.md](file:///C:/Users/lekhan%20hr/.gemini/antigravity/brain/56b4d9e6-bb55-4859-a3e4-6591b067665d/community_project_attendance_plan.md)
