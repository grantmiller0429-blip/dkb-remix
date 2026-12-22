# dkb-remix

Modern demo online banking prototype modeled after the current **DKB (Deutsche Kreditbank AG)** digital banking experience (`#148DEA` brand blue, dark-mode support, card-based UI) paired with a full local TypeScript backend API.

> **Disclaimer:** Not a real bank and not connected to any real account. All balances, cards, securities, IBANs, and transactions are fictional demo data.

## Demo Credentials
- **Anmeldename:** `demo.dkb`
- **Passwort / PIN:** `123456`
- Simulated **DKB-App Freigabe (2FA)** confirmation is shown for login and transfers ≥ 1.000 €.

## Features
- **Frontend (React 19 + Vite + Tailwind CSS v4):**
  - Modern DKB login flow with simulated 2FA push modal, password visibility toggle, and dark mode
  - **Finanzstatus** dashboard with total net worth, account cards (inline rename & copy IBAN), quick internal transfer, and 6-month cashflow chart
  - **Umsätze** with live search, account/category/direction filters, detail drawer, and CSV export
  - **Überweisen** with SEPA transfer, Echtzeit-Überweisung, internal Umbuchung, IBAN mod-97 validation, saved recipients, and full **Daueraufträge** CRUD
  - **Kartenverwaltung** with interactive Visa Debit & Credit renders, freeze/unfreeze, online/foreign/contactless toggles, spending limit slider, and simulated PIN change
  - **Depot** with SVG performance chart, ETF/stock/bond holdings, and simulated buy/sell orders settled against the Girokonto
  - **Postfach** with inbox/archive, read/unread state, unread badge, and downloadable demo statements
  - **Analysen** with monthly cashflow comparison and category spending breakdown
  - **Einstellungen** for profile updates, dark mode, privacy mode, and one-click demo data reset
- **Backend (`server/` + `api/`):**
  - Zero-dependency Node TypeScript HTTP API mounted seamlessly in Vite dev/preview middleware, standalone `npm run start`, and Vercel (`api/index.ts`)
  - Scrypt password hashing, signed session tokens (`HttpOnly` cookie + Bearer fallback), IBAN mod-97 validation, persistent JSON store (`server/data/dkb-demo.json`) with read-only serverless fallback

## Scripts
```bash
npm install
npm run dev        # Starts Vite + live /api/* backend on http://localhost:8080
npm run typecheck  # Type-checks frontend and backend
npm run build      # Builds production bundle into dist/
npm run start      # Serves dist/ and /api/* with Node
```
