# TripSplit

TripSplit is a collaborative group trip planner with multi-stop route planning, free interactive maps, OAuth user profiles, date-aware expense splitting, and deterministic end-of-trip settlement. Built for the **GDG IIT Patna × Hack2Skill** problem statement and ready to deploy on **Vercel**.

---

## Core & Extra Features

### Core Requirements Implemented
- **Multi-user Trips & Invites**: Create new trips (name, origin, destination, dates, base currency) or join ongoing trips via a shareable invite link (`/?join=CODE`) or join code.
- **Role-Based Group Management**: `Trip Admin` and `Member` roles. Admins can manage roles, add members with custom join times, mark members as left/inactive (`leftAt`), override late-joiner exclusions on specific expenses, and close/reopen the trip.
- **Multi-Stop Route Planning**: Support for origin, destination, and any number of intermediate stops. Insert stops at any position, edit stop arrival/duration/notes, delete intermediate stops, reorder stops, and choose per-leg travel modes (`train`, `cab`, `bus`, `flight`, `bike`, `walk`).
- **Date-Aware Expense Tracking**: Track expenses across 6 categories (`Stay`, `Food`, `Transport`, `Activities`, `Shopping`, `Other`), mark fixed/advance costs (`hotel`, `tickets`, `cab`), and split either **Equally** (largest-remainder integer rounding) or by **Exact Amounts per person** with live sum validation.
- **Late Joiner & Early Leaver Rules**: Automatically excludes members from expenses dated before their `joinedAt` or after their `leftAt`, with explicit **Admin Override** support.
- **Live Balances & End-of-Trip Analysis**:
  - Total trip cost, per-person average spend, and fixed advance cost totals
  - Category-wise breakdown donut chart
  - Dynamic day-wise spending trend bar chart
  - Paid vs. Consumed comparison per member
  - Minimized settlement plan eliminating circular debts

### Extra Features (Beyond Minimum)
- **Supabase OAuth Authentication & User Profiles**: Sign in cleanly with **Google**, **GitHub**, or **Email Magic Link** (plus an instant Evaluator Demo Profile mode so the live site has zero login friction). Customize display name, avatar badge color, preferred currency, and travel interests.
- **Real-Time & Concurrent Edit Safety**: Optimistic version-checked saves (`409 Conflict` detection) with deterministic 3-way concurrent merging (`mergeConcurrentTrip`) plus Supabase Realtime subscriptions so simultaneous edits never lose data.
- **Free Interactive Map & Geocoding**: MapLibre GL with **OpenFreeMap** vector tiles (no map API key required) + **OpenStreetMap Nominatim** geocoding proxy (`/api/geocode`) with a built-in fallback dictionary.
- **Gemini AI Stop Guide (Free Tier)**: Structured destination ideas (places to visit, local food, group travel tip) powered by Google Gemini with graceful fallback when rate-limited or unconfigured. **AI never calculates money.**
- **Carefully Designed Light & Dark Modes**: Persistent system-aware theme toggle styling every surface, chart, modal, and map layer cleanly.
- **One-Click Exports**: Copy formatted settlement summaries to clipboard or download the full trip expense ledger as CSV.
- **Pre-Filled Demo Trip**: Ready-to-evaluate `"Rajasthan Road Trip"` (`RAJ-724`: New Delhi → Jaipur → Ajmer → Pushkar → Udaipur) with a late joiner (`Neha`), fixed hotel/train costs, and live settlement.

---

## Tech Stack

- **Framework**: Next.js 16 (App Router, API Route Handlers), React 19, TypeScript 5
- **Styling**: Tailwind CSS v4 + custom CSS design tokens for Light & Dark themes
- **Auth & Database**: Supabase (`@supabase/supabase-js`, `@supabase/ssr`) — OAuth, Postgres (`profiles` & `trips` tables), and Realtime
- **Maps & Geocoding (Free Tier)**: MapLibre GL + OpenFreeMap tiles + OpenStreetMap Nominatim
- **LLM Suggestions (Free Tier)**: Google Gemini API (`gemini-2.0-flash-lite`) via server-side `/api/suggest`
- **Icons**: Lucide React

