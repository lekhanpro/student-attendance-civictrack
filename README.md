# CivicTrack: Student Attendance & Impact Tracker for Community Projects

An interactive web demo for tracking, verifying and reporting student attendance and field hours during **Community Service Projects**, **National Service Scheme (NSS)**, **Unnat Bharat Abhiyan (UBA)**, and university social internships.

Live demo: <https://student-attendance-civictrack.vercel.app>

The people, projects and figures in the demo are sample data. Everything you do is stored in your own browser (`localStorage`); there is no backend, login or shared database.

## What it does

**Triple-Factor Field Verification (3FV)**

- **Rolling QR token:** the supervisor station shows a QR code whose token changes every 30 seconds (HMAC-SHA-1 with RFC 6238 time steps). Check-in accepts only the current token and the one before it.
- **GPS geofence:** the distance to the project site is computed with the haversine formula, from the browser's location or from a simulation slider. Each project has its own radius (90 m to 250 m). Check-ins outside it are flagged for faculty review.
- **Photo proof and sign-off:** a student can attach a camera snapshot to the running session. Hours count towards the student's total only after a supervisor or coordinator approves them.

**Four perspectives, switchable in the header**

- **Student Volunteer:** check-in, geofence radar, session stopwatch, credit progress and personal logbook.
- **Field Supervisor:** rolling QR code, roster of volunteers on site, sign-off.
- **Faculty Coordinator:** review queue for flagged check-ins, batch approval, credit matrix.
- **Institutional Admin:** dashboard, master logbook, CSV export and a printable service learning transcript.

## Run it

Open `index.html` in a browser, or use the included server (Node.js, no packages to install):

```sh
node server.js
```

Then open <http://localhost:5173>. Set `PORT` to use another port; if the port is taken, the server tries the next one.

Browsers allow camera and location access only on `https://`, `localhost` and, depending on the browser, local files.

## Test it

```sh
node --test
```

The tests use Node's built-in runner. They cover the token, QR, distance and CSV code, the attendance rules and the server.

## Change it

There is no build step for HTML or JavaScript. After you add or remove Tailwind classes in `index.html` or `js/`, regenerate the stylesheet (CI checks that it is current):

```sh
npx tailwindcss@3.4.19 -i css/tailwind.src.css -o css/tailwind.css --minify
```

```text
index.html                 Landing page and demo application
js/core.js                 Tokens, QR code, distance, hours, CSV (no DOM access)
js/data.js                 Sample data (4 projects, 6 students) and localStorage
js/app.js                  Views, camera, location and attendance workflow
css/styles.css             Design system, animations and print styles
css/tailwind.css           Generated utility classes for index.html
css/tailwind-offline.css   Utility classes for synopsis.html
server.js                  Static file server
tests/                     Tests
synopsis.html / .tex       Synopsis report, also as CivicTrack_IEEE_Synopsis_Report.pdf
```

## Limits

- The token key ships with the page and all checks run in the browser. That shows the workflow; it does not stop a determined student. A real deployment needs a server that holds one key per site and verifies tokens, locations and approvals.
- Reading the QR code from the camera uses the browser's [BarcodeDetector](https://developer.mozilla.org/en-US/docs/Web/API/BarcodeDetector) and is available only where the browser has it. Elsewhere, type the token.
- "Regenerate QR" switches the current page to a new random key, so codes from other devices stop matching until you reload.
- Web fonts and the sample photos load from Google Fonts and Unsplash. The app works without them.
