# PAPERLESS — Understand Before You Sign

**AI Document Intelligence & Risk Auditor** built with **Sarvam AI** for the Sarvam Year-End Hackathon (*Open Initiative* track).

Upload a rental agreement, insurance policy, loan contract, or government document. **PAPERLESS** parses it with exact page and bounding-box coordinates, runs a four-agent investigation pipeline (`Extractor` → `Risk Auditor` → `Skeptic / Verifier` → `Action Planner`), highlights every risk directly on the source passage (**Clause Radar**), explains it in Indian languages, and lets you ask questions and hear spoken answers.

> **Disclaimer:** PAPERLESS flags potential concerns and missing protections for informed review. It does not provide legal advice or definitive legal conclusions.

---

## Sarvam AI Stack (All 5 Products)

| Capability | Sarvam Product | Endpoint |
|---|---|---|
| Document reading (PDF, scans, photos, layout & bounding boxes) | **Sarvam Vision / Document AI** | `POST /doc-ai/v1/job/parse` |
| Multi-agent intelligence & Q&A | **Sarvam 105B** | `POST /v2/chat/completions` |
| Voice question input (incl. code-mixed Hinglish) | **Saaras v4** | `POST /speech-to-text` |
| Spoken risk explanations | **Bulbul v4 Flash** | `POST /text-to-speech` |
| Multilingual explanations & report translation | **Sarvam-Translate v1** | `POST /translate` |

Target Indian languages (plus `en-IN` & Hinglish code-mix):
Hindi (`hi-IN`), Marathi (`mr-IN`), Bengali (`bn-IN`), Tamil (`ta-IN`), Telugu (`te-IN`), Gujarati (`gu-IN`), Kannada (`kn-IN`), Malayalam (`ml-IN`), Punjabi (`pa-IN`), Odia (`od-IN`).

---

## Architecture (Phase 1 Completed)

```text
samples/
  generate_rental_pdf.py            # Pure-stdlib generator for synthetic 3-page lease
  synthetic-rental-agreement.pdf    # Test document (planted risks, contradiction, clean clause, injection trap)
  rental-known-answers.json         # Ground-truth checklist for accuracy benchmarking
backend/                            # Node.js + TypeScript + Fastify API server
  src/config/env.ts                 # Zod-validated env loader (reads root .env; never prints secrets)
  src/types/document.ts             # Schemas for documents, parsed pages/blocks, bboxNorm, events
  src/utils/file-validation.ts      # Magic-byte checks, size/page limits, path-traversal guards
  src/services/sarvam-service.ts    # Server-side client for all 5 Sarvam APIs + retries/timeouts
  src/services/storage-service.ts   # DocumentRepository interface + local atomic filesystem store
  src/services/document-service.ts  # Upload -> parse -> poll -> SSE events -> retry -> delete
  src/routes/health.ts              # GET /api/health
  src/routes/documents.ts           # Upload, list, inspect, retry, SSE stream, delete
  src/scripts/verify-sarvam.ts      # Live verification across all 5 Sarvam APIs
  src/tests/phase1.test.ts          # Unit tests (node:test)
main.py                             # Minimal Python SDK smoke check (sarvamai)
```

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

### 2. Install & Build Backend
```bash
cd backend
npm install
npm run build
```

### 3. Run Unit Tests
```bash
cd backend
npm test
```

### 4. Verify Live Sarvam APIs (Optional — consumes API credits)
```bash
cd backend
npm run verify:sarvam
```

### 5. Start API Server
```bash
cd backend
npm start
# Health check: http://127.0.0.1:4000/api/health
```

---

## Build Progress

- [x] **Phase 1 (Dec 25):** Foundation, security validation, synthetic rental benchmark PDF + known-answer checklist, Fastify backend, and live verified Sarvam Document AI parsing (plus live checks for `sarvam-105b`, `sarvam-translate:v1`, `bulbul:v4-flash`, and `saaras:v4`).
- [x] **Phase 2 (Dec 25):** Shared 10-language Indian registry, deterministic evidence-grounding engine (`bboxNorm`), prompt-injection shield, and 4-agent orchestration engine (`Orchestrator`, `Extractor`, `Risk Auditor`, `Skeptic / Verifier`, `Action Planner`) — **10/10 (100%) recall**, **15/15 bbox-grounded**, **0 false positives on control clause**, **21.4s end-to-end**.
- [ ] **Phase 3:** Evidence verification polish, risk scoring controls, and Clause Radar split-screen viewer.
- [ ] **Phase 4:** Saaras v4 voice input and Bulbul v4 Flash spoken explanations across 10 Indian languages.
- [ ] **Phase 5:** Premium Next.js UI, downloadable reports, persistence, and public deployment.
- [ ] **Phase 6:** Security, prompt-injection regression, reliability, and demo video verification.
