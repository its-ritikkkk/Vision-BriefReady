# Vision — BriefReady Project Brief Review

> **Know what to build. Know what to ask.**
> Team **NOT SOMEONE IMPORTANT** · IIT (ISM) Dhanbad (Divy Sharma, Rishaw raj, Ritik kumar)

Vision turns one pasted client request into an auditable, editable project brief—separating **Confirmed** requirements (backed by exact quotes), **Unclear** wording, and **Missing** decisions across six scoping dimensions without inventing assumptions.

---

## Core Capabilities

1. **Request Input & Sample Requests**: Paste any client email/chat message or choose one of three built-in sample requests.
2. **Interactive Source Highlighting**: Click any extracted requirement to highlight its exact verbatim quote in the Original Request panel.
3. **6-Dimension Requirement Audit**: Audits **Scope**, **Features**, **Timeline**, **Budget**, **Technology**, and **Assets**; flags vague terms (`modern`, `simple`, `ASAP`, `quickly`, `next month`), negations (`no payments needed`), and conflicting requirements.
4. **Exact Quote Check**: Backend verifies every cited phrase exists verbatim in the source message; unverified or fabricated quotes are rejected from confirmed items.
5. **Editable Brief & Deliverables Checklist**: Unresolved fields remain `To be confirmed`. Only verified or explicitly user-approved items enter the checklist.
6. **Prioritized Client Questions & Export**: Orders `Blocker` questions before `Important` and `Polish` questions, with one-click copy for client messages and Markdown / PDF (print) export gated behind human review.

---

## Architecture & Stack

- **Frontend (`client/`)**: React + JavaScript, Vite, Tailwind CSS, browser `localStorage` draft persistence.
- **Backend (`server/`)**: Node.js + Express REST API (`POST /api/analyze`, `GET /api/health`), input/schema validation, rate limiting, restricted CORS, exact quote verification, and deterministic domain gap rules.
- **AI Extraction**: Gemini API structured JSON (`responseSchema`) when `GEMINI_API_KEY` is configured, with a conservative deterministic rule fallback when running offline or without an API key.

---

## Quick Start (Local Development)

### 1. Start the Backend (`server/`)
```bash
cd server
npm install
# Optional: copy .env.example to .env and add GEMINI_API_KEY
npm run dev
```
The API listens on `http://localhost:3001`.

### 2. Start the Frontend (`client/`)
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`. Vite automatically proxies `/api/*` requests to `http://localhost:3001`.

### 3. Run Backend Tests
```bash
cd server
npm test
```
Covers input validation, fabricated quote rejection, vague deadlines/wording, explicit negation handling, and conflicting requirement detection.

