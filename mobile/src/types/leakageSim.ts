export type LeakageRiskLevel = 'LOW' | 'MODERATE' | 'HIGH';

export interface LeakageProbeResult {
  id: string;
  attackVector: string;
  targetField: string;
  risk: LeakageRiskLevel;
  finding: string;
  mitigation: string;
}

export interface LeakageSimulationReport {
  overallRisk: LeakageRiskLevel;
  score: number; // 0 (lowest leakage risk) to 100 (highest leakage risk)
  reidentificationRiskNote: string;
  probes: LeakageProbeResult[];
  topologyBytes: number;
  entityCount: number;
}
