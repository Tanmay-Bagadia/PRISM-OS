import React from 'react';
import type {
  ScenarioFile,
  CognitivePosture,
  AbstractTopology,
  ReasoningBlueprint,
  StageTelemetry,
} from '../types/prism';
import type { MetricDelta, VaultFolder } from '../types/longitudinal';
import type { MultiRunMatrix } from '../lib/prism/diffEngine';
import type { BenchmarkFinding } from '../types/benchmark';
import {
  BenchmarkReferenceInput,
  GroundedBenchmarksGrid,
} from './BenchmarkComparisonPanel';
import {
  FileText,
  Table,
  Plus,
  ArrowRight,
  RotateCw,
  UploadCloud,
  X,
  Lock,
  Zap,
  Shield,
  FileCode,
  ChevronDown,
  TrendingUp,
  TrendingDown,
  Minus,
  Info,
  Folder,
} from 'lucide-react';
import { KeyIndicatorsGrid } from './KeyIndicatorsGrid';
import { ActionableFocusPlan } from './ActionableFocusPlan';
import { FullReportAccordion } from './FullReportAccordion';
import { FloatingVaultBar } from './FloatingVaultBar';
import { FileEditorModal } from './FileEditorModal';
import { CrossDocPanel } from './CrossDocPanel';
import { AskPrismPanel } from './AskPrismPanel';
import { analyzeCrossDocument } from '../lib/prism/crossDocEngine';
import type { AskPrismMessage } from '../types/askPrism';
import { STARTER_PROMPT_SUGGESTIONS } from '../data/scenarios';

interface RelayWorkspaceProps {
  files: ScenarioFile[];
  activeFileId: string;
  onSelectFile: (fileId: string) => void;
  onUpdateFileContent: (fileId: string, newContent: string) => void;
  onAddCustomFile: (file: ScenarioFile) => void;
  onRemoveFile: (fileId: string) => void;
  posture: CognitivePosture;
  onChangePosture: (posture: CognitivePosture) => void;
  prompt: string;
  onChangePrompt: (newPrompt: string) => void;
  onRunPipeline: () => void;
  isRunning: boolean;
  activeStageIndex: number;
  topology: AbstractTopology | null;
  blueprint: ReasoningBlueprint | null;
  hydratedReport: string;
  telemetry: StageTelemetry[] | null;
  onFollowUpOffline: (customPrompt?: string) => void;
  isOfflineMode: boolean;
  onToggleOffline?: () => void;
  onOpenSafeExport?: () => void;
  metricDeltas?: MetricDelta[];
  multiRunComparison?: MultiRunMatrix | null;
  comparedSessionTitle?: string | null;
  onClearComparison?: () => void;
  onReplanWithTrend?: () => void;
  folders?: VaultFolder[];
  activeSessionFolderId?: string | null;
  onAssignSessionFolder?: (folderId: string | null) => void;
  benchmarkSourceTitle?: string;
  onChangeBenchmarkSourceTitle?: (v: string) => void;
  benchmarkReferenceText?: string;
  onChangeBenchmarkReferenceText?: (v: string) => void;
  benchmarkFindings?: BenchmarkFinding[];
  sessionKey?: number;
  askMessages?: AskPrismMessage[];
  onAskPrism?: (question: string) => void;
  isAskingPrism?: boolean;
}

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_WORKSPACE_BYTES = 25 * 1024 * 1024;

interface SampleBrief {
  id: string;
  label: string;
  fileName: string;
  description: string;
  category: ScenarioFile['category'];
  defaultPrompt: string;
  content: string;
}

