# TripSplit

> **GDG IIT Patna × Hack2Skill — Collaborative Group Trip Planner with Multi-Stop Routes and Smart Expense Settlement**

TripSplit is a multi-user collaborative trip workspace where groups can plan multi-stop routes with different travel modes, track shared expenses with date-aware participation rules, view live balances, and settle end-of-trip costs with a minimized number of transfers.

---

## Table of Contents
1. [Overview](#overview)
2. [Evaluator Demo Guide (Important: Irreversibility Notice)](#evaluator-demo-guide-important-irreversibility-notice)
3. [Core Features Implemented](#core-features-implemented)
4. [Extra Features Implemented (Beyond Minimum)](#extra-features-implemented-beyond-minimum)
5. [Edge Cases Handled](#edge-cases-handled)
6. [How the Financial & Sync Logic Works](#how-the-financial--sync-logic-works)
7. [Tech Stack & Declared Open-Source Libraries](#tech-stack--declared-open-source-libraries)
8. [Local Setup & Environment Variables](#local-setup--environment-variables)
9. [Deploying to Vercel](#deploying-to-vercel)
10. [Screenshots](#screenshots)
11. [Security & Deterministic Money Guarantee](#security--deterministic-money-guarantee)

---

## Overview

Group trips break down when itineraries live in chat threads, bills sit in notes apps, friends join late or leave early, and one person has to untangle circular debts at the end. TripSplit solves this with dedicated Next.js App Router pages:

- **`/`** — Clean landing gate with OAuth login (Google / GitHub), email magic link, guest mode, invite-code joining, and direct access to the pre-filled Evaluator Demo.
- **`/overview`** — Trip KPIs, interactive route map, recent activity, and live running balances.
- **`/route`** — Multi-stop itinerary editor with insert-anywhere stops, drag/reorder controls, per-leg travel modes + live transit-time estimates, and AI destination ideas.
- **`/expenses`** — Shared ledger with category/fixed filters, search, member filter, equal & exact splitting, and late-joiner/early-leaver rules.
- **`/insights`** — End-of-trip analytics (total & per-person spend, category donut chart, day-wise spending trend, Paid vs. Consumed comparison, trip close/reopen, CSV/clipboard export, and minimized debt settlement).

---

## Evaluator Demo Guide (Important: Irreversibility Notice)

To make evaluation effortless without requiring OAuth account creation (per Deliverable 8.1), TripSplit includes a **pre-filled Evaluator Demo Trip** based on the sample scenario (`"Rajasthan Road Trip"`, join code `RAJ-724`, route `New Delhi → Jaipur → Ajmer → Pushkar → Udaipur`, with members `Aman`, `Riya`, `Karan`, and late joiner `Neha`).

### How Evaluators Access It
1. Open the deployed site `/` and click **"Evaluator Demo: Sample Rajasthan Trip"** (or navigate directly to `/overview?demo=1`).
2. Use the **"Viewing as"** selector in the top-right header to switch perspectives between **Aman (Admin)**, **Riya (Member)**, **Karan (Member)**, and **Neha (Late Joiner, joined Dec 10)**.
3. Note: Real users who sign in via OAuth/Email start in a **completely clean, isolated workspace** (no pre-existing Aman Kumar demo data leaks into new user accounts).

### Irreversibility of Demo Edits
> **IMPORTANT:** The Evaluator Demo is backed by real live persistence (Supabase Postgres / server storage), not a read-only mock.
> - Any changes made inside the Evaluator Demo — **adding/editing/deleting route stops, adding/editing/deleting expenses, marking a member as left, toggling roles, or closing the trip** — are **persisted immediately and are irreversible from the UI** (refreshing the page will **not** reset the demo back to its initial state).
> - Deleted stops or deleted expenses in the demo cannot be undone unless recreated manually or reset at the database level (deleting the `id = 'demo-rajasthan'` row from the `trips` table in Supabase, after which the next `GET /api/trips/demo-rajasthan` re-seeds the original sample).
> - Because the demo trip is shared across anyone opening `?demo=1`, concurrent evaluator edits are merged by version control (`mergeConcurrentTrip`) rather than overwritten.

---

## Core Features Implemented

### 1. Trip & Group Management
- **Create Trips**: Set trip name, origin, destination, start/end dates, base currency (`INR`, `USD`, `EUR`, `GBP`, `AUD`, `SGD`, `AED`, `JPY`), and initial travel mode.
- **Invite & Join**: Shareable invite links (`/?join=CODE`) or join codes (`RAJ-724`). Joining records the exact `joinedAt` ISO timestamp.
- **Member Exit / Early Leaver**: Trip Admins can mark a member as left/inactive from a chosen date/time (`leftAt`) or reactivate them, automatically excluding them from expenses dated after exit.
- **Roles**: `Trip Admin` (manages roles, member join/exit, late-joiner expense overrides, trip close/reopen, expense deletion) and `Member`.
- **Multi-User Sync**: Supabase Postgres + Supabase Realtime subscriptions + background sync keep all members viewing the same trip data.

### 2. Multi-Stop Route Planning
- Supports origin, destination, and any number of intermediate stops.
- Add stops at **any position** (start, middle, or end), edit stop details, delete intermediate stops, and reorder stops up/down.
- Per-leg travel mode selector between consecutive stops covering all required modes: **Car/Cab, Bus, Train, Flight, Bike/Two-Wheeler, Walking**.
- Each stop stores planned arrival date/time, duration of stay, region, coordinates, and notes.

### 3. Expense Tracking & Splitting
- Track expenses with title, integer amount, category (`Stay`, `Food`, `Transport`, `Activities`, `Shopping`, `Other`), date & time, payer, and participants.
- **Two Split Types**:
  - **Equal split** with deterministic integer remainder distribution.
  - **Exact amounts per person** with live allocation counter and strict sum validation.
- **Inherent / Fixed Advance Costs**: Toggle `Fixed advance cost` (hotel bookings, cabs, rentals, tickets) and filter fixed costs in the ledger.
- **Date-Aware Eligibility + Admin Override**: Late joiners (`date < joinedAt`) and early leavers (`date > leftAt`) are excluded automatically by default; Trip Admins can explicitly override and include them per expense.

### 4. Live Balances & End-of-Trip Analysis
- Running net balance per member (`gets back` / `owes`) updated live across `/overview` and `/insights`.
- **Trip Close / Reopen**: Admins can close a trip to lock new edits and present the finalized settlement report:
  1. Total trip cost & per-person average spend
  2. Category-wise breakdown (donut chart + percentages)
  3. Dynamic day-wise spending trend bar chart
  4. **Paid vs. Consumed** comparison per member
  5. Minimized settlement plan eliminating circular debt

---

## Extra Features Implemented (Beyond Minimum)

All extra features listed below are functional on the deployed site:
1. **OAuth Authentication & User Profiles**: Supabase Auth with **Google OAuth**, **GitHub OAuth**, **Email Magic Link**, and Guest profile mode, plus an editable User Profile modal (display name, avatar badge color, preferred currency, travel interests, and personal trip list).
2. **Interactive Vector Map & Free Geocoding**: MapLibre GL + OpenFreeMap vector tiles + OpenStreetMap Nominatim geocoding proxy (`/api/geocode`) with a built-in city coordinate fallback so newly added stops plot automatically.
3. **Automatic Leg Distance & Transit-Time Estimation**: Calculates Haversine distance (`km`) per leg and dynamically recalculates estimated transit duration whenever you switch between `flight`, `train`, `cab`, `bus`, `bike`, or `walk`.
4. **Gemini AI Destination Guide (Free Tier)**: Server-side `/api/suggest` endpoint powered by Google Gemini (`gemini-2.0-flash-lite`) suggesting places to visit, local food, and group transit tips for any stop, with graceful deterministic fallback if the key is missing or rate-limited.
5. **Dedicated Light & Dark Modes**: Carefully designed Light and Dark themes covering the sidebar, topbar, cards, charts, modals, and MapLibre map layers with persisted user preference.
6. **Concurrent Edit Conflict Resolution**: Version-checked `PUT /api/trips/[id]` (`409 Conflict` detection) with automatic 3-way merge (`mergeConcurrentTrip`) so simultaneous edits by two members do not overwrite each other.
7. **One-Click Settlement & Ledger Exports**: Copy a formatted settlement summary to clipboard or export all trip expenses as CSV.

---

## Edge Cases Handled

| Scenario | Implemented Behavior | Verified By |
| --- | --- | --- |
| Person joins mid-trip | Excluded from expenses dated `< joinedAt` unless Trip Admin explicitly overrides | `tests/finance.test.ts` |
| Person leaves early | Excluded from expenses dated `> leftAt` | `tests/finance.test.ts` |
| Expense split among subset | Only selected `splitAmong` members have shares deducted | `lib/finance.ts` |
| Payer is part of split | `net += paid - share`, so payer's own share cancels out cleanly | `tests/finance.test.ts` |
| Uneven amounts (e.g. ₹1 / 3) | Integer minor-unit flooring + 1-unit remainder distribution; sum always equals total | `tests/finance.test.ts` |
| Circular debts (`A → B → C → A`) | Net balances cancel circular chains; greedy matching produces minimal payments | `tests/finance.test.ts` |
| Concurrent edits | `version` check returns `409` with `latestTrip`; client runs `mergeConcurrentTrip` and retries | `tests/finance.test.ts` |
| Stop inserted in middle / deleted | Route index updates immediately across UI, map, and shared store | `app/(workspace)/route` |
| Travel mode changed | New mode saves immediately and updates leg transit-time estimate | `tests/finance.test.ts` |

---

## How the Financial & Sync Logic Works

### Late Joiner / Early Leaver Eligibility (`lib/finance.ts`)
```text
eligible(member, expenseDate) =
  expenseDate >= member.joinedAt AND
  (member.leftAt is undefined OR expenseDate <= member.leftAt)
```
Historical expenses store their own `splitAmong` array and optional `adminOverrideIds`, so later membership changes never rewrite past bills.

### Exact Integer Rounding
All money values are stored in integer minor units (e.g., paise/cents), never floating-point decimals. Equal splits compute `base = Math.floor(total / n)` and `remainder = total - base * n`, adding `1` minor unit to the first `remainder` participants. `validateExactSplit` guarantees exact splits sum to `expense.amount`.

### Debt Simplification
`paidAndConsumed()` computes each member's total paid, total consumed, and `net = paid - consumed`. `settlements()` sorts creditors (`net > 0`) and debtors (`net < 0`) descending by magnitude and matches them greedily until all balances reach `0`.

---

## Tech Stack & Declared Open-Source Libraries

- **Framework**: Next.js 16 (App Router), React 19, TypeScript 5.7
- **Styling**: Tailwind CSS v4 (`@tailwindcss/postcss`), custom CSS theme tokens
- **Auth & Database**: `@supabase/supabase-js`, `@supabase/ssr` (Supabase Postgres, OAuth, Realtime)
- **Maps & Geocoding (Free Tier)**: `maplibre-gl`, OpenFreeMap vector styles, OpenStreetMap Nominatim
- **AI Suggestions (Free Tier)**: Google Gemini API (`gemini-2.0-flash-lite`)
- **Icons**: `lucide-react`

---

## Local Setup & Environment Variables

### Prerequisites
- Node.js 22+ and npm

### 1. Install & Configure
```bash
git clone <your-github-repo-url>
cd TripSplit
npm install
cp .env.example .env.local
```

### 2. Environment Variables (`.env.example`)

| Variable | Required | Visibility | Purpose |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | For cloud DB & OAuth | Public | Your Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | For cloud DB & OAuth | Public | Your Supabase public `anon` key |
| `SUPABASE_SERVICE_ROLE_KEY` | Recommended for Vercel | **Server-only** | Used by Next.js API routes for validated writes |
| `GEMINI_API_KEY` | Optional (Free tier) | **Server-only** | Google AI Studio key for `/api/suggest` (falls back locally if omitted) |
| `NEXT_PUBLIC_MAP_STYLE_LIGHT` | Optional | Public | Custom MapLibre style URL (defaults to free OpenFreeMap Positron) |
| `NEXT_PUBLIC_MAP_STYLE_DARK` | Optional | Public | Custom MapLibre dark style URL |
| `NEXT_PUBLIC_SITE_URL` | Optional | Public | Canonical deployed URL for OAuth callbacks |

### 3. Supabase Database & OAuth Setup
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and execute [`supabase/schema.sql`](supabase/schema.sql).
3. Copy your URL, `anon` key, and `service_role` key from **Project Settings → API** into `.env.local`.
4. Under **Authentication → Providers**, enable **Google** and/or **GitHub** OAuth.
5. Under **Authentication → URL Configuration**, add:
   - `http://localhost:3000/auth/callback`
   - `https://<your-vercel-domain>/auth/callback`

### 4. Run Locally & Verify
```bash
npm run dev       # Starts Next.js dev server at http://localhost:3000
npm test          # Runs 8 deterministic finance, rounding, transit & concurrency tests
npm run typecheck # Runs TypeScript type checking
npm run build     # Verifies production build
```

---

## Deploying to Vercel

1. Push your code to a public GitHub repository (ensure `.env.local` and `.tripsplit-data.json` are **not** committed — both are in `.gitignore`).
2. Import the repository at [vercel.com/new](https://vercel.com/new).
3. Add the environment variables from `.env.example` under **Project Settings → Environment Variables**.
4. Deploy (`npm run build` is detected automatically).
5. Copy your live `https://<your-app>.vercel.app` URL into Supabase **Authentication → URL Configuration → Redirect URLs** as `https://<your-app>.vercel.app/auth/callback` (and set `NEXT_PUBLIC_SITE_URL` in Vercel if desired, then redeploy).

---

## Screenshots

### Landing & OAuth Gate
![TripSplit Landing Page](docs/screenshots/Landing.png)

### Trip Overview & Interactive Route Map
![TripSplit Overview](docs/screenshots/Overview.png)

### Multi-Stop Route Editor & Transit Estimates
![TripSplit Multi-Stop Routes](docs/screenshots/Routes.png)

### End-of-Trip Insights & Minimized Settlement
![TripSplit Insights and Settlement](docs/screenshots/Insights.png)

---

## Security & Deterministic Money Guarantee

- **No secrets committed**: `.env*` (except `.env.example`) and local fallback data files are gitignored.
- **Server-only AI & service keys**: `GEMINI_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are only accessed inside Next.js Route Handlers (`app/api/*`) and never exposed to client bundles.
- **No AI math**: Gemini is used strictly for optional travel suggestions; every split, balance, rounding remainder, and settlement transfer is computed deterministically in [`lib/finance.ts`](lib/finance.ts).
