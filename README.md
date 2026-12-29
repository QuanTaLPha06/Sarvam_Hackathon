# PAPERLESS — Understand Before You Sign

**Live App:** [https://sarvamhackathon-theta.vercel.app](https://sarvamhackathon-theta.vercel.app) *(unified Next.js 15 + Fastify serverless deployment on Vercel)*

**AI Document Intelligence & Risk Auditor** built with **Sarvam AI** for the Sarvam Year-End Hackathon (*Open Initiative* track).

Upload a rental agreement, insurance policy, loan contract, or government document. **PAPERLESS** parses it with exact page and bounding-box coordinates, runs a four-agent investigation pipeline (`Extractor` → `Risk Auditor` → `Skeptic / Verifier` → `Action Planner`), highlights every risk directly on the source passage (**Clause Radar**), explains it in **10 Indian languages + English + Hinglish**, answers questions grounded to the exact clause, speaks explanations aloud, and generates downloadable intelligence reports.

> **Disclaimer:** PAPERLESS flags potential concerns, ambiguities, and missing protections for informed review. It does not provide legal advice or definitive legal conclusions.

---

## Sarvam AI Stack (All 9 Products — Verified Live)

| Capability | Sarvam Product | Model / Endpoint |
|---|---|---|
| Document reading (PDF, scans, photos, layout & `bbox_norm`) | **Sarvam Vision / Document AI** | `POST /doc-ai/v1/job/parse` |
| Multi-agent intelligence & grounded Q&A | **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b`) |
| System-1 calibrated risk scoring (`noul`, `score`, `choice`) | **Sarvam Prism** | `POST /v2/systemone` (`sarvam-prism`) |
| Independent cross-model adversarial second opinion | **Token Factory** | `POST /v2/chat/completions` (`gemma4`) |
| Verbal promise voice memos → clean text | **Sarvam Dictate** | `POST /v2/dictate` (`dictate-v1`) |
| Voice question input (incl. Hinglish `codemix`) | **Saaras v4** | `POST /speech-to-text` (`saaras:v4`) |
| Spoken risk explanations & 60s voice briefs | **Bulbul v4 Flash** | `POST /text-to-speech` (`bulbul:v4-flash`) |
| Voice-cloned brief dubbing + `.srt` captions for family | **Content Studio (Dubbing)** | `POST /dubbing/jobs` |
| Multilingual explanations & report translation | **Sarvam-Translate v1** | `POST /translate` (`sarvam-translate:v1`) |

```mermaid
flowchart LR
  U["Upload PDF / Scan / Photo"] --> V["Sarvam Vision (Document AI)"]
  V --> O["Master Orchestrator (Sarvam 105B)"]
  O --> E["01. Extractor (105B)"]
  O --> R["02. Risk Auditor (105B)"]
  E --> S["03. Skeptic Verifier (105B + Vision bbox)"]
  R --> S
  S --> P["Sarvam Prism (/v2/systemone)"]
  S --> TF["Token Factory (gemma4 Second Opinion)"]
  P --> A["04. Action Planner (105B)"]
  TF --> A
  A --> CR["Clause Radar + Fair Redline + Report"]
  D["Broker Call Audio / Notes"] --> DT["Sarvam Dictate (/v2/dictate)"]
  DT --> PC["Promise vs. Written Contract Checker"]
  PC --> CR
  Q["Voice / Text Question"] --> SA["Saaras v4 STT"]
  SA --> CR
  CR --> TR["Sarvam-Translate v1 (10 Languages)"]
  TR --> BB["Bulbul v4 Flash TTS"]
  BB --> CS["Content Studio Dubbing (WAV + SRT)"]
```

### Verified 10 Indian Languages (+ `en-IN` & Hinglish)
Hindi (`hi-IN`) · Marathi (`mr-IN`) · Bengali (`bn-IN`) · Tamil (`ta-IN`) · Telugu (`te-IN`) · Gujarati (`gu-IN`) · Kannada (`kn-IN`) · Malayalam (`ml-IN`) · Punjabi (`pa-IN`) · Odia (`od-IN`)

All 10 returned `200 OK` live through `/api/documents/:id/translate` on Dec 25, 2026.

---

## API Endpoints (Day 1 Backend Complete)

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/health` | Health check, active phase, upload limits |
| `GET` | `/api/languages` | Shared registry of 10 Indian languages + `en-IN` |
| `GET` | `/api/samples` | Catalog of 5 synthetic benchmark PDFs across all categories + control |
| `POST` | `/api/documents` | Multipart upload → magic-byte/page validation → Sarvam Document AI Parse |
| `POST` | `/api/documents/sample` | Load a real synthetic PDF (`rental`, `clean-rental`, `insurance`, `loan`, `government`) |
| `GET` | `/api/documents` | List session-isolated documents |
| `GET` | `/api/documents/:id` | Metadata, parsed pages/blocks (`bboxNorm`), events |
| `GET` | `/api/documents/:id/file` | Stream original uploaded PDF/image for Clause Radar |
| `GET` | `/api/documents/:id/events` | SSE stream of real Document AI polling events |
| `POST` | `/api/documents/:id/retry` | Resumable retry for failed/interrupted parse jobs |
| `DELETE` | `/api/documents/:id` | User-controlled deletion of all document artifacts |
| `POST` | `/api/documents/:id/analyze` | Run Master Orchestrator + 4 specialist agents |
| `GET` | `/api/documents/:id/analysis` | Structured Document Intelligence Report + agent timings |
| `GET` | `/api/documents/:id/analysis/events` | SSE stream of real agent lifecycle events |
| `POST` | `/api/documents/:id/ask` | Grounded multilingual / Hinglish Q&A with page/bbox citation |
| `POST` | `/api/documents/:id/translate` | Formal translation across 10 Indian languages |
| `POST` | `/api/documents/:id/findings/:findingId/redline` | Fair clause rewrite ("Before vs. After" diff) via Sarvam 105B |
| `POST` | `/api/documents/:id/voice-brief` | 60-second multilingual spoken briefing (`105B` + `Translate` + `Bulbul v4 Flash`) |
| `POST` | `/api/documents/:id/voice-brief/dub` | Voice-cloned dubbing + `.srt` captions (`Content Studio /dubbing/jobs`) |
| `GET` | `/api/dubbing/:jobId/status` | Poll Content Studio dubbing progress & signed download URLs |
| `GET` | `/api/documents/:id/report?format=md\|json` | Downloadable Document Intelligence Report (+ printable `/documents/[id]/report`) |
| `POST` | `/api/documents/:id/promises/check` | Verbal Promise vs. Written Contract Checker (`Sarvam Dictate` + `105B` + `bboxNorm`) |
| `POST` | `/api/voice/dictate` | Clean voice memo dictation (`Sarvam Dictate /v2/dictate`) |
| `POST` | `/api/voice/transcribe` | Saaras v4 voice-to-text (REST up to 30s, auth + magic-byte validated) |
| `POST` | `/api/voice/speak` | Bulbul v4 Flash spoken explanation synthesis (auth validated) |

---

## Live Multi-Category Benchmark Matrix (5 Synthetic PDFs — Verified Dec 27, 2026)

Evaluated end-to-end against real **Sarvam Vision (`doc-ai/v1/job/parse`) + 4-agent Sarvam 105B + Sarvam Prism (`/v2/systemone`) + Token Factory (`gemma4`)**:

| Document | Category | Level | Score | H / M / L | Contradictions | BBox Grounded | Recall / Control | Prism (avg 1-sided) | `gemma4` (A/P/C) | Time |
|---|---|---|---|---|---|---|---|---|---|---|
| **Risky Rental** (`synthetic-rental-agreement.pdf`) | `rental` ✓ | `high` | `100/100` | `10 / 2 / 0` | `1` | **`12/12`** | `7/10 (70%)` | `10 (97%)` | `11 / 1 / 0` | `26.0s` |
| **Fair Control Lease** (`synthetic-clean-rental.pdf`) | `rental` ✓ | **`minimal`** | **`0/100`** | **`0 / 0 / 0`** | **`0`** | **`0/0`** | **PASS (`0` FPs)** | `0 (—)` | `0 / 0 / 0` | `10.1s` |
| **Health Insurance** (`synthetic-health-insurance.pdf`) | `insurance` ✓ | `high` | `96/100` | `5 / 1 / 0` | `1` | **`6/6`** | **`6/8 (75%)`** *(↑ from 50%)* | `6 (85%)` | `4 / 1 / 1` | `16.0s` |
| **Personal Loan** (`synthetic-loan-agreement.pdf`) | `loan` ✓ | `high` | `100/100` | `6 / 2 / 0` | `0` | **`8/8`** | **`8/8 (100%)`** | `8 (96%)` | `8 / 0 / 0` | `17.3s` |
| **Govt Subsidy Notice** (`synthetic-govt-notification.pdf`) | `government` ✓ | `high` | `96/100` | `5 / 1 / 0` | `1` | **`6/6`** | **`7/7 (100%)`** | `6 (81%)` | `5 / 1 / 0` | `17.0s` |

*Exact word-boundary regex (`(?<![\d.])clauseId(?![\d])`) used for planted-term recall. `A/P/C` = `agree / partial / contest` from independent Token Factory `gemma4` second opinion.*

- **Auto-classification accuracy:** **5/5 (100%)**
- **Evidence grounding (`bboxNorm`):** **32/32 (100%)** across all 5 documents (zero fabricated citations)
- **Fair Control Lease calibration:** **`83/100` → `3/100` → `0/100` (`0` high/medium/low false positives)**
- **Sarvam Prism calibration:** **30/30 findings scored** (81%–97% average one-sided probability, zero output tokens)
- **Token Factory (`gemma4`) adversarial review:** **32 findings reviewed** (`28` agree · `3` partial · `1` contest)
- **Live Feature Checks:**
  - **Verbal Promise Checker** (`Bulbul` → **`Sarvam Dictate`** → `105B` → `bboxNorm`): **`3/3 contradicted`, `3/3 grounded` in `2.0s`**
  - **Fair Clause Redline** (`R-01` loan): `1.68s` (`proposedClause` + 3 key changes + polite negotiation note)
  - **60s Voice Brief — Hinglish:** `2.31s` (`bulbul:v4-flash`, ~46s MP3)
  - **60s Voice Brief — Marathi (`mr-IN`):** `5.75s` (`105B` + `Translate` + `Bulbul v4 Flash`, ~74s MP3)
- **Unit & security regression tests:** **23/23 passed** across 9 suites (`npm test`)

---

## 30-Second Judge Quick-Test Guide

1. Open **[https://sarvamhackathon-theta.vercel.app/dashboard](https://sarvamhackathon-theta.vercel.app/dashboard)** *(guest mode works immediately — no login required)*.
2. Click **"Use sample rental agreement"** (or any of the 5 sample PDFs in the Sample Library).
3. Click any **Finding** → **Clause Radar** jumps & highlights the exact Sarvam Vision bounding box; view the **Sarvam Prism** calibration score and **`gemma4`** second-opinion verdict right on the card.
4. Click **"Draft fair rewrite"** for a side-by-side redline diff, or **"Translate" / "Listen"** across 10 Indian languages.
5. Open the **Promises** tab → click **"Use sample"** → **"Compare promises"** (or record/upload audio via **Sarvam Dictate**) to catch broken broker promises against the written PDF.
6. Open the **Report** tab → generate a **60-second multilingual voice brief** or open the **Printable PDF** memo.

---

## Setup & Running Locally

### Prerequisites
- Node.js 22+ (tested on Node 24)
- Python 3.11+ (optional, for `main.py` and regenerating the sample PDF)
- A Sarvam AI API key from the [Sarvam Dashboard](https://dashboard.sarvam.ai/)

### 1. Configure Environment
```bash
cp .env.example .env
# Add your key to .env:
# SARVAM_API_KEY=<your-key>
```
`.env` is gitignored — never commit API keys.

### 2. Install, Build & Test
```bash
cd backend
npm install
npm run build
npm test
```

### 3. Run Locally (Single Unified URL!)
One command runs **both** the Next.js UI and every Fastify `/api/*` endpoint on `http://localhost:3000`:
```bash
cd backend && npm install && npm run build
cd ../frontend && npm install && npm run dev
# Open http://localhost:3000  (health check: http://localhost:3000/api/health)
```
*(Optional standalone backend: `cd backend && npm start` on `http://127.0.0.1:4000`.)*

### 4. Deploy to Vercel (One Single Public Link)
1. Import `QuanTaLPha06/Sarvam_Hackathon` on [vercel.com/new](https://vercel.com/new) (leave **Root Directory** blank — root `vercel.json` builds both `backend` and `frontend` together!).
2. Add these Environment Variables in **Vercel → Project Settings → Environment Variables**:
   - `SARVAM_API_KEY` *(your Sarvam API key)*
   - `FIREBASE_PROJECT_ID=paperless-a2d86`
   - `NEXT_PUBLIC_FIREBASE_API_KEY`
   - `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
   - `NEXT_PUBLIC_FIREBASE_PROJECT_ID`
   - `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`
   - `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID`
   - `NEXT_PUBLIC_FIREBASE_APP_ID`
   - *(Leave `NEXT_PUBLIC_API_BASE_URL` blank so frontend calls same-origin `/api/*`.)*
3. Deploy — then add your `*.vercel.app` domain under **Firebase Console → Authentication → Settings → Authorized domains** so Google Sign-In works on your live link!

### 4. Run Live Verification Scripts (Optional — uses API credits)
```bash
cd backend
npm run verify:sarvam     # Verifies all 5 Sarvam APIs live
npm run benchmark:rental  # Runs full 4-agent benchmark vs ground-truth checklist
```

---

## Build Progress

- [x] **Day 1 (Dec 25) — Full-Stack Vertical Slice Complete:** Backend (`Document AI` + `Sarvam 105B` 4-agent engine + `Sarvam-Translate v1` across 10 Indian languages + `Saaras v4` STT + `Bulbul v4 Flash` TTS + file streaming + `.md`/`.json` reports), quiet-luxury editorial Next.js 15 UI (`/` + `/dashboard` + resizable `/documents/[id]` Clause Radar & Risk Report), and Firebase Auth (`/login` Email + Google).
- [x] **Day 2 (Dec 26) — Multi-Category Suite, Calibration & New Features Verified Live:** Added 4 synthetic Indian PDFs, multi-sample API & Dashboard picker, RS256 Firebase ID token verification, Fair Clause Redline rewriter, 60s Multilingual Voice Brief, editorial Print-to-PDF memo (`/documents/[id]/report`), `evidenceType` schema hardening, and calibrated `Risk Auditor`/`Skeptic Verifier` (**fair control lease dropped `83/100` → `3/100`, `0` false highs**; **5/5 auto-classification**; **34/34 bbox-grounded**; **15/15 unit tests**).
- [x] **Day 3 (Dec 27) — Full Codebase Bug Audit + 3 New Sarvam Products (8/8 Live):** Fixed 27 audited bugs across auth, SSE isolation, audio validation, Firestore warm reuse, concurrent event locks, `Promise.allSettled` race safety, XML fence truncation, evidence-matcher scoring, split prompt-injection detection, PDF.js cleanup, overlapping audio playback, and editable draft copy. Added **Sarvam Prism** calibrated probabilities (`/v2/systemone`), **Token Factory (`gemma4`)** independent cross-model second opinion, and **Sarvam Dictate** Verbal Promise vs. Written Contract Checker (`/api/documents/:id/promises/check` + workspace **Promises** tab).
- [x] **Day 4 (Dec 28) — Power UX, Mobile Clause Radar, SRT Preview & Hardening:** Added keyboard-first workspace navigation (`j`/`k` findings, `1–7` tabs, `p` printable brief, `Esc` clear, `?` legend), responsive mobile **Analysis / Document** segmented switcher (`< lg`), in-app **`.srt` caption preview** (server-proxied with SSRF host allowlist) inside **Dub for Family**, **HMAC-signed dubbing job authorization** (`?sig=`), sequential timeout-safe dubbing polling, **Copy clause** on Promise Check fixes, mic-track cleanup on unmount, and **parallel 4-at-a-time chunked Firestore file storage** (26/26 tests passing).
- [x] **Day 5 (Dec 29) — Final Release & Judge Polish:** Added one-click **WhatsApp / Family Share Summary** export, **Document Security Shield** card inside the Report tab (surfaces quarantined prompt-injection & integrity notes), above-the-fold **Quick Try** sample bar on the Dashboard, and verified **live production** across all routes (**9/11 real Sarvam AI products**, **10 Indian languages + Hinglish**, **5/5 auto-classification**, **32/32 bbox grounding**, **0/100 fair control**, **26/26 tests passing**).
