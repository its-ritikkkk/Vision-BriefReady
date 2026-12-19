# Vision — BriefReady

> **Know what to build. Know what to ask.**  
> Team **NOT SOMEONE IMPORTANT** · IIT (ISM) Dhanbad

Vision turns single client requests or multi-message client conversations into auditable, evidence-backed project briefs—separating **Confirmed** requirements (backed by verbatim quotes), **Unclear** wording, and **Missing** decisions across six scoping dimensions, with shareable client clarification workflows, professional PDF/Markdown documentation exports, and immutable version history.

---

## Core Capabilities

1. **Product Overview & Workspace Persistence:** Clean landing page with sample requests, plus a focused 5-step workspace (`Paste → Analyze → Review → Clarify → Export`) with `Ctrl + Enter` analysis shortcut and `localStorage` draft persistence across browser refreshes.
2. **Multi-Message & Conversation Intelligence (Improvement 1):** Supports both **Single Request** and chronological **Multi-Message Conversation** threads (`MSG-001`..`MSG-N`), tracking requirement evolution (**New**, **Confirmed**, **Modified**, **Contradictory**, **Superseded / Deferred / Cancelled**) and interactive verbatim source-quote highlighting.
3. **6-Dimension Verification & Deterministic Fallback:** Audits **Scope & Pages**, **Features & Logic**, **Timeline & Deadlines**, **Budget & Pricing**, **Technology & Hosting**, and **Content & Assets**. Verifies every AI-cited quote against the exact source message, detects vague phrasing (`modern`, `simple`, `ASAP`, `quickly`, `next month`), respects exclusions (`no payments needed`), flags contradictions, and provides a zero-key deterministic analyzer (`runDeterministicExtraction()`) when Gemini is unconfigured or offline.
4. **Interactive Client Clarification & Approval System (Improvement 2):** Generates prioritized clarification questions across **7 answer types** (`Short text`, `Long text`, `Single choice`, `Multiple choice`, `Yes/No`, `Number`, `Date`), supports custom requirement mapping (`REQ-xxx` or `New / General Clarification`), issues secure unguessable public client links (`/clarify/:token`, no client login required), supports partial submissions, **Approve / Reject / Request Further Clarification** review loops, Round 2+ follow-ups, and manual link expiry.
5. **Project Documentation, Unicode PDF/Markdown Exports & Version History (Improvement 3):** Generates structured 9-section briefs (`A–I`) with trackable **Deliverables** and **Acceptance Checklists** (`Pending`, `In Progress`, `Completed` — never auto-completed upon requirement confirmation), **Export as PDF** (custom multi-page layout via `pdfkit` with embedded `NotoSans` Unicode TTF fonts for `₹`, `—`, `·`), **Export as Markdown**, immutable **Version History (`v1`, `v2`, ...)**, side-by-side **Compare Versions** (`Added`, `Modified`, `Removed`, `Unchanged`), and **Version Restoration**.

---

## Architecture & Tech Stack

```
Client Messages ──▶ Gemini Structured JSON + Verifier (verbatim quote & 6-dimension audit)
                       │  (automatic deterministic fallback if GEMINI_API_KEY is absent/offline)
                       ▼
               Owner Review Workspace (`Audit` · `Brief & Checklist`)
                       │
                       ├──▶ Public Clarification Sessions (`/clarify/:token`, SQLite `sql.js`)
                       │        └── Partial/Full Client Answers ──▶ Owner Approve / Reject / Follow-Up
                       │
                       └──▶ Project Documentation & Version History (SQLite `sql.js`)
                                └── Immutable Brief Snapshots (`v1..vN`) ──▶ PDF / Markdown Export
```

### Tech Stack & Storage
- **Frontend (`client/`):** React `18.3`, Vite `6.0`, Tailwind CSS `4.0` (`@tailwindcss/vite`), `lucide-react`.
- **Backend (`server/`):** Node.js (ESM), Express `4.21`, `cors`, `dotenv`, `pdfkit` (`^0.21.0` + `server/assets/fonts/NotoSans-*.ttf`), `sql.js` (`^1.17.0`).
- **AI Provider & Model:** Google Gemini REST API (`v1beta` `generateContent` with `responseMimeType: "application/json"` and `responseSchema`), defaulting to `gemini-3.5-flash-lite` (with transient `429`/`503` fallback to `gemini-3.5-flash`).
- **Hybrid Persistence:**
  - **Embedded SQLite (`sql.js` via `server/data/vision.db` or `DB_PATH`):** Stores projects, requirements, clarification sessions/questions/responses, approval history, deliverables, acceptance criteria, and immutable brief versions across 10 relational tables (`PRAGMA foreign_keys = ON`), auto-migrated from `server/migrations/`. No external database server is required.
  - **Browser `localStorage` (`vision_briefready_draft_v1`):** Preserves the user's active frontend draft, message thread, `projectId`, and `ownerToken` locally.

---

## Security & Responsible Design

- **Server-Side AI Keys:** `GEMINI_API_KEY` stays strictly server-side in `server/.env` and is never bundled into `client/dist`.
- **Request & Origin Controls:** Enforces `128kb` JSON body limits, input length validation (`5`–`8,000` chars per message), restricted CORS (`ALLOWED_ORIGIN`), and per-IP rate limiting (`30` req/min on AI/session routes; `60` GET / `20` POST req/min on public clarification links).
- **Owner & Client Isolation:** Owner routes verify `X-Owner-Token` (403 on mismatch/missing). Public `/clarify/:token` routes hash random tokens (`SHA-256`) and strip internal `ownerToken` values, internal source evidence notes, and non-public project data.
- **Human-in-the-Loop:** AI extractions with fabricated quotes are downgraded to `Unclear`, client responses stay `Pending Review` until owner approval, and exports preserve unresolved decisions separately from confirmed scope.
- **Submission Disclosure:** Built with Google Gemini API integration (when configured) and AI coding assistance reviewed, tested, and verified by the team.

