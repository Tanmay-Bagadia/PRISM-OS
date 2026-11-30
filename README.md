# PRISM-OS — Private Hybrid AI Workspace

**Zero-PII cloud reasoning for sensitive documents.** PRISM-OS strips all personal, financial, and clinical identifiers on-device before any prompt touches the cloud—giving you frontier AI reasoning with **0 bytes of raw PII egress**.

**Live App:** https://prism-os-b5e35.web.app

---

## 3-Stage Elastic Hybrid Pipeline

```text
+-----------------------------------------------------------------------------------+
| STAGE 1: ON-DEVICE EXTRACTION & REDACTION (Browser / Local Memory)                |
|                                                                                   |
|  Raw Docs (PDF/CSV/TXT) ──▶ LanguageModel (Chrome Gemini Nano, w/ local fallback) |
|                                  │                                                |
|                                  ▼                                                |
|                         PII Redactor & Scrubber                                   |
|            (Names, Orgs, SSNs, NPIs, Emails, Phones, ₹/$ Figures)                 |
|                                  │                                                |
|                                  ▼                                                |
|                  Anonymized `prism-topology-v1` + SHA-256 Digest                  |
+----------------------------------│------------------------------------------------+
                                   │  0 Bytes Raw PII Crosses This Boundary
                                   ▼
+-----------------------------------------------------------------------------------+
| STAGE 2: ANONYMIZED CLOUD REASONING (Firebase AI Logic + App Check)               |
|                                                                                   |
|  `initializeAppCheck` ──▶ `GoogleAIBackend` (Gemini Cloud Reasoning)              |
|                                  │                                                |
|       Reasons strictly over abstract topology (`Organization_A`, `Metric_1`, %)   |
|       or `prism-diff-v1` / `prism-benchmark-v1`                                   |
+----------------------------------│------------------------------------------------+
                                   │  Abstract Insights & Recommendations
                                   ▼
+-----------------------------------------------------------------------------------+
| STAGE 3: ON-DEVICE REHYDRATION & LOCAL VAULT (IndexedDB)                          |
|                                                                                   |
|  Local Vault Map ──▶ Rehydrates Abstract IDs Back to Real Entities                |
|                                  │                                                |
|                                  ▼                                                |
|         IndexedDB Snapshots & Folders (Offline Air-Gap Replay Supported)          |
+-----------------------------------------------------------------------------------+
```

---

## 60-Second Quick Start (Judge Walkthrough)

PRISM-OS boots with **zero pre-loaded data**—everything you analyze stays in your browser's `IndexedDB`.

### 1. Test the 3 Sample Workflows
Open https://prism-os-b5e35.web.app and drop/paste a document (or click a starter prompt chip) for any of these workflows:
- **Financial ₹ (Diligence & Runway):** Audit 18-month burn rate, compute cash-out date, and generate an OPEX reduction blueprint while keeping exact `₹` balances and entity names local.
- **Clinical $ (Lab Biomarkers & Medications):** Analyze metabolic biomarkers, flag abnormal metrics, and check supplement interactions with patient identifiers and `$` billing redacted.
- **SaaS Contract (Liability & NDA):** Review liability caps, indemnification risks, and non-standard obligations without exposing counterparty names or contract values.

### 2. Inspect the Privacy Receipt (SHA-256)
- After any run completes, open **Privacy Receipt** from the workspace header/drawer.
- Verify the **SHA-256 boundary audit** (`topologyHash` and `proofDigest`), comparing what stayed strictly on-device vs. the anonymized `prism-topology-v1` payload sent to `GoogleAIBackend`.

### 3. Run the Privacy Leakage Simulator
- Inside the **Privacy Receipt** drawer, click **Run Privacy Leakage Simulator**.
- Inspect the adversarial probe report (`LOW` / `MODERATE` / `HIGH` risk) across quasi-identifier, semantic, density, and boundary checks before exporting or sharing.

### 4. Compare Runs in IndexedDB Folders
- Open **History / Timeline** (`100% Stored Locally in IndexedDB • 0 Bytes Cloud`).
- Create folders (e.g., `Q1 Diligence`, `Labs`), assign snapshots via **Move to folder**, and select **2+ runs** (or click **Compare with Current Run**) to view metric deltas over time.

---

## Local Development & Verification

```bash
npm install
npm run dev        # Start Vite dev server
npm run typecheck  # TypeScript check (tsc --noEmit)
npm test           # Run Vitest unit suite
npm run build      # Production bundle (tsc -b && vite build)
```

---

## Core Privacy Invariants

1. **0 Bytes Raw PII Egress:** Names, organizations, SSNs, tax IDs, NPIs, card/account numbers, emails, phone numbers, and raw financial/clinical figures remain strictly on-device (`IndexedDB` / local memory).
2. **Typed Cloud Boundary:** Only anonymized topologies (`prism-topology-v1`, `prism-diff-v1`, `prism-benchmark-v1`) cross into Stage 2 (`GoogleAIBackend` + Firebase App Check).
3. **Offline Air-Gap Resilience:** Supports local `LanguageModel` (Gemini Nano) execution and `IndexedDB` SHA-256 cached replay when offline.
