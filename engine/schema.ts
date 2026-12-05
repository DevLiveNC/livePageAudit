import { SCHEMA_VERSION } from "./constants.js";

export type Severity = "critical" | "high" | "medium" | "low" | "info";
export type Category = "performance" | "accessibility" | "seo" | "visual" | "links";
export type Device = "mobile" | "desktop";

export interface ViewportConfig {
  width: number;
  height: number;
  deviceScaleFactor: number;
  isMobile: boolean;
  name: string;
}

export interface ScanConditions {
  url: string;
  viewports: Record<Device, ViewportConfig>;
  lighthouseVersion: string;
  axeVersion: string;
  engineVersion: string;
  timeouts: Record<string, number>;
  generatedAt: string;
}

export interface BoundingBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Finding {
  id: string;
  ruleId: string;
  title: string;
  description: string;
  category: Category;
  severity: Severity;
  device: Device;
  viewport: { width: number; height: number };
  selector?: string;
  elementId?: string;
  boundingBox?: BoundingBox;
  recommendation: string;
  helpUrl?: string;
  urlPath: string;
  evidence?: string;
}

export interface DeviceScan {
  device: Device;
  viewport: ViewportConfig;
  screenshot: {
    dataUrl: string;
    width: number;
    height: number;
  } | null;
  scores: {
    performance: number | null;
    accessibility: number | null;
    bestPractices: number | null;
    seo: number | null;
  } | null;
  errors: {
    lighthouse?: string;
    axe?: string;
    overflow?: string;
    links?: string;
    screenshot?: string;
  };
  stats: {
    loadTimeMs?: number;
    domNodes?: number;
  };
}

export interface ReportMeta {
  schemaVersion: typeof SCHEMA_VERSION;
  generatedAt: string;
  engineVersion: string;
  conditions: ScanConditions;
}

export interface Report {
  meta: ReportMeta;
  requestedUrl: string;
  finalUrl: string;
  scans: DeviceScan[];
  findings: Finding[];
}

export function isReport(v: any): v is Report {
  return (
    v &&
    typeof v === "object" &&
    v.meta &&
    v.meta.schemaVersion === SCHEMA_VERSION &&
    typeof v.requestedUrl === "string" &&
    Array.isArray(v.scans) &&
    Array.isArray(v.findings)
  );
}
