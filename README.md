# STUDYFORGE — Discipline Before Motivation

A production-quality, single-user Progressive Web Application (PWA) designed to maintain a strict **12-hour daily focused study target** for competitive banking examinations (**IBPS PO/Clerk, SBI PO/Clerk, RRB PO/Clerk, RBI & other banking exams**).

Built on the **Firebase Spark Plan** (zero paid APIs, zero Cloud Functions required) with React, TypeScript, Vite, Tailwind CSS v4, Recharts, IndexedDB offline queuing, and Vercel deployment config.

---

## Core Architecture

- **Visual Design:** Warm Premium solid palette (`#191B20` base, `#22252A` sidebar, `#292D33` panels, `#F3F0E9` ivory text, `#D9A65B` amber/gold accent, muted green/red status). Strictly opaque — no glassmorphism, no gradients, no neon, 4–8px corner radii.
- **Timestamp-Based Timer Engine:** Refresh- and restart-safe (`IndexedDB` + Firestore `activeSession/current`). Pauses and Pomodoro breaks are excluded. Sessions crossing midnight split seconds cleanly across local calendar dates (default `Asia/Kolkata`) without double counting. Unverified background gaps require explicit reconciliation.
- **Strict Accountability & Streaks:** Separate study streak and target-completion streak; achieved/missed/inactive calendar history preserved permanently; corrections require a reason and append an immutable audit trail entry.
- **Reward & Study XP System:** Deterministic, idempotent daily tiers (`3h: 15 XP`, `6h: +25 XP`, `9h: +35 XP`, `12h: +120 XP` = `195 XP/day`), one-time milestones, 8 progressive levels (`Beginner` to `Master`), collectible achievements, Golden Daily Reward Chest (deterministic presentation), and a Personal Reward Shop backed by atomic Firestore transactions.
- **Offline-First PWA:** Installable Web App Manifest, Workbox service worker, Firestore multi-tab persistent local cache, IndexedDB pending sync queue with manual/automatic retry, and live status badge.
- **Security:** Single-user UID isolation in `firestore.rules` with schema validation, range checks, `hasOnly` allowlists, and append-only ledger collections (`rewardTransactions`, `rewardRedemptions`, `achievements`).

> **Spark-Plan Trust Boundary:** Because paid Cloud Functions are intentionally omitted, XP eligibility and focused-duration authenticity cannot be independently re-verified server-side. Security relies on strict Firestore UID isolation, schema bounds, deterministic transaction IDs, and honest personal tracking.

---

## Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Firebase (Spark Plan)
1. Create a free Firebase project at https://console.firebase.google.com.
2. Enable **Authentication → Sign-in method → Email/Password**.
3. Create a **Cloud Firestore** database (Standard Edition).
4. Register a **Web App** in Firebase Project Settings and copy its config keys.
5. Copy `.env.example` to `.env.local` and fill in your `VITE_FIREBASE_*` variables.
6. Deploy security rules and indexes:
   ```bash
   npx firebase-tools@latest deploy --only firestore:rules,firestore:indexes
   ```

> Never commit `.env.local` or put Firebase Admin SDK / service account credentials in frontend code.

### 3. Run Locally
```bash
npm run dev
```

### 4. Run Tests & Production Build
```bash
npm test
npm run build
```

### 5. Deploy to Vercel
- Push this repository to GitHub and import it in Vercel.
- Add all `VITE_FIREBASE_*` environment variables in Vercel Project Settings.
- `vercel.json` is pre-configured for SPA routing and service worker cache headers.
- Add your Vercel domain to **Firebase Authentication → Settings → Authorized domains**.
