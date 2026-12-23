import type {
  CourseCategoryTab,
  CourseSnapshot,
  SchemaProbeReport,
  Stage2FetchResult,
  Stage2FilterQuery,
} from '@core/schema';

export interface AdapterRuntimeStatus {
  schoolId: string;
  schoolName: string;
  batchId?: string;
  learnedTabs: CourseCategoryTab[];
  capturedCount: number;
}

export interface PortalAdapter {
  readonly schoolId: string;
  readonly schoolName: string;
  matchesLocation(loc: Location): boolean;
  installNetworkTap(onUpdate: () => void): void;
  getStatus(): AdapterRuntimeStatus;
  fetchStage1(): Promise<CourseSnapshot>;
  fetchStage2(query: Stage2FilterQuery): Promise<Stage2FetchResult>;
  exportCapturedSnapshot(): CourseSnapshot;
  exportAnonymizedProbe(): SchemaProbeReport;
}