---

## Prerequisites

- **Node.js `20+`** (recommended; required for ES Modules and built-in `node --test` runner) and **npm**
- **Git**
- **Optional:** A Google Gemini API key (the application runs completely without one using deterministic rule analysis)

---

## Quick Start (Clone & Run Locally)

### 1. Clone the repository
```bash
git clone https://github.com/its-ritikkkk/Vision-BriefReady.git
cd Vision-BriefReady
```

### 2. Install & start the Backend (`server/`)
```bash
cd server
npm install
```

Create your `server/.env` file from the template:
- **macOS / Linux:**
  ```bash
  cp .env.example .env
  ```
- **Windows PowerShell:**
  ```powershell
  Copy-Item .env.example .env
  ```

Edit `server/.env` if needed:
```env
PORT=3001
GEMINI_API_KEY=            # Optional: paste your Google Gemini API key, or leave blank for deterministic fallback
GEMINI_MODEL=gemini-3.5-flash-lite
ALLOWED_ORIGIN=http://localhost:5173
DB_PATH=                   # Optional: defaults to server/data/vision.db
```

*(Optional check)* Verify SQLite initializes and runs migrations (`001_clarifications.sql`, `002_documentation_versions.sql`):
```bash
npm run migrate
```

Start the backend API server (Terminal 1):
```bash
npm run dev
```
The API listens at `http://localhost:3001` (health check: `GET http://localhost:3001/api/health`).

### 3. Install & start the Frontend (`client/`)
Open a **second terminal** from the project root:
```bash
cd client
npm install
```

*(Optional for local dev)* `client/.env` is not required locally because Vite automatically proxies `/api/*` requests to `http://localhost:3001`. For custom setups:
```bash
cp .env.example .env       # PowerShell: Copy-Item .env.example .env
```

Start the Vite dev server (Terminal 2):
```bash
npm run dev
```
Open **`http://localhost:5173`** in your browser.

---

## Testing & Production Build Verification

### Backend Automated Test Suite
```bash
cd server
npm test
```
Runs **26 tests across 9 suites** (`verifier.test.js`, `clarifications.test.js`, `documentation.test.js`, `sync.test.js`), covering:
- Single & multi-message verification, fabricated quote rejection, vague wording, negations, contradictions, and Indian currency/domain separation.
- Interactive client clarification links, all 7 answer types, partial submissions, owner approval/rejection/follow-up, expiry (`410`), and cross-project authorization isolation (`403`).
- Documentation generation, Unicode PDF (`NotoSans` `/ToUnicode`) & Markdown export consistency, deliverables/acceptance checklist defaults & status updates, immutable version history, diffing, and restoration.

### Frontend Production Build
```bash
cd client
npm run build
```
Outputs production assets into `client/dist/` (can be previewed locally via `npm run preview`).

---

## Deployment Guide (Vercel + Render)

1. **Backend (`server/`) on Render:**
   - **Root Directory:** `server`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Environment Variables:** Set `PORT` (or let Render assign), `GEMINI_API_KEY` (optional), `GEMINI_MODEL=gemini-3.5-flash-lite`, `ALLOWED_ORIGIN=https://your-vercel-app.vercel.app`.
   - **SQLite Persistence Note:** Embedded `sql.js` needs no external database server. On Render's free ephemeral filesystem, local data resets when the container sleeps/redeploys; to persist `vision.db` across restarts, attach a Render **Persistent Disk** (e.g., `/data`) and set `DB_PATH=/data/vision.db`.

2. **Frontend (`client/`) on Vercel:**
   - **Root Directory:** `client`
   - **Build Command:** `npm run build` · **Output Directory:** `dist`
   - `client/vercel.json` is already included to rewrite SPA client routes (such as `/clarify/:token`) cleanly to `/index.html`.
   - **Environment Variable:** Set `VITE_API_URL=https://your-render-service.onrender.com`.

---

## Project Structure

```text
Vision-BriefReady/
├── client/
│   ├── src/
│   │   ├── components/       # LandingPage, Header, RequestPanel, AuditPanel,
│   │   │                     # ClarificationsPanel, ClientClarifyPage, DocumentationPanel
│   │   ├── utils/            # api.js, exporters.js, syncAnalysis.js
│   │   └── App.jsx
│   ├── .env.example
│   ├── vite.config.js
│   └── vercel.json
└── server/
    ├── assets/fonts/         # Embedded NotoSans TTF fonts for Unicode PDF export
    ├── migrations/           # 001_clarifications.sql, 002_documentation_versions.sql
    ├── scripts/migrate.js    # CLI DB migration status checker
    ├── src/                  # index.js, db.js, schema.js, gemini.js, verifier.js,
    │                         # clarifications.js, documentation.js, exporters.js
    ├── tests/                # verifier.test.js, clarifications.test.js,
    │                         # documentation.test.js, sync.test.js
    └── .env.example
```

---

## Team Contributions

**Team NOT SOMEONE IMPORTANT · IIT (ISM) Dhanbad**
- **Divy Sharma:** AI engineering and quality assurance — extraction schema, system prompts, test cases, and verification evaluation.
- **Rishaw raj:** Frontend and backend — workspace UI, Express API, verification rules, and deployment setup.
- **Ritik kumar:** Product, research, and documentation — user feedback, scoping rules, presentation, and project coordination.