const SAMPLE_BRIEFS: SampleBrief[] = [
  {
    id: 'sample_fin_inr',
    label: 'Financial Burn & Margin Audit (₹ INR)',
    fileName: 'Q3_Burn_Margin_Audit_INR.txt',
    description: 'Sample brief • Local RAM only',
    category: 'finance',
    defaultPrompt:
      'Audit monthly burn rate in INR, evaluate gross margin compression, and identify cost cuts to extend runway past 24 months.',
    content: `CONFIDENTIAL INTERNAL FINANCE BRIEF — VELOCE FINTECH PVT. LTD.
Prepared by: Aarav Mehta (CFO) | Email: aarav.mehta@velocefintech.example | Phone: +91-98204-55190
Corporate ID: CIN U72900MH2021PTC361420 | GSTIN: 27AABCV4821M1Z5 | HDFC Treasury Acct: 50200048192044
Period: Q3 FY2026 (Jul–Sep 2026)

1. Cash & Runway Summary:
- Closing Cash Balance: ₹4,85,00,000
- Monthly Gross Burn: ₹62,40,000 (+11.4% QoQ)
- Monthly Recurring Revenue (MRR): ₹35,40,000
- Monthly Net Revenue: ₹38,10,000 (MRR ₹35,40,000 + onboarding ₹2,70,000)
- Monthly Net Burn: ₹24,30,000
- Implied Cash Runway: 19.9 months (Board Minimum Target: 24.0 months)

2. Cost & Margin Breakdown:
- Gross Margin: 58.4% (down 4.7 pts from 63.1% in Q2 FY2026)
- Engineering & Ops Payroll (18 FTEs): ₹36,80,000 / month
- AWS Mumbai GPU & Cloud Spend: ₹14,20,000 / month (+29.0% QoQ)
- GTM & Enterprise Sales: ₹7,90,000 / month
- Office Lease & Compliance Retainer: ₹3,50,000 / month

3. Anomalies & Decision Point:
- Idle Staging Cluster Waste: ₹3,40,000 / month in unscheduled non-prod GPU instances.
- Payment Gateway Overage: ₹1,90,000 / month above contracted MDR tier.
- Runway Recovery Target: Cutting ₹5,30,000 / month (idle staging + MDR renegotiation) lowers Net Burn to ₹19,00,000 / month and extends runway to 25.5 months before ApexNBFC Ltd. (26% of ARR) and Kaveri Capital (18% of ARR) renewals on 2026-11-30.`,
  },
  {
    id: 'sample_clinical_usd',
    label: 'Clinical Lab & Bill Check ($)',
    fileName: 'Patient_Lab_And_Bill_Summary.txt',
    description: 'Sample brief • Local RAM only',
    category: 'health',
    defaultPrompt:
      'Flag out-of-range lab biomarkers, isolate duplicate or inflated charges in the itemized bill, and compute the adjusted balance due.',
    content: `PATIENT CLINICAL LAB & ITEMIZED BILLING SUMMARY
Patient Name: Elena Rostova | DOB: 1978-04-19 | MRN: MRN-884920-CA
Phone: (415) 555-0194 | Insurance Policy: BCBS-PPO-9948210
Facility: Pacific Crest Medical Center | Attending: Dr. Marcus Vance, MD (NPI: 1497820314)
Date of Service: 2026-10-14 | Invoice: PCMC-2026-77412

1. Laboratory Panel Results:
- HbA1c: 6.8% (Reference: <5.7% | Flag: HIGH — exceeds 6.5% diabetic threshold; prior 6.1%)
- Fasting Glucose: 118 mg/dL (Reference: 70–99 mg/dL | Flag: HIGH)
- LDL Cholesterol: 148 mg/dL (Reference: <100 mg/dL | Flag: HIGH)
- HDL Cholesterol: 52 mg/dL (Reference: >45 mg/dL | Normal)
- Triglycerides: 164 mg/dL (Reference: <150 mg/dL | Flag: BORDERLINE HIGH)
- eGFR: 74 mL/min/1.73m2 (Reference: >60 | Normal)
- Vitamin D (25-OH): 21 ng/mL (Reference: 30–100 ng/mL | Flag: LOW)

2. Itemized Billing & Anomaly Check:
- CPT 99214 Outpatient Specialist Consultation: $680.00 (verify against in-network contracted rate)
- CPT 80053 Comprehensive Metabolic Panel: $420.00
- CPT 80061 Lipid Panel: $310.00
- Facility Outpatient Clinic Fee (Line 4, 10:14 AM): $295.00
- Facility Outpatient Clinic Fee (Line 5, Duplicate 10:14 AM): $295.00
- Total Billed: $2,000.00 | Plan Discount: -$960.00 | Insurance Paid: -$400.00
- Patient Responsibility Balance Due: $640.00
- Duplicate Charge Flagged: $295.00 (Line 5 duplicates Line 4)
- Adjusted Patient Balance Post-Dispute: $345.00`,
  },
  {
    id: 'sample_vendor_drift',
    label: 'Vendor Contract Drift (SaaS Terms)',
    fileName: 'SaaS_Renewal_Notice_2026.txt',
    description: 'Sample brief • Local RAM only',
    category: 'legal',
    defaultPrompt:
      'Quantify pricing uplift above the MSA cap, flag term and SLA drift, and draft negotiation counter-points before the notice deadline.',
    content: `VENDOR RENEWAL & AMENDMENT NOTICE — CLOUDPULSE ANALYTICS CORP.
Customer: Northstar Logistics Inc. | Account ID: ACCT-NSL-4419
Primary Contact: Priya Nair (VP Procurement) | Email: priya.nair@northstar-logistics.example
Vendor Rep: Jordan Blake | Email: j.blake@cloudpulse.example | Contract Ref: MSA-2024-882

1. Renewal & Pricing Drift (Effective 2026-12-31):
- Current Annual Subscription (2025–2026): $48,000 / year (12-month term)
- Proposed Renewal Subscription (2026–2028): $61,440 / year (+28.0% uplift)
- Contractual Renewal Cap (MSA Section 4.2): 5.0% max increase ($50,400 / year ceiling)
- Annual Overcharge Above MSA Cap: $11,040 / year ($22,080 excess over 24-month lock-in)
- Term Length Drift: 24 months (extended from 12 months; opt-out grace window removed)
- Cancellation Notice Deadline: 2026-11-01 (60 days prior to 2026-12-31)

2. New Fee, SLA & Liability Clauses:
- Newly Added Data Egress Fee: $0.12 / GB (previously $0 / unlimited; $1,800 / year projected on 15 TB export)
- SLA Uptime Guarantee: 99.5% (downgraded from 99.95%; credit cap reduced to 5% of monthly fee)
- Liability Cap: 1x trailing 12-month fees; broad vendor indemnification carve-out added for third-party subprocessors`,
  },
];

/**
 * Extracts plain text from user-uploaded files natively in browser memory.
 * Zero-dependency parser supporting .txt, .md, .csv, .json, .log, and .pdf streams.
 */
async function extractTextFromFile(file: File): Promise<string> {
  if (file.size > MAX_FILE_BYTES) {
    throw new Error(`"${file.name}" exceeds the 10 MB per-file limit.`);
  }

  const extension = file.name.split('.').pop()?.toLowerCase();

  if (extension === 'pdf') {
    const buffer = await file.arrayBuffer();
    const uint8 = new Uint8Array(buffer);
    const header = new TextDecoder('latin1').decode(uint8.subarray(0, 5));
    if (header !== '%PDF-') {
      throw new Error(`"${file.name}" is not a valid PDF file (missing %PDF- signature).`);
    }

    const rawString = new TextDecoder('latin1').decode(uint8);
    // Extract text from standard PDF text blocks: (text string) Tj
    const matches = rawString.match(/\(([^()]+)\)\s*Tj/g);
    if (matches && matches.length > 0) {
      const extracted = matches
        .map((m) => m.replace(/^\(/, '').replace(/\)\s*Tj$/, '').trim())
        .filter((s) => s.length > 0)
        .join(' ');
      if (extracted.trim().length > 20) {
        return extracted;
      }
    }
    // Fallback: extract printable ASCII/UTF-8 strings
    const printable = rawString.match(/[\x20-\x7E\r\n\t]{4,}/g);
    return printable && printable.length > 0 ? printable.join('\n') : '';
  }

  // Standard text reader for .txt, .md, .csv, .json, .log
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve((e.target?.result as string) || '');
    reader.onerror = reject;
    reader.readAsText(file);
  });
}