---

## How the Financial & Collaboration Logic Works

### 1. Late Joiner & Early Leaver Rule (`lib/finance.ts`)
Each trip member stores `joinedAt` and optional `leftAt` ISO timestamps. When creating an expense at timestamp $T$:
```text
eligible = (T >= joinedAt) AND (leftAt is unset OR T <= leftAt)
```
Ineligible members are excluded by default. A **Trip Admin** can explicitly toggle an **Admin Override** for any member on a given expense without altering historical membership timestamps.

### 2. Exact Integer Rounding
All monetary amounts are stored as **integer minor units** (e.g., paise/cents), never floating-point numbers. For an equal split of total $A$ across $N$ participants:
- Base share $= \lfloor A / N \rfloor$
- Remainder $R = A - (\text{base} \times N)$ is distributed 1 minor unit at a time to the first $R$ participants.
- Therefore, $\sum \text{shares} \equiv A$ always holds with zero rounding drift.
- For `exact` splits, `validateExactSplit` ensures $\sum \text{exactAmounts} \equiv A$ before saving.

### 3. Debt Simplification (Circular Debt Elimination)
Net balance for each member is computed deterministically as:
```text
net[member] = total_paid[member] - total_consumed[member]
```
If a member pays for an expense they also participate in, their own share cancels out automatically. Creditors ($\text{net} > 0$) and debtors ($\text{net} < 0$) are sorted largest-first and greedily matched until all balances reach zero. Circular chains like `A → B → C → A` cancel out completely, producing minimal settlement transfers.

### 4. Concurrent Editing Safety (`lib/server/store.ts` & `lib/merge.ts`)
Every trip carries a monotonic `version` integer. `PUT /api/trips/[id]` rejects stale writes with `409 Conflict` and returns the latest server state. The client automatically runs `mergeConcurrentTrip(base, local, remote)` to preserve newly added expenses, members, and stops from both users before retrying.

---

## Local Setup

### Prerequisites
- Node.js 22+
- npm (or pnpm)

### Steps
```bash
git clone <your-repo-url>
cd TripSplit
npm install
cp .env.example .env.local
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

> **Instant Local Mode**: Even before you paste API keys into `.env.local`, TripSplit starts in working Demo Mode with the pre-filled Rajasthan Road Trip, interactive map, local persistence, and deterministic fallback suggestions.

### Running Tests & Checks
```bash
npm test          # Runs deterministic finance, late-joiner, rounding, and concurrency tests
npm run typecheck # Runs TypeScript compiler checks
npm run build     # Verifies production Next.js build
```

---

## Replacing API Keys & Configuring Free Tiers

Copy `.env.example` to `.env.local` (for local dev) and add the same variables in **Vercel → Project Settings → Environment Variables**.

| Variable | Visibility | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public | Your Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public | Your Supabase `anon` public key |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** | Used by Next.js API routes for validated trip writes |
| `GEMINI_API_KEY` | **Server-only** | Google AI Studio free-tier key for `/api/suggest` |
| `NEXT_PUBLIC_MAP_STYLE_LIGHT` | Public (Optional) | Custom MapLibre style URL (defaults to free OpenFreeMap) |
| `NEXT_PUBLIC_MAP_STYLE_DARK` | Public (Optional) | Custom MapLibre dark style URL |
| `NEXT_PUBLIC_SITE_URL` | Public (Optional) | Canonical production URL for OAuth redirects |

### 1. Supabase Setup (Free Tier)
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** in your Supabase Dashboard and run the contents of [`supabase/schema.sql`](supabase/schema.sql). This creates the `profiles` and `trips` tables, indexes, RLS policies, and Realtime publication.
3. Copy **Project URL**, **anon public key**, and **service_role key** from **Project Settings → API** into `.env.local` / Vercel.
4. To enable **OAuth Login (Google & GitHub)**:
   - Go to **Authentication → Providers** in Supabase and enable **Google** and/or **GitHub** with your OAuth Client ID & Secret.
   - Under **Authentication → URL Configuration**, add your Redirect URLs:
     - `http://localhost:3000/auth/callback`
     - `https://your-app.vercel.app/auth/callback`

