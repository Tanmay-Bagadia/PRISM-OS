import type { CognitivePosture, ScenarioFile } from '../types/prism';

export const PRISM_THEME = {
  emerald: '#15803D',
  emeraldLight: '#DCFCE7',
  emeraldTint: '#F0FDF4',
  emeraldBright: '#16A34A',
  slate900: '#0F172A',
  slate700: '#334155',
  slate600: '#475569',
  slate400: '#94A3B8',
  slate200: '#E2E8F0',
  slate100: '#F1F5F9',
  bg: '#F8FAFC',
  card: '#FFFFFF',
  amber: '#B45309',
  amberBg: '#FEF3C7',
  red: '#B91C1C',
  redBg: '#FEE2E2',
} as const;

export type ExecutionModeOption = 'local' | 'hybrid' | 'deep' | 'offline';

export function postureFromExecutionMode(mode: ExecutionModeOption): CognitivePosture {
  if (mode === 'local' || mode === 'offline') return 'vault';
  if (mode === 'deep') return 'frontier';
  return 'balanced';
}

export interface SampleBrief {
  id: string;
  badge: string;
  title: string;
  category: 'finance' | 'health' | 'legal';
  prompt: string;
  file: ScenarioFile;
}

export const SAMPLE_BRIEFS: SampleBrief[] = [
  {
    id: 'sample-finance-inr',
    badge: 'Financial (₹)',
    title: 'Q3 Runway & Burn Audit',
    category: 'finance',
    prompt:
      'Audit our Q3 burn rate, cash runway, and vendor concentration risks, and recommend immediate cost levers.',
    file: {
      id: 'file-sample-finance',
      name: 'Q3_Runway_Burn_Audit.txt',
      description: 'Internal treasury ledger with INR cash balances and vendor payouts',
      category: 'finance',
      content: [
        'CONFIDENTIAL TREASURY BRIEF — Acme FinTech Pvt Ltd (GSTIN: 27AABCA1234F1Z5)',
        'CFO Contact: Priya Nair (priya.nair@acmefintech.in)',
        'Cash Reserve (HDFC Corp #8841): ₹3,80,00,000 (₹3.80 Cr)',
        'Monthly Gross Burn: ₹42,50,000 (₹42.5L)',
        'Monthly Recurring Revenue: ₹16,20,000 (₹16.2L)',
        'Net Monthly Burn: ₹26,30,000 (₹26.3L)',
        'Implied Cash Runway: 14.4 months',
        'Top Cloud Vendor (StratCloud India): ₹9,40,000/mo (22% of burn)',
        'Contracted Enterprise Pipeline: ₹1,15,00,000 closing Q4',
      ].join('\n'),
    },
  },
  {
    id: 'sample-clinical-usd',
    badge: 'Clinical ($)',
    title: 'Metabolic Lab & Rx Review',
    category: 'health',
    prompt:
      'Summarize metabolic risk trends, medication cost burden, and prioritized follow-up questions for my next physician visit.',
    file: {
      id: 'file-sample-clinical',
      name: 'Metabolic_Lab_Rx_2026.txt',
      description: 'Patient lab panel and pharmacy out-of-pocket summary',
      category: 'health',
      content: [
        'PATIENT SUMMARY — Jane Doe (DOB: 1984-05-14, MRN: #449102)',
        'Attending Physician: Dr. Rajesh Patel, MD (NPI: 1928374650)',
        'HbA1c: 6.4% (down from 6.9% in Q1)',
        'Fasting Glucose: 108 mg/dL',
        'LDL Cholesterol: 118 mg/dL (target < 100 mg/dL)',
        'eGFR: 92 mL/min/1.73m2',
        'Monthly Rx Copay (GLP-1 + Statin): $240/month',
        'Annual Out-of-Pocket Spend YTD: $1,420 ($2,880 projected)',
      ].join('\n'),
    },
  },
  {
    id: 'sample-saas-legal',
    badge: 'SaaS Contract',
    title: 'Enterprise MSA & Liability Review',
    category: 'legal',
    prompt:
      'Flag asymmetric liability caps, auto-renewal traps, and data residency gaps in this vendor MSA.',
    file: {
      id: 'file-sample-legal',
      name: 'Apex_Enterprise_MSA_Draft.md',
      description: 'Vendor Master Services Agreement redline summary',
      category: 'legal',
      content: [
        'MASTER SERVICES AGREEMENT — Apex Cloud Inc. & Meridian Logistics Corp.',
        'Legal Counsel: Marcus Vance (mvance@meridian.io)',
        'Annual Contract Value (ACV): $180,000 / year (36-month lock-in)',
        'Auto-Renewal Notice Window: 90 days prior to term expiry',
        'Vendor Liability Cap: Limited to 3 months of fees ($45,000)',
        'Customer Indemnification: Uncapped for third-party IP claims',
        'Data Residency: US-East default; EU/India local pinning requires $24,000/yr add-on',
        'SLA Uptime Commitment: 99.5% with 5% service credit cap',
      ].join('\n'),
    },
  },
];