export const RelayWorkspace: React.FC<RelayWorkspaceProps> = ({
  files,
  activeFileId,
  onSelectFile,
  onUpdateFileContent,
  onAddCustomFile,
  onRemoveFile,
  posture,
  onChangePosture,
  prompt,
  onChangePrompt,
  onRunPipeline,
  isRunning,
  topology,
  blueprint,
  hydratedReport,
  telemetry,
  onFollowUpOffline,
  onOpenSafeExport,
  metricDeltas = [],
  multiRunComparison = null,
  comparedSessionTitle,
  onClearComparison,
  onReplanWithTrend,
  folders = [],
  activeSessionFolderId = null,
  onAssignSessionFolder,
  benchmarkSourceTitle = '',
  onChangeBenchmarkSourceTitle,
  benchmarkReferenceText = '',
  onChangeBenchmarkReferenceText,
  benchmarkFindings = [],
  sessionKey,
  askMessages = [],
  onAskPrism,
  isAskingPrism = false,
}) => {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [modalFile, setModalFile] = React.useState<ScenarioFile | null>(null);
  const [checkedItemIds, setCheckedItemIds] = React.useState<Record<string, boolean>>({});
  const [isDragging, setIsDragging] = React.useState(false);
  const [isNotesBoxOpen, setIsNotesBoxOpen] = React.useState(false);
  const [pastedNotes, setPastedNotes] = React.useState('');
  const [uploadError, setUploadError] = React.useState<string | null>(null);
  const [showPromptIdeas, setShowPromptIdeas] = React.useState(false);
  const [showBenchmarkInput, setShowBenchmarkInput] = React.useState(
    () => Boolean(benchmarkSourceTitle.trim() || benchmarkReferenceText.trim())
  );
  const [showPrivacyDetails, setShowPrivacyDetails] = React.useState(false);

  React.useEffect(() => {
    setPastedNotes('');
    setCheckedItemIds({});
    setModalFile(null);
    setIsNotesBoxOpen(false);
    setUploadError(null);
    setShowPromptIdeas(false);
    setShowBenchmarkInput(Boolean(benchmarkSourceTitle.trim() || benchmarkReferenceText.trim()));
  }, [sessionKey]);

  const activeFile = files.find((f) => f.id === activeFileId) || files[0];
  const hasResults = Boolean(topology || blueprint || hydratedReport);

  const combinedRawContent = React.useMemo(() => {
    return files
      .map((f) => (files.length > 1 ? `=== FILE: ${f.name} ===\n${f.content.trim()}` : f.content.trim()))
      .join('\n\n');
  }, [files]);

  const getWorkspaceBytes = (items: ScenarioFile[]) => {
    const encoder = new TextEncoder();
    return items.reduce((sum, f) => sum + encoder.encode(f.content).length, 0);
  };

  // Process a selected or dropped file into local memory
  const processAndAddFile = async (
    rawFile: File,
    currentWorkspaceBytes: number
  ): Promise<number> => {
    if (rawFile.size > MAX_FILE_BYTES) {
      setUploadError(`"${rawFile.name}" exceeds the 10 MB per-file limit.`);
      return 0;
    }
    if (currentWorkspaceBytes + rawFile.size > MAX_WORKSPACE_BYTES) {
      setUploadError(`Adding "${rawFile.name}" would exceed the 25 MB total workspace limit.`);
      return 0;
    }

    try {
      const content = await extractTextFromFile(rawFile);
      const isCsv = rawFile.name.endsWith('.csv');
      const isJson = rawFile.name.endsWith('.json');
      const category = isCsv || isJson ? 'finance' : 'legal';

      const bytes = new TextEncoder().encode(content).length;
      const formattedSize =
        bytes > 1024 * 1024
          ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
          : `${Math.max(1, Math.round(bytes / 1024))} KB`;

      const newFile: ScenarioFile = {
        id: `file_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        name: rawFile.name,
        description: `Local document (${formattedSize})`,
        category,
        content: content || '',
      };

      onAddCustomFile(newFile);
      return rawFile.size;
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : `Failed to read "${rawFile.name}".`);
      console.error('Failed to read file:', err);
      return 0;
    }
  };

  const processFileList = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    setUploadError(null);
    let workspaceBytes = getWorkspaceBytes(files);
    for (let i = 0; i < fileList.length; i++) {
      const file = fileList[i];
      if (file) {
        workspaceBytes += await processAndAddFile(file, workspaceBytes);
      }
    }
  };

  const handleNativeFileInput = async (e: React.ChangeEvent<HTMLInputElement>) => {
    await processFileList(e.target.files);
    // Reset file input so re-selecting same file triggers change
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  // Drag and drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    await processFileList(e.dataTransfer.files);
  };

  // Add typed notes as a local file chip
  const handleSaveNotesAsFile = () => {
    if (!pastedNotes.trim()) return;
    const noteId = `note_${Date.now()}`;
    const newFile: ScenarioFile = {
      id: noteId,
      name: `Private_Notes_${files.filter((f) => f.name.startsWith('Private_Notes')).length + 1}.txt`,
      description: 'Direct in-memory private notes',
      category: 'legal',
      content: pastedNotes.trim(),
    };
    onAddCustomFile(newFile);
    setPastedNotes('');
    setIsNotesBoxOpen(false);
  };

  // Load a 1-click sample brief into local RAM without network calls
  const handleLoadSampleBrief = (sample: SampleBrief) => {
    setUploadError(null);
    const existing = files.find((f) => f.id === sample.id);
    if (existing) {
      onSelectFile(existing.id);
    } else {
      onAddCustomFile({
        id: sample.id,
        name: sample.fileName,
        description: sample.description,
        category: sample.category,
        content: sample.content,
      });
      onSelectFile(sample.id);
    }
    if (!prompt.trim()) {
      onChangePrompt(sample.defaultPrompt);
    }
  };

  const crossDocAnalysis = React.useMemo(() => analyzeCrossDocument(files), [files]);

  const handleTogglePlanItem = (id: string) => {
    setCheckedItemIds((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const getFileFormatSize = (content: string) => {
    const bytes = new TextEncoder().encode(content).length;
    if (bytes > 1024 * 1024) {
      return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
    }
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  };

  const getFileIcon = (name: string) => {
    if (name.endsWith('.csv')) return <Table className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" />;
    if (name.endsWith('.json')) return <FileCode className="w-3.5 h-3.5 text-[#1D4ED8] dark:text-blue-400" />;
    return <FileText className="w-3.5 h-3.5 text-[#BE123C] dark:text-rose-400" />;
  };

  // Submit form handler
  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isRunning) return;

    // If user has unsaved notes typed in the notes box, convert to file automatically
    if (pastedNotes.trim() && !files.some((f) => f.content === pastedNotes.trim())) {
      const noteFile: ScenarioFile = {
        id: `note_${Date.now()}`,
        name: 'Pasted_Notes.txt',
        description: 'Direct in-memory private notes',
        category: 'legal',
        content: pastedNotes.trim(),
      };
      onAddCustomFile(noteFile);
      setPastedNotes('');
    }

    onRunPipeline();
  };

  return (
    <main className="w-full max-w-[880px] mx-auto px-4 sm:px-6 pt-7 flex-1 pb-28 sm:pb-36">
      {/* ─── PRIMARY WORKSPACE CONTROL CARD ─────────────────────────────────── */}
      <section
        data-tutorial-anchor="tutorial-workspace-input"
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`bg-white dark:bg-slate-900 rounded-2xl p-4 sm:p-5 border transition-all ${
          isDragging
            ? 'border-[#15803D] ring-2 ring-[#15803D]/10 bg-[#FAFBF9] dark:border-emerald-500 dark:ring-emerald-500/20 dark:bg-slate-800/70'
            : 'border-[#E6E5E0] dark:border-slate-800 shadow-[0_1px_2px_0_rgba(24,24,27,0.03)]'
        } mb-6`}
      >
        {/* Upper Strip: File Management Chips & Privacy Posture Selector */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#F0EFEA] dark:border-slate-800">
          {/* File Chips & Upload Trigger */}
          <div className="flex items-center flex-wrap gap-2">
            {files.map((file) => (
              <div
                key={file.id}
                className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#F7F7F5] dark:bg-slate-800/70 border border-[#E6E5E0] dark:border-slate-700 hover:border-zinc-300 dark:hover:border-slate-600 text-[#18181B] dark:text-slate-100 text-xs transition-colors"
              >
                <button
                  type="button"
                  onClick={() => {
                    onSelectFile(file.id);
                    setModalFile(file);
                  }}
                  className="flex items-center gap-1.5 cursor-pointer"
                  title="Click to view & edit raw confidential document in browser memory"
                >
                  {getFileIcon(file.name)}
                  <span className="font-medium max-w-[130px] truncate">{file.name}</span>
                  <span className="text-[#6B7280] dark:text-slate-400 font-normal text-[11px]">
                    {getFileFormatSize(file.content)}
                  </span>
                </button>

                {/* Remove File Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onRemoveFile(file.id);
                  }}
                  className="text-[#9CA3AF] hover:text-[#BE123C] dark:text-slate-400 dark:hover:text-red-400 p-0.5 rounded transition-colors cursor-pointer"
                  title="Remove this file"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}

            {/* Hidden native file input */}
            <input
              id="prism-workspace-file-input"
              name="workspaceFiles"
              type="file"
              ref={fileInputRef}
              onChange={handleNativeFileInput}
              multiple
              accept=".txt,.md,.csv,.json,.log,.pdf"
              className="hidden"
            />

            {/* Add File Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-dashed border-[#D4D4D8] dark:border-slate-700 text-[#4B5563] dark:text-slate-300 hover:text-[#18181B] dark:hover:text-slate-100 hover:border-[#A1A1AA] dark:hover:border-slate-500 text-xs transition-colors cursor-pointer"
              title="Upload local files (.txt, .md, .csv, .json, .log, .pdf)"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add File</span>
            </button>

            {/* Toggle Direct Notes Textarea */}
            <button
              type="button"
              onClick={() => setIsNotesBoxOpen((prev) => !prev)}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs transition-colors cursor-pointer ${
                isNotesBoxOpen
                  ? 'bg-[#EFEFEA] text-[#18181B] border border-[#E6E5E0] font-medium dark:bg-slate-800 dark:text-slate-100 dark:border-slate-700'
                  : 'text-[#4B5563] hover:text-[#18181B] border border-transparent dark:text-slate-300 dark:hover:text-slate-100'
              }`}
              title="Type or paste confidential text directly without saving a file"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Paste Notes</span>
              <ChevronDown className={`w-3 h-3 transition-transform ${isNotesBoxOpen ? 'rotate-180' : ''}`} />
            </button>
          </div>

          {/* Privacy Compute Posture Segmented Control */}
          <div
            data-tutorial-anchor="tutorial-execution-modes"
            className="flex flex-col items-start sm:items-end gap-1 shrink-0"
          >
            <div className="inline-flex items-center bg-[#EFEFEA] dark:bg-slate-950 p-0.5 rounded-lg border border-transparent dark:border-slate-800">
              <button
                type="button"
                onClick={() => onChangePosture('vault')}
                className={`px-2.5 py-1 rounded-[6px] text-xs transition-all flex items-center gap-1 cursor-pointer ${
                  posture === 'vault'
                    ? 'font-medium bg-white text-[#15803D] shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-[#E6E5E0] dark:bg-slate-800 dark:text-emerald-400 dark:border-slate-700'
                    : 'text-[#4B5563] hover:text-[#18181B] dark:text-slate-400 dark:hover:text-slate-200'
                }`}
                title="Stage 1 & 2 & 3 run entirely on-device (Zero network calls)"
              >
                {posture === 'vault' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#15803D] dark:bg-emerald-400" />
                )}
                <span>Local Only</span>
              </button>

              <button
                type="button"
                onClick={() => onChangePosture('balanced')}
                className={`px-2.5 py-1 rounded-[6px] text-xs transition-all flex items-center gap-1 cursor-pointer ${
                  posture === 'balanced'
                    ? 'font-medium bg-white text-[#15803D] shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-[#E6E5E0] dark:bg-slate-800 dark:text-emerald-400 dark:border-slate-700'
                    : 'text-[#4B5563] hover:text-[#18181B] dark:text-slate-400 dark:hover:text-slate-200'
                }`}
                title="Blind cloud blueprint generation with automatic offline cache fallback"
              >
                {posture === 'balanced' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#15803D] dark:bg-emerald-400" />
                )}
                <span>Smart Hybrid</span>
              </button>

              <button
                type="button"
                onClick={() => onChangePosture('frontier')}
                className={`px-2.5 py-1 rounded-[6px] text-xs transition-all flex items-center gap-1 cursor-pointer ${
                  posture === 'frontier'
                    ? 'font-medium bg-white text-[#15803D] shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-[#E6E5E0] dark:bg-slate-800 dark:text-emerald-400 dark:border-slate-700'
                    : 'text-[#4B5563] hover:text-[#18181B] dark:text-slate-400 dark:hover:text-slate-200'
                }`}
                title="Frontier Cloud reasoning over abstract topology"
              >
                {posture === 'frontier' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#15803D] dark:bg-emerald-400" />
                )}
                <span>Deep Analysis</span>
              </button>
            </div>
            <p className="text-[11px] text-[#6B7280] dark:text-slate-400 leading-tight sm:text-right">
              <span className="font-medium text-[#18181B] dark:text-slate-200">Gemini Nano</span> on-device ·{' '}
              <span className="font-medium text-[#15803D] dark:text-emerald-400">Anonymized Cloud</span> fallback (0 bytes PII)
            </p>
          </div>
        </div>

        {/* Expandable Direct Notes Box */}
        {isNotesBoxOpen && (
          <div className="pt-3 pb-1 border-b border-[#F0EFEA] dark:border-slate-800 animate-in fade-in duration-150">
            <div className="relative">
              <textarea
                id="prism-pasted-notes"
                name="pastedNotes"
                value={pastedNotes}
                onChange={(e) => setPastedNotes(e.target.value)}
                placeholder="Paste confidential notes, raw logs, medical values, contracts, or financial numbers here..."
                rows={4}
                className="w-full p-3 bg-[#F7F7F5] dark:bg-slate-950 rounded-xl border border-[#E6E5E0] dark:border-slate-700 text-xs text-[#18181B] dark:text-slate-100 placeholder:text-[#9CA3AF] dark:placeholder:text-slate-500 focus:outline-none focus:border-[#18181B] dark:focus:border-emerald-500 focus:ring-2 focus:ring-[#18181B]/5 dark:focus:ring-emerald-500/20 transition-all font-mono leading-relaxed"
              />
              <div className="flex items-center justify-between mt-2">
                <span className="text-[11px] text-[#6B7280] dark:text-slate-400">
                  {pastedNotes.trim().length > 0
                    ? `${pastedNotes.trim().length} characters in local memory`
                    : 'Notes remain strictly in browser RAM.'}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPastedNotes('');
                      setIsNotesBoxOpen(false);
                    }}
                    className="px-2.5 py-1 text-xs text-[#71717A] dark:text-slate-400 hover:text-[#18181B] dark:hover:text-slate-100 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={!pastedNotes.trim()}
                    onClick={handleSaveNotesAsFile}
                    className="px-3 py-1 rounded-lg bg-[#18181B] dark:bg-emerald-600 text-white text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[#27272A] dark:hover:bg-emerald-500 transition-colors cursor-pointer"
                  >
                    Save as File Chip
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Lower Strip: 1-Click Sample Briefs & Modern AI Prompt Bar */}
        <div className="pt-3">
          {/* 3 Compact 1-Click Sample Briefs */}
          <div className="mb-2.5 flex items-center flex-wrap gap-1.5">
            <span className="text-[11px] font-medium text-[#6B7280] dark:text-slate-400 mr-0.5">Try Sample:</span>
            {SAMPLE_BRIEFS.map((sample) => {
              const isLoaded = files.some((f) => f.id === sample.id);
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handleLoadSampleBrief(sample)}
                  className={`px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                    isLoaded
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D] dark:bg-emerald-950/50 dark:border-emerald-800/70 dark:text-emerald-400'
                      : 'bg-[#F7F7F5] hover:bg-[#EFEFEA] border-[#E6E5E0] text-[#18181B] dark:bg-slate-800/70 dark:hover:bg-slate-800 dark:border-slate-700 dark:text-slate-200'
                  }`}
                  title={`Load ${sample.fileName} into local browser memory`}
                >
                  {sample.label}
                </button>
              );
            })}
          </div>

          {uploadError && (
            <div
              role="alert"
              className="mb-2.5 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#FFF1F2] border border-[#FECDD3] text-xs text-[#BE123C] dark:bg-red-950/50 dark:border-red-800/70 dark:text-red-400"
            >
              <span>{uploadError}</span>
              <button
                type="button"
                onClick={() => setUploadError(null)}
                className="p-0.5 rounded hover:bg-[#FFE4E6] dark:hover:bg-red-900/50 transition-colors cursor-pointer"
                aria-label="Dismiss upload error"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <form className="flex items-center gap-2" onSubmit={handleFormSubmit}>
            <div className="relative flex-1 flex items-center">
              {/* Attachment Icon Button */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="absolute left-2.5 text-[#71717A] dark:text-slate-400 hover:text-[#18181B] dark:hover:text-slate-100 transition-colors p-1 rounded-md hover:bg-[#EFEFEA] dark:hover:bg-slate-800 cursor-pointer"
                title="Attach files (.txt, .md, .csv, .json, .log, .pdf)"
              >
                <Plus className="w-4 h-4" />
              </button>

              <input
                id="prism-workspace-goal-input"
                name="workspaceGoal"
                type="text"
                value={prompt}
                onChange={(e) => onChangePrompt(e.target.value)}
                placeholder="What should PRISM formulate or extract from your private data?"
                className="w-full pl-10 pr-3 py-2.5 bg-[#F7F7F5] dark:bg-slate-950 rounded-xl border border-[#E6E5E0] dark:border-slate-700 text-xs text-[#18181B] dark:text-slate-100 placeholder:text-[#9CA3AF] dark:placeholder:text-slate-500 focus:outline-none focus:border-[#18181B] dark:focus:border-emerald-500 focus:ring-2 focus:ring-[#18181B]/5 dark:focus:ring-emerald-500/20 transition-all"
              />
            </div>

            <button
              type="submit"
              disabled={isRunning || (files.length === 0 && !pastedNotes.trim())}
              className={`px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 active:scale-[0.98] transition-transform whitespace-nowrap shadow-sm cursor-pointer ${
                isRunning
                  ? 'bg-[#E4E4DF] text-[#6B7280] dark:bg-slate-800 dark:text-slate-400 cursor-not-allowed'
                  : files.length === 0 && !pastedNotes.trim()
                  ? 'bg-[#E4E4DF] text-[#A1A1AA] dark:bg-slate-800 dark:text-slate-500 cursor-not-allowed'
                  : 'bg-[#18181B] hover:bg-[#27272A] text-white dark:bg-emerald-600 dark:hover:bg-emerald-500'
              }`}
            >
              {isRunning ? (
                <>
                  <RotateCw className="w-3.5 h-3.5 animate-spin text-[#15803D] dark:text-emerald-400" />
                  <span>Analyzing Privately...</span>
                </>
              ) : (
                <>
                  <span>Analyze Privately</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>

          {/* Compact Secondary Toolbar: Prompt Ideas + Optional Benchmark Reference */}
          <div className="mt-2.5 pt-2.5 border-t border-[#F0EFEA] dark:border-slate-800 space-y-2">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                {!prompt && (
                  <button
                    type="button"
                    onClick={() => setShowPromptIdeas((prev) => !prev)}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium transition-colors cursor-pointer ${
                      showPromptIdeas
                        ? 'bg-[#EFEFEA] text-[#18181B] dark:bg-slate-800 dark:text-slate-100'
                        : 'text-[#6B7280] hover:text-[#18181B] hover:bg-[#F7F7F5] dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span>Prompt ideas</span>
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${showPromptIdeas ? 'rotate-180' : ''}`}
                    />
                  </button>
                )}
              </div>

              {onChangeBenchmarkSourceTitle && onChangeBenchmarkReferenceText && (
                <div data-tutorial-anchor="tutorial-grounded-benchmarks">
                  <button
                    type="button"
                    onClick={() => setShowBenchmarkInput((prev) => !prev)}
                    aria-expanded={showBenchmarkInput}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer ${
                      showBenchmarkInput || benchmarkSourceTitle.trim() || benchmarkReferenceText.trim()
                        ? 'bg-[#F7F7F5] border-[#D4D4D8] text-[#18181B] dark:bg-slate-800 dark:border-slate-600 dark:text-slate-100'
                        : 'bg-white border-[#E6E5E0] text-[#6B7280] hover:text-[#18181B] hover:bg-[#F7F7F5] dark:bg-slate-900 dark:border-slate-700 dark:text-slate-300 dark:hover:text-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span>Benchmark &amp; Reference</span>
                    {(benchmarkSourceTitle.trim() || benchmarkReferenceText.trim()) && (
                      <span className="inline-flex items-center gap-1 px-1.5 py-0.2 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[10px] text-[#15803D] dark:bg-emerald-950/50 dark:border-emerald-800/70 dark:text-emerald-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-[#15803D] dark:bg-emerald-400" />
                        Attached
                      </span>
                    )}
                    <ChevronDown
                      className={`w-3 h-3 transition-transform ${showBenchmarkInput ? 'rotate-180' : ''}`}
                    />
                  </button>
                </div>
              )}
            </div>

            {!prompt && showPromptIdeas && (
              <div className="flex items-center flex-wrap gap-1.5 animate-in fade-in duration-150">
                {STARTER_PROMPT_SUGGESTIONS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onChangePrompt(item.prompt)}
                    className="px-2 py-0.5 rounded-md bg-[#F7F7F5] hover:bg-[#EFEFEA] border border-[#E6E5E0] text-[11px] text-[#4B5563] hover:text-[#18181B] dark:bg-slate-800/70 dark:hover:bg-slate-800 dark:border-slate-700 dark:text-slate-300 dark:hover:text-slate-100 transition-colors cursor-pointer"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            )}

            {onChangeBenchmarkSourceTitle && onChangeBenchmarkReferenceText && showBenchmarkInput && (
              <div className="animate-in fade-in duration-150">
                <BenchmarkReferenceInput
                  sourceTitle={benchmarkSourceTitle}
                  onChangeSourceTitle={onChangeBenchmarkSourceTitle}
                  referenceText={benchmarkReferenceText}
                  onChangeReferenceText={onChangeBenchmarkReferenceText}
                />
              </div>
            )}
          </div>
        </div>
      </section>

      {/* ─── INITIAL CALM EMPTY STATE (Compact privacy & drop hint when no results yet) ─ */}
      {!hasResults && !isRunning && !comparedSessionTitle && (
        <div className="bg-white dark:bg-slate-900 rounded-2xl px-5 py-4 border border-[#E6E5E0] dark:border-slate-800 shadow-[0_1px_2px_0_rgba(24,24,27,0.03)] animate-in fade-in duration-300">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#F7F7F5] dark:bg-slate-800/70 border border-[#E6E5E0] dark:border-slate-700 flex items-center justify-center text-[#15803D] dark:text-emerald-400 shrink-0">
                <UploadCloud className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2 className="text-xs font-semibold text-[#18181B] dark:text-slate-100 tracking-tight">
                  {files.length === 0
                    ? 'Drop a document, paste notes, or pick a sample above'
                    : `${files.length} ${files.length === 1 ? 'file' : 'files'} loaded in private memory`}
                </h2>
                <p className="text-[11px] text-[#6B7280] dark:text-slate-400 truncate">
                  {files.length === 0
                    ? 'Supports .pdf, .csv, .txt, .json, and .log in browser memory with zero raw upload.'
                    : 'Pick a mode above, confirm your question, and click Analyze Privately.'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowPrivacyDetails((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F7F7F5] hover:bg-[#EFEFEA] border border-[#E6E5E0] text-[11px] font-medium text-[#4B5563] hover:text-[#18181B] dark:bg-slate-800/70 dark:hover:bg-slate-800 dark:border-slate-700 dark:text-slate-300 dark:hover:text-slate-100 transition-colors cursor-pointer shrink-0 self-start sm:self-center"
            >
              <Shield className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" />
              <span>How PRISM protects your data</span>
              <ChevronDown
                className={`w-3 h-3 transition-transform ${showPrivacyDetails ? 'rotate-180' : ''}`}
              />
            </button>
          </div>

          {showPrivacyDetails && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3.5 pt-3.5 border-t border-[#F0EFEA] dark:border-slate-800 text-left animate-in fade-in duration-150">
              <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-slate-800/70 border border-[#E6E5E0] dark:border-slate-700">
                <div className="flex items-center gap-1.5 text-[#15803D] dark:text-emerald-400 font-semibold text-xs mb-1">
                  <Lock className="w-3.5 h-3.5" />
                  <span>0 Bytes Raw Leak</span>
                </div>
                <p className="text-[11px] text-[#6B7280] dark:text-slate-400 leading-snug">
                  Raw PII, names, and numbers never leave local device memory.
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-slate-800/70 border border-[#E6E5E0] dark:border-slate-700">
                <div className="flex items-center gap-1.5 text-[#1D4ED8] dark:text-blue-400 font-semibold text-xs mb-1">
                  <Zap className="w-3.5 h-3.5" />
                  <span>Elastic Hybrid AI</span>
                </div>
                <p className="text-[11px] text-[#6B7280] dark:text-slate-400 leading-snug">
                  Uses on-device Gemini Nano when supported, or anonymized Cloud Gemini (0 bytes raw PII).
                </p>
              </div>

              <div className="p-3 rounded-xl bg-[#F7F7F5] dark:bg-slate-800/70 border border-[#E6E5E0] dark:border-slate-700">
                <div className="flex items-center gap-1.5 text-[#B45309] dark:text-amber-400 font-semibold text-xs mb-1">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Air-Gap Ready</span>
                </div>
                <p className="text-[11px] text-[#6B7280] dark:text-slate-400 leading-snug">
                  Cached reasoning blueprints execute completely offline in &lt;100ms.
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── DYNAMIC OUTPUT RENDERING (Only rendered after analysis, comparison, or when running) ─ */}
      {(hasResults || isRunning || Boolean(comparedSessionTitle)) && (
        <div className="animate-in fade-in slide-in-from-bottom-2 duration-300 space-y-7">
          {/* Save to Folder Pill (Shown on completed runs) */}
          {!isRunning && hasResults && onAssignSessionFolder && (
            <div className="flex items-center justify-end gap-2">
              <label
                htmlFor="workspace-save-folder"
                className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#6B7280] dark:text-slate-400"
              >
                <Folder className="w-3.5 h-3.5 text-[#15803D] dark:text-emerald-400" />
                <span>Save to Folder:</span>
              </label>
              <select
                id="workspace-save-folder"
                value={activeSessionFolderId || ''}
                onChange={(e) => onAssignSessionFolder(e.target.value || null)}
                className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-[#E6E5E0] dark:border-slate-700 text-xs font-medium text-[#18181B] dark:text-slate-100 focus:outline-none focus:border-[#15803D] dark:focus:border-emerald-500 cursor-pointer"
              >
                <option value="">Unfiled</option>
                {folders.map((folder) => (
                  <option key={folder.id} value={folder.id}>
                    {folder.name}
                  </option>
                ))}
              </select>
            </div>
          )}
          {/* AI Execution Transparency Notice (when Local AI or Cloud AI was not used) */}
          {!isRunning && telemetry && (telemetry[0]?.fallbackUsed || telemetry[2]?.fallbackUsed || telemetry[1]?.inferenceSource !== 'IN_CLOUD') && (
            <div className="rounded-xl bg-[#FFFBEB] border border-[#FDE68A] dark:bg-amber-950/50 dark:border-amber-800/70 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#92400E] dark:text-amber-300">
              <div className="flex items-center gap-2">
                <Info className="w-4 h-4 text-[#B45309] dark:text-amber-400 shrink-0" />
                <span>
                  {(telemetry[0]?.fallbackUsed || telemetry[2]?.fallbackUsed) && (
                    <span>
                      <strong>Local AI (Gemini Nano) was not used</strong> (deterministic on-device fallback ran).{' '}
                    </span>
                  )}
                  {telemetry[1]?.inferenceSource !== 'IN_CLOUD' && (
                    <span>
                      <strong>Cloud AI was not used</strong> (Stage 2 served{' '}
                      {telemetry[1]?.cacheStatus === 'hit' ? 'from local cache' : 'on-device'}).
                    </span>
                  )}
                </span>
              </div>
              <span className="font-mono text-[10px] uppercase tracking-wider text-[#B45309] dark:text-amber-400">
                Transparent Mode
              </span>
            </div>
          )}

          {/* Longitudinal Delta Strip (when comparing against a past VaultSession) */}
          {comparedSessionTitle && (
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-4 border border-[#E6E5E0] dark:border-slate-800 shadow-[0_1px_2px_0_rgba(24,24,27,0.03)] space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] border border-[#A7F3D0] text-[#15803D] dark:bg-emerald-950/50 dark:border-emerald-800/70 dark:text-emerald-400 text-[10px] font-mono font-semibold">
                    LONGITUDINAL DIFF
                  </span>
                  <span className="text-xs font-medium text-[#18181B] dark:text-slate-100">
                    Compared against <span className="font-semibold">{comparedSessionTitle}</span>
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {onReplanWithTrend && metricDeltas.length > 0 && (
                    <button
                      type="button"
                      onClick={onReplanWithTrend}
                      disabled={isRunning}
                      className="px-2.5 py-1 rounded-lg bg-[#18181B] hover:bg-[#27272A] dark:bg-emerald-600 dark:hover:bg-emerald-500 text-white text-[11px] font-medium transition-colors cursor-pointer disabled:opacity-40"
                    >
                      Adapt Plan to Trend
                    </button>
                  )}
                  {onClearComparison && (
                    <button
                      type="button"
                      onClick={onClearComparison}
                      className="p-1 rounded-lg text-[#71717A] dark:text-slate-400 hover:text-[#18181B] dark:hover:text-slate-100 hover:bg-[#F4F4F5] dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      title="Dismiss comparison"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {multiRunComparison && multiRunComparison.rows.length > 0 && (
                <div className="overflow-x-auto rounded-xl border border-[#E6E5E0] dark:border-slate-800">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F7F7F5] dark:bg-slate-800/70 border-b border-[#E6E5E0] dark:border-slate-800 text-[#4B5563] dark:text-slate-300">
                        <th className="py-2 px-3 font-semibold whitespace-nowrap">Metric</th>
                        {multiRunComparison.runs.map((r, idx) => (
                          <th key={r.id} className="py-2 px-3 font-semibold whitespace-nowrap">
                            <span className="text-[10px] text-[#6B7280] dark:text-slate-400 mr-1">#{idx + 1}</span>
                            {r.title.length > 18 ? `${r.title.slice(0, 18)}…` : r.title}
                          </th>
                        ))}
                        <th className="py-2 px-3 font-semibold whitespace-nowrap">Net Change</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F0EFEA] dark:divide-slate-800">
                      {multiRunComparison.rows.map((row) => {
                        const d = row.netDelta;
                        const sign = d && d.percentChange > 0 ? '+' : '';
                        const deltaColor = !d
                          ? 'text-[#6B7280] dark:text-slate-400'
                          : d.direction === 'IMPROVED'
                            ? 'text-[#15803D] dark:text-emerald-400 font-semibold'
                            : d.direction === 'WORSENED'
                              ? 'text-[#BE123C] dark:text-red-400 font-semibold'
                              : 'text-[#4B5563] dark:text-slate-300';
                        return (
                          <tr key={row.name} className="bg-white dark:bg-slate-900 hover:bg-[#F7F7F5]/50 dark:hover:bg-slate-800/40">
                            <td className="py-2 px-3 font-medium text-[#18181B] dark:text-slate-100 whitespace-nowrap">
                              {row.name}
                            </td>
                            {row.values.map((val, idx) => (
                              <td
                                key={`${row.name}_${idx}`}
                                className="py-2 px-3 font-mono tabular-nums text-[#18181B] dark:text-slate-200 whitespace-nowrap"
                              >
                                {val ?? '—'}
                              </td>
                            ))}
                            <td className={`py-2 px-3 font-mono tabular-nums whitespace-nowrap ${deltaColor}`}>
                              {d ? `${sign}${d.percentChange}% (${d.direction})` : '—'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {metricDeltas.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {metricDeltas.map((d) => {
                    const isImproved = d.direction === 'IMPROVED';
                    const isWorsened = d.direction === 'WORSENED';
                    const badgeClass = isImproved
                      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#15803D] dark:bg-emerald-950/50 dark:border-emerald-800/70 dark:text-emerald-400'
                      : isWorsened
                      ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C] dark:bg-red-950/50 dark:border-red-800/70 dark:text-red-400'
                      : 'bg-[#F7F7F5] border-[#E6E5E0] text-[#4B5563] dark:bg-slate-800/70 dark:border-slate-700 dark:text-slate-300';
                    const sign = d.percentChange > 0 ? '+' : '';
                    return (
                      <div
                        key={d.metricName}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-mono tabular-nums ${badgeClass}`}
                      >
                        {isImproved ? (
                          <TrendingUp className="w-3.5 h-3.5" />
                        ) : isWorsened ? (
                          <TrendingDown className="w-3.5 h-3.5" />
                        ) : (
                          <Minus className="w-3.5 h-3.5" />
                        )}
                        <span className="font-sans font-semibold text-[#18181B] dark:text-slate-100">{d.metricName}:</span>
                        <span>
                          {d.previousDisplay} → {d.currentDisplay} ({sign}
                          {d.percentChange}%)
                        </span>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="text-xs text-[#6B7280] dark:text-slate-400">
                  No overlapping numeric metric names found between the selected snapshot and the current run.
                </p>
              )}
            </div>
          )}

          {/* Section: Cross-Document Intelligence (when 2+ files are attached) */}
          <CrossDocPanel analysis={crossDocAnalysis} />

          {/* Section: Key Indicators Bento Cards */}
          <KeyIndicatorsGrid
            rawContent={combinedRawContent || activeFile?.content}
            hydratedReport={hydratedReport}
            topology={topology}
            stage3Telemetry={telemetry?.[2]}
            telemetry={telemetry}
            isRunning={isRunning}
          />

          {/* Section: Grounded Blind Cohort Benchmarks */}
          <GroundedBenchmarksGrid
            findings={benchmarkFindings}
            isRunning={isRunning && (benchmarkFindings.length > 0 || Boolean(benchmarkReferenceText.trim()))}
          />

          {/* Section: Actionable Focus Plan (Things 3 Checklist) */}
          <ActionableFocusPlan
            blueprint={blueprint}
            hydratedReport={hydratedReport}
            checkedItemIds={checkedItemIds}
            onToggleItem={handleTogglePlanItem}
            isRunning={isRunning}
          />

          {/* Section: Ask PRISM Conversational Workspace */}
          {onAskPrism && Boolean(hydratedReport.trim()) && (
            <AskPrismPanel
              messages={askMessages}
              onAsk={onAskPrism}
              isAsking={isAskingPrism}
              disabled={isRunning}
            />
          )}

          {/* Section: Expandable Detailed Grounded Synthesis */}
          <FullReportAccordion
            hydratedReport={hydratedReport}
            isRunning={isRunning}
            onOpenSafeExport={onOpenSafeExport}
          />

          {/* Floating Bottom Vault Bar for Offline Follow-Ups */}
          <FloatingVaultBar
            onFollowUpOffline={onFollowUpOffline}
            isRunning={isRunning}
          />
        </div>
      )}

      {/* File Editor Modal */}
      <FileEditorModal
        isOpen={Boolean(modalFile)}
        file={modalFile}
        onClose={() => setModalFile(null)}
        onSaveContent={(fileId, newContent) => {
          onUpdateFileContent(fileId, newContent);
          setModalFile(null);
        }}
      />
    </main>
  );
};

export default RelayWorkspace;
