# Vision — BriefReady

> **Know what to build. Know what to ask.**
> Team **NOT SOMEONE IMPORTANT** · IIT (ISM) Dhanbad

Vision turns one pasted client email or chat request into an auditable, editable project brief—separating **Confirmed** requirements (backed by exact verbatim quotes), **Unclear** wording, and **Missing** decisions across six scoping dimensions without inventing assumptions.

---

## Core Capabilities

1. **Product Overview & Sample Requests:** Clean landing page with a live interactive evidence preview, plus a focused workspace with 3 built-in sample requests and `Ctrl + Enter` analysis shortcut.
2. **Verbatim Request & Interactive Source Highlighting:** Preserves the original client message alongside the review; clicking any requirement card highlights its exact source phrase in the Original Request panel.
3. **6-Dimension Requirement Audit:** Checks **Scope & Pages**, **Features & Logic**, **Timeline & Deadlines**, **Budget & Pricing**, **Technology & Hosting**, and **Content & Assets**, with clickable status filters (`Confirmed`, `Unclear`, `Missing`).
4. **Exact Quote Verification & Deterministic Rules:** Backend verifies every cited quote exists verbatim in the source text, flags vague terms (`modern`, `simple`, `ASAP`, `quickly`, `next month`), respects negations (`no payments needed`), and surfaces conflicting requirements.
5. **Editable Brief & Deliverables Checklist:** Unresolved fields remain marked `To be confirmed`. Only verified or explicitly approved requirements enter the deliverables checklist, alongside a Brief Readiness indicator.
6. **Prioritized Client Questions & Export:** Orders `Blocker` questions before `Important` and `Polish` questions, with **Email** and **Short Chat** copy templates, per-question copy, and Markdown / Print-to-PDF export gated behind human review confirmation.

---

## Architecture & Main Technical Decisions

```
Client Message ──▶ Gemini API (Structured JSON + Verbatim Quotes)
                       │  (falls back to deterministic rules if offline / no key)
                       ▼
               Backend Exact Quote Check (rejects absent or fabricated quotes)
                       │
                       ▼
               Domain Gap Rules (6 dimensions, vague terms, negations, conflicts)
                       │
                       ▼
               Human Review Workspace (Audit ─▶ Editable Brief ─▶ Questions ─▶ Export)
```

- **Why Gemini Structured JSON + Backend Verification?** LLMs extract nuanced requirements cleanly, but can hallucinate details or paraphrase quotes. Running every extracted item through `verifyAndEnrichAnalysis()` ensures no unverified claim enters `Confirmed` scope or the deliverables checklist.
- **Why Browser `localStorage` Instead of a Backend Database?** Client messages stay on the user's device after analysis—avoiding account friction and server-side retention of third-party client requests.
- **Why a Deterministic Fallback Engine?** If `GEMINI_API_KEY` is omitted or unreachable, `runDeterministicExtraction()` keeps the workflow demonstrable offline using rule-based extraction and gap checks.

---

## APIs, Models, Libraries & Disclosures

### Tech Stack & Dependencies
- **Frontend (`client/`):** React `18.3`, Vite `6.0`, Tailwind CSS `4.0` (`@tailwindcss/vite`), `lucide-react`, Google Fonts (`Newsreader`, `Plus Jakarta Sans`).
- **Backend (`server/`):** Node.js (ESM), Express `4.21`, `cors`, `dotenv`.
- **AI Provider & Model:** Google Gemini API (`v1beta` `generateContent` with `responseMimeType: "application/json"` and `responseSchema`), configurable via `GEMINI_MODEL` (default `gemini-3.5-flash-lite` in code; `gemini-2.5-flash` in `.env.example`).

### Submission Integrity Disclosure
- **External Services:** Google Gemini REST API (when `GEMINI_API_KEY` is configured).
- **AI Assistance:** AI coding assistance (Antigravity / Gemini) was used to scaffold components, styling, verification rules, and tests; all outputs were reviewed, tested, and verified by the team.

---

## Privacy, Security, Accessibility & Responsible Design

- **Privacy:** No user accounts or backend database storing client requests; drafts are saved locally in browser `localStorage`. Requests are sent to the Gemini API only when an API key is configured.
- **Security:** `GEMINI_API_KEY` is kept strictly server-side in `server/.env`; `POST /api/analyze` enforces input length limits (`5`–`8,000` chars), `32kb` JSON body limits, restricted CORS (`ALLOWED_ORIGIN`), and per-IP rate limiting (`30` req/min). Text is rendered strictly via React JSX text nodes (no `dangerouslySetInnerHTML`).
- **Human Oversight:** No messages are ever sent automatically to clients; exports (`Copy Markdown Brief`, `Download .md`, `Print / Save PDF`) unlock only after the user checks the human review confirmation box.
- **Accessibility:** Semantic landmarks, keyboard-focusable requirement cards (`Enter`/`Space` to highlight source), clear status labels alongside colors, and `Ctrl + Enter` analysis shortcut.

---

## Testing & Verification

Run the automated backend unit tests:
```bash
cd server
npm test
```
Tests in [server/tests/verifier.test.js](server/tests/verifier.test.js) (**7/7 passing**) verify:
1. Input length validation (`< 5` or `> 8,000` characters rejected).
2. Fabricated quote rejection (unverified quotes downgraded and excluded from brief/checklist).
3. Smart-quote normalization for exact source matching.
4. Vague deadline/wording downgrading (`"by next month"`, `"modern"`).
5. Explicit negation handling (`"no payments needed"` excluded from deliverables).
6. Conflicting requirements detection (`single-page` vs. `5 pages`, `static` vs. `user accounts`).
7. Conflict question deduplication when AI already provides a dimension blocker.

Build the frontend bundle:
```bash
cd client
npm run build
```

---

## Known Limitations & Future Roadmap

### Known Limitations
- Designed for single-message or pasted text requests rather than direct email/WhatsApp/Slack OAuth sync.
- Exact quote verification requires verbatim or smart-quote-normalized substrings; heavily paraphrased AI quotes are intentionally downgraded for manual review.
- Optimized primarily for English-language software/web project requests.

### Future Roadmap
- **Client Fill-In Links:** Shareable read-only link for clients to answer unresolved fields directly for team review.
- **Effort & Milestone Estimation:** Generate phase estimates once blocker decisions are confirmed.
- **Messaging Entry Points:** Browser extension / integrations for Gmail, WhatsApp Web, and Slack.

---

## Team Contributions

**Team NOT SOMEONE IMPORTANT · IIT (ISM) Dhanbad**
- **Divy Sharma:** AI engineering and quality assurance — extraction schema, system prompts, test cases, and verification evaluation.
- **Rishaw raj:** Frontend and backend — workspace UI, Express API, verification rules, and deployment setup.
- **Ritik kumar:** Product, research, and documentation — user feedback, scoping rules, presentation, and project coordination.

---

## Quick Start (Local Development)

### 1. Backend (`server/`)
```bash
cd server
npm install
cp .env.example .env   # On Windows PowerShell: Copy-Item .env.example .env
# Add your GEMINI_API_KEY in server/.env (optional; deterministic fallback works without it)
npm run dev
```
API runs at `http://localhost:3001` (`GET /api/health`, `POST /api/analyze`).

### 2. Frontend (`client/`)
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`. Vite proxies `/api/*` to `http://localhost:3001`.
