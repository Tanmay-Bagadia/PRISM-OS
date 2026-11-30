# PRISM-OS

[![License](https://img.shields.io/badge/License-Apache_2.0-blue.svg)](./LICENSE)
[![Demo](https://img.shields.io/badge/Demo-prism--os--b5e35.web.app-15803D)](https://prism-os-b5e35.web.app)

PRISM-OS is a client-first hybrid AI workspace for analyzing sensitive financial, clinical, and legal documents without transmitting raw PII or exact figures to cloud models. It combines on-device inference (Chrome Gemini Nano) with anonymized cloud reasoning via Firebase AI Logic.

- **Live Deployment:** https://prism-os-b5e35.web.app
- **Target Platform:** Web (Chrome with Gemini Nano and universal Cloud Gemini fallback; installable PWA)

---

## Architecture

PRISM-OS separates local sensitive data from cloud reasoning across three stages:

```mermaid
flowchart LR
    Input["Local Document\n(PDF, CSV, TXT, Notes)"] --> Stage1["Stage 1: On-Device Scrubbing\nGemini Nano or Local Scrubber\nExtracts prism-topology-v1 (< 2 KB)"]
    Stage1 -->|"Anonymized graph only\n(0 B raw PII)"| Stage2["Stage 2: Cloud / Cache Reasoning\nApp Check + GoogleAIBackend\nor Firestore Local Cache"]
    Stage2 -->|"Abstract ReasoningBlueprint"| Stage3["Stage 3: On-Device Hydration\nRe-maps local entities & figures\nStores in IndexedDB (AES-GCM)"]
```

1. **Stage 1 — Local Ingestion & Scrubbing:** Parses documents in browser memory. Uses on-device Gemini Nano (`InferenceMode.ONLY_ON_DEVICE` / `window.LanguageModel`) with a deterministic scrubber fallback to mask names, organizations, government/clinical IDs (`SSN`, `PAN`, `MRN`, `NPI`), contact details, and `$` / `₹` amounts into an abstract topology (`prism-topology-v1`, capped under `2048 B`).
2. **Stage 2 — Elastic Hybrid Reasoning:** Initializes Firebase App Check (`ReCaptchaEnterpriseProvider`) prior to `getAI(app, { backend: new GoogleAIBackend() })`. Routes requests to `gemini-3.5-flash` (`ThinkingLevel.LOW` in Smart Hybrid, `ThinkingLevel.HIGH` in Deep Analysis) with `gemini-3.5-flash-lite` fallback, or resolves from Firestore persistent local cache / on-device Nano when offline or in `Local Only` mode.
3. **Stage 3 — On-Device Hydration & Storage:** Re-attaches local entity names and raw numbers to the returned `ReasoningBlueprint`, computes local ratios and reference-range checks, and persists snapshots in `IndexedDB` (`prism_local_vault` v2) using browser-scoped `AES-GCM` field encryption.

---

## Firebase Services

| Service | Usage | Implementation |
|---|---|---|
| **Firebase AI Logic** (`firebase/ai`) | `GoogleAIBackend` (Spark tier) with `ONLY_ON_DEVICE` and `ONLY_IN_CLOUD` inference modes | [`src/lib/firebase/client.ts`](src/lib/firebase/client.ts), [`src/lib/prism/engineStage2.ts`](src/lib/prism/engineStage2.ts), [`src/lib/prism/askPrism.ts`](src/lib/prism/askPrism.ts) |
| **Firebase App Check** (`firebase/app-check`) | `ReCaptchaEnterpriseProvider` registered before `getAI()` (`DEV` debug token gated) | [`src/lib/firebase/client.ts`](src/lib/firebase/client.ts) |
| **Cloud Firestore** (`firebase/firestore`) | `persistentLocalCache` + `persistentMultipleTabManager` for offline `blueprints` caching | [`src/lib/firebase/client.ts`](src/lib/firebase/client.ts), [`src/lib/prism/engineStage2.ts`](src/lib/prism/engineStage2.ts) |
| **Firebase Authentication** (`firebase/auth`) | Anonymous session sign-in (`signInAnonymously`) | [`src/lib/firebase/client.ts`](src/lib/firebase/client.ts) |
| **Firebase Remote Config** (`firebase/remote-config`) | Runtime routing thresholds (`minBatteryForCloud`, `maxRttForCloud`, posture overrides) | [`src/lib/firebase/client.ts`](src/lib/firebase/client.ts), [`src/lib/prism/router.ts`](src/lib/prism/router.ts) |
| **Firebase Hosting** | Static bundle delivery with CSP, `X-Frame-Options`, `nosniff`, and `Permissions-Policy` | [`firebase.json`](firebase.json) |

---

## Features

- **Execution Modes:** `Local Only` (`0 B` cloud egress), `Smart Hybrid`, `Deep Analysis`, and `Offline Mode`.
- **Verification Tooling:** SHA-256 Privacy Receipt (`prism-privacy-proof-v1`), Privacy Leakage Simulator (4 re-identification probes + synthetic canary test), and live Chrome Gemini Nano capability detection.
- **Analysis Modules:** Key Indicators, Actionable Focus Plan, Cross-Document Intelligence, Grounded Blind Benchmarking (`prism-benchmark-v1`), and Ask PRISM follow-up Q&A.
- **Local History & Export:** `IndexedDB` folder management, 2–6 run chronological trajectory comparison (`prism-diff-v1`), and Dual-Mode Safe-to-Export (`MASKED_SAFE` fail-closed validation vs. confirmed `UNMASKED_LOCAL`).

---

## Getting Started

### Prerequisites

- **Node.js** `20+` and **npm**
- A **Firebase project** (Spark plan supported; no billing account required) with Firebase AI Logic, App Check (reCAPTCHA Enterprise), Firestore, Anonymous Auth, and Remote Config enabled.
- *(Optional)* For on-device Gemini Nano in Chrome, enable `chrome://flags/#prompt-api-for-gemini-nano` and `chrome://flags/#optimization-guide-on-device-model`. Browsers without Nano automatically use the anonymized Cloud Gemini hybrid path.

### Installation

```bash
git clone https://github.com/Tanmay-Bagadia/PRISM-OS.git
cd PRISM-OS
npm install
cp .env.example .env
```

Populate `.env` with your Firebase web configuration:

```env
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_FIREBASE_MEASUREMENT_ID=
VITE_RECAPTCHA_SITE_KEY=
VITE_GEMINI_CLOUD_MODEL=        # Optional override (default: gemini-3.5-flash)
VITE_APPCHECK_DEBUG_TOKEN=      # Optional: "true" in local development only
```

### Scripts

```bash
npm run dev        # Start Vite development server
npm run typecheck  # Run TypeScript compiler check (tsc --noEmit)
npm test           # Run Vitest unit & regression suite (17 files, 125 tests)
npm run build      # Build production bundle to dist/
```

### Deployment

```bash
npx firebase-tools deploy --only hosting --project <firebase-project-id>
```

---

## Security & Privacy Model

- **Outbound Boundary:** Raw files and PII remain in browser memory and `IndexedDB`; Stage 2 receives only sanitized schemas (`prism-topology-v1`, `prism-diff-v1`, `prism-benchmark-v1`).
- **Export Validation:** `MASKED_SAFE` exports run fail-closed checks against the local `redactionMap`, URL-encoded payloads, and residual currency/ID patterns before enabling share or download actions.
- **HTTP Headers:** Configured in [`firebase.json`](firebase.json) with strict `Content-Security-Policy`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.

---

## License

[Apache License 2.0](./LICENSE)
