# ARIVU (ಅರಿವು) — Digital Confidence for Every Generation

An accessible, multilingual, full-stack digital literacy platform built specifically for senior citizens to practise smartphones, calls, messages, Google Chrome, safe UPI payments, and online scam recognition step by step.

---

## System Architecture

```
arivu-digital-literacy/
├── index.html                  # Accessible single-page UI with Learner & Admin views
├── server.js                   # Express server, security headers, API routing & static serving
├── package.json                # Dependencies & npm scripts
├── .env.example                # Sample environment variables (copy to .env)
├── assets/
│   └── screenshots/            # 11 reference smartphone screenshots used across lessons
├── backend/
│   ├── config.js               # Environment config loader (.env support, ports, admin seed)
│   ├── db.js                   # SQLite schema & initialization using Node.js built-in node:sqlite
│   ├── middleware/
│   │   └── auth.js             # Cookie + Bearer JWT authentication & strict role-based guards
│   ├── routes/
│   │   ├── auth.js             # Learner registration, Learner login, Admin login, logout, session
│   │   ├── progress.js         # Step progress, practice-gated lesson completion, quiz & reset
│   │   ├── admin.js            # Admin-only KPI analytics, per-lesson stats & user progress table
│   │   └── feedback.js         # Persistent learner feedback storage
│   └── utils/
│       ├── security.js         # crypto.scryptSync password hashing & HS256 JWT tokens
│       └── progressHelper.js   # Shared progress aggregation across 6 lessons
├── css/
│   └── styles.css              # Green-and-cream accessible theme, high-contrast & mobile responsive
├── js/
│   ├── api.js                  # Backend REST client
│   ├── app.js                  # Auth flows, dashboard, 5-step lesson engine, quiz & scam spotter
│   ├── admin.js                # Admin dashboard KPIs, bar chart, search/filter & learner table
│   ├── phone-sim.js            # Interactive smartphone simulations built over real screenshots
│   ├── speech.js               # Web Speech API read-aloud & repeat controls
│   ├── storage.js              # Local accessibility & language preference persistence
│   ├── data/
│   │   ├── lessons.js          # 6 lesson definitions (incl. Chrome & PhonePe SVG dashboard icons)
│   │   ├── quiz.js             # Quiz rotation helper
│   │   └── scam.js             # Spot the Scam data loader
│   └── i18n/
│       ├── index.js            # Translation & dynamic string formatter
│       ├── en.js               # Complete English translations
│       ├── kn.js               # Complete Kannada (ಕನ್ನಡ) translations
│       ├── hi.js               # Complete Hindi (हिन्दी) translations
│       ├── te.js               # Telugu translations
│       └── sa.js               # Sanskrit translations
└── tests/
    └── api.test.js             # End-to-end API, RBAC, DB persistence & asset verification tests
```

---

## Database Schema (SQLite via `node:sqlite`)

The SQLite database is automatically created and initialized on startup at `DB_PATH` (default `./data/arivu.db`):

1. **`users`** — `id`, `name`, `email` (unique), `password_hash` (`scrypt` + random 16-byte salt), `role` (`'user'` or `'admin'`), `preferred_language`, `created_at`, `last_login_at`, `last_activity_at`.
2. **`lesson_progress`** — `id`, `user_id`, `lesson_id` (`1..6`), `status` (`'not_started' | 'in_progress' | 'completed'`), `current_step`, `completed_steps_json`, `practice_completed`, `progress_percent`, `completed_at`, `last_activity_at`.
3. **`quiz_attempts`** — `id`, `user_id`, `score`, `total`, `created_at`.
4. **`feedback_entries`** — `id`, `user_id`, `user_name`, `lesson_key`, `rating`, `comments`, `created_at`.

---

## Setup & Running Locally

### 1. Prerequisites
- **Node.js v22.13+ or v24+** (includes built-in `node:sqlite`)

### 2. Configure Environment
Copy `.env.example` to `.env` and customize secrets (especially `JWT_SECRET` and `ADMIN_PASSWORD`):

```powershell
Copy-Item .env.example .env
```

### 3. Install Dependencies
```powershell
npm install
```

### 4. Start the Application
```powershell
npm start
```
Then open `http://localhost:8080` in your browser.

---

## User & Administrator Access

- **Learners**: Click the **New Learner** tab to register an account (`name`, `email`, `password`). Public registration strictly creates regular `user` accounts only. Learning progress is automatically saved in SQLite and preserved across logouts.
- **Administrator**: Click the **Admin Login** tab and sign in using the seeded administrator credentials configured in `.env` (`ADMIN_EMAIL` / `ADMIN_PASSWORD`; defaults in `.env.example`: `admin@arivu.org` / `ChangeMeAdmin123!`, or fallback dev default `admin@arivu.org` / `ArivuAdmin@2026` if no `.env` is present). Regular user accounts are blocked from accessing `/api/admin/*` and the Admin Dashboard.

---

## Running Automated Tests

```powershell
npm test
```
