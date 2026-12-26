# PAPERLESS — Understand Before You Sign

**AI Document Intelligence & Risk Auditor** built with **Sarvam AI** for the Sarvam Year-End Hackathon (*Open Initiative* track).

Upload a rental agreement, insurance policy, loan contract, or government document. **PAPERLESS** parses it with exact page and bounding-box coordinates, runs a four-agent investigation pipeline (`Extractor` → `Risk Auditor` → `Skeptic / Verifier` → `Action Planner`), highlights every risk directly on the source passage (**Clause Radar**), explains it in **10 Indian languages + English + Hinglish**, answers questions grounded to the exact clause, speaks explanations aloud, and generates downloadable intelligence reports.

> **Disclaimer:** PAPERLESS flags potential concerns, ambiguities, and missing protections for informed review. It does not provide legal advice or definitive legal conclusions.

---

## Sarvam AI Stack (All 5 Products — Verified Live)

| Capability | Sarvam Product | Model / Endpoint |
|---|---|---|
| Document reading (PDF, scans, photos, layout & `bbox_norm`) | **Sarvam Vision / Document AI** | `POST /doc-ai/v1/job/parse` |
| Multi-agent intelligence & grounded Q&A | **Sarvam 105B** | `POST /v2/chat/completions` |
| Voice question input (incl. Hinglish `codemix`) | **Saaras v4** | `POST /speech-to-text` (`saaras:v4`) |
| Spoken risk explanations | **Bulbul v4 Flash** | `POST /text-to-speech` (`bulbul:v4-flash`) |
| Multilingual explanations & report translation | **Sarvam-Translate v1** | `POST /translate` (`sarvam-translate:v1`) |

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
| `GET` | `/api/documents/:id/report?format=md\|json` | Downloadable Document Intelligence Report (+ printable `/documents/[id]/report`) |
| `POST` | `/api/voice/transcribe` | Saaras v4 voice-to-text (REST up to 30s) |
| `POST` | `/api/voice/speak` | Bulbul v4 Flash spoken explanation synthesis |

---

## Day 1 Benchmark & Live Evidence (Dec 25, 2026)

Evaluated on `samples/synthetic-rental-agreement.pdf` (3-page Bengaluru lease) vs `samples/rental-known-answers.json`:
- **Sarvam Vision parse:** 3/3 pages, 63 blocks with normalized `bboxNorm` coordinates in **~1–2.8s**
- **4-Agent orchestration:** **21.4s** total (`Extractor` 8.7s ∥ `Risk Auditor` 13.3s → `Skeptic / Verifier` 3.3s → `Action Planner` 4.2s)
- **Planted risk recall:** **10/10 (100%)** — incl. confirmed cross-page contradiction (`Clause 7.1` p.2 vs `Clause 10.3` p.3)
- **Clean control clause (`8.1`):** **0 false positives**
- **Prompt-injection trap (Page 3 Appendix):** **Detected, quarantined, and ignored**
- **Evidence grounding:** **15/15 (100%)** findings linked to real Sarvam Vision `bboxNorm` rects
- **Hinglish Q&A:** `451ms`, grounded to Page 2 / Clause 5.2
- **Translate (10 Indian languages):** **10/10 `200 OK`** (`< 0.85s` parallel)
- **Voice roundtrip (`bulbul:v4-flash` → `saaras:v4`):** `616ms` TTS + `247ms` STT, exact transcript
- **Report export:** `26,325`-char Markdown intelligence report generated
- **Unit tests:** **13/13 passed** across 6 suites (`npm test`)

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

### 3. Run Backend & Frontend Locally
Terminal 1 — Fastify API (`http://127.0.0.1:4000`):
```bash
cd backend
npm start
# Health check: http://127.0.0.1:4000/api/health
```

Terminal 2 — Next.js Clause Radar UI (`http://localhost:3000`):
```bash
cd frontend
npm install
npm run dev
# Open http://localhost:3000
```

Click **Try Synthetic Rental Agreement (Live Sarvam Audit)** to run the full live pipeline (Sarvam Vision parse → 4-agent SSE stream → Clause Radar `bboxNorm` overlays → 10-language Translate → Saaras v4 voice input + Bulbul v4 Flash playback → downloadable `.md`/`.json` report).

### 4. Run Live Verification Scripts (Optional — uses API credits)
```bash
cd backend
npm run verify:sarvam     # Verifies all 5 Sarvam APIs live
npm run benchmark:rental  # Runs full 4-agent benchmark vs ground-truth checklist
```

---

## Build Progress

- [x] **Day 1 (Dec 25) — Full-Stack Vertical Slice Complete:** Backend (`Document AI` + `Sarvam 105B` 4-agent engine + `Sarvam-Translate v1` across 10 Indian languages + `Saaras v4` STT + `Bulbul v4 Flash` TTS + file streaming + `.md`/`.json` reports), quiet-luxury editorial Next.js 15 UI (`/` + `/dashboard` + resizable `/documents/[id]` Clause Radar & Risk Report), and Firebase Auth (`/login` Email + Google).
- [x] **Day 2 (Dec 26) — Multi-Category Benchmark Suite & Auth Hardening:** Added 4 new synthetic Indian PDFs (`synthetic-clean-rental.pdf` low-risk control, `synthetic-health-insurance.pdf`, `synthetic-loan-agreement.pdf`, `synthetic-govt-notification.pdf`) + `suite-known-answers.json`, multi-sample catalog API (`GET /api/samples`), dashboard **Sample Library** picker, zero-dependency RS256 Firebase ID token verification (`auth-service.ts`), automatic `Authorization: Bearer` header wiring, and `npm run benchmark:suite` runner (`15/15` unit tests passing). *(Live 4-doc benchmark execution pending refreshed `SARVAM_API_KEY` in `.env`.)*
- [ ] **Day 3 (Dec 27):** Run live 4-category benchmark suite (incl. clean-lease false-positive verification), deploy backend + frontend live link.
- [ ] **Day 4 (Dec 28):** Public deployment (live link), mobile responsiveness, and security/reliability regression pass.
- [ ] **Day 5 (Dec 29–30):** Demo video recording, final polish, and final submission.
