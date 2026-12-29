# DKB Online-Banking

Modern online banking interface modeled after the **DKB (Deutsche Kreditbank AG)** digital banking experience (`#148DEA` brand blue, dark-mode support, card-based UI), powered by **Firebase Authentication**, **Cloud Firestore**, and **Google Cloud Run**.

## Features
- **Authentication & Persistence (Firebase):**
  - Google Sign-In via **Firebase Authentication** (`src/lib/firebase.ts`)
  - Automatic starter account seeding per signed-in user in **Cloud Firestore** (`dkb-banking-db`)
  - Owner-scoped Firestore Security Rules (`firestore.rules`) aligned with `firebase-blueprint.json`
- **Frontend (React 19 + Vite + Tailwind CSS v4):**
  - **Finanzstatus** dashboard with total net worth, account cards (inline rename & copy IBAN), quick internal transfer, and cashflow chart
  - **Umsätze** with live search, account/category/direction filters, detail drawer, and CSV export
  - **Überweisen** with SEPA transfer, Echtzeit-Überweisung, internal Umbuchung, IBAN mod-97 validation, simulated 2FA push modal for transfers ≥ 1.000 €, saved recipients, and full **Daueraufträge** CRUD
  - **Kartenverwaltung** with interactive Visa Debit & Credit renders, freeze/unfreeze, online/foreign/contactless toggles, spending limit sliders, and simulated PIN change
  - **Depot** with SVG performance chart, ETF/stock holdings, and simulated buy/sell orders settled atomically against the Girokonto
  - **Postfach** with inbox/archive, read/unread state, unread badge, and downloadable statements
  - **Analysen** with monthly cashflow comparison and category spending breakdown
  - **Einstellungen** for profile updates, dark mode, and privacy mode
- **Hosting (`server/index.ts`):**
  - Lightweight Node HTTP server serving the production Vite bundle (`dist/`) with SPA fallback and `/api/health` for Google Cloud Run

## Scripts
```bash
npm install
npm run dev        # Starts Vite dev server on http://localhost:8080
npm run typecheck  # Type-checks frontend and server
npm run build      # Builds production bundle into dist/
npm run start      # Serves dist/ and /api/health with Node
```