### 2. Google Gemini API Setup (Free Tier)
1. Create a free API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Set `GEMINI_API_KEY=your-key` in `.env.local` and Vercel **without** the `NEXT_PUBLIC_` prefix so it stays strictly server-side.
3. If the key is missing or hits rate limits, `/api/suggest` automatically returns helpful local fallback tips.

### 3. Maps & Geocoding Setup (Free Tier, Zero Keys Needed)
- **Map Tiles**: Uses [OpenFreeMap](https://openfreemap.org/) (`https://tiles.openfreemap.org/styles/positron`) via MapLibre GL with zero API key required. You can optionally swap in a MapTiler or Stadia Maps style URL via `NEXT_PUBLIC_MAP_STYLE_LIGHT` / `NEXT_PUBLIC_MAP_STYLE_DARK`.
- **Geocoding**: Uses [OpenStreetMap Nominatim](https://nominatim.openstreetmap.org/) via `/api/geocode` with an offline city dictionary fallback.

---

## Deploying on Vercel

1. Push this repository to GitHub (`.env.local` is gitignored — never commit real keys).
2. Go to [vercel.com/new](https://vercel.com/new) and import your GitHub repository.
3. Vercel automatically detects **Next.js**.
4. Add your environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, and optionally `NEXT_PUBLIC_SITE_URL`) under **Environment Variables**.
5. Click **Deploy**.
6. After your first deploy, add `https://<your-vercel-domain>/auth/callback` to Supabase **Authentication → URL Configuration → Redirect URLs**.

---

## Project Structure

```text
app/
  api/
    geocode/route.ts      # Free-tier Nominatim geocoding proxy + fallback
    health/route.ts       # Environment & service readiness check
    profile/route.ts      # Authenticated user profile GET/PUT
    suggest/route.ts      # Server-only Gemini AI stop guide + fallback
    trips/route.ts        # List & create trips
    trips/[id]/route.ts   # Load & version-checked save trip
    trips/join/route.ts   # Join trip by code with timestamp tracking
  auth/callback/route.ts  # Supabase OAuth PKCE code exchange
  globals.css             # Responsive Light & Dark theme design system
  layout.tsx              # Theme boot script & metadata
  page.tsx                # Entry route
components/
  AuthModal.tsx           # Google, GitHub, Email Magic Link & Demo sign-in
  Dashboard.tsx           # Main workspace (Overview, Route, Expenses, Insights)
  ProfileModal.tsx        # User profile editor & trip list
  TripMap.tsx             # MapLibre GL interactive route map
  TripModals.tsx          # Create trip, Join trip, Stop editor, Expense editor, Members
lib/
  api.ts                  # Typed client API wrapper + ConflictError
  demo.ts                 # Pre-filled Rajasthan Road Trip demo data
  finance.ts              # Deterministic splitting, eligibility, rounding & settlements
  merge.ts                # Concurrent edit 3-way merge helper
  server/
    geocode.ts            # Nominatim + fallback city coordinates
    store.ts              # Supabase Postgres + KV + memory store with validation
  supabase/
    client.ts             # Browser SSR client
    config.ts             # Safe env detection
    server.ts             # Server SSR & service-role clients
  types.ts                # Domain types
supabase/
  schema.sql              # Postgres schema, RLS policies & Realtime setup
tests/
  finance.test.ts         # Deterministic unit tests for all edge cases
```
