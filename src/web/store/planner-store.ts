import {
  SCHEMA_VERSION,
  detectAutoExclusiveGroups,
  getExclusivePeerCodes,
  type BatchMeta,
  type CourseSnapshot,
  type ExclusiveGroup,
  type Stage2FetchStats,
  type TeachingSection,
} from '@core/index';

export interface SavedPlan {
  id: string;
  name: string;
  selectedIds: string[];
  updatedAt: string;
}

export interface PlannerPersistedState {
  version: string;
  meta: BatchMeta;
  sectionsById: Record<string, TeachingSection>;
  customExclusiveGroups: ExclusiveGroup[];
  plans: SavedPlan[];
  activePlanId: string;
  lastStage2Stats: Stage2FetchStats | null;
}

const LEGACY_STORAGE_KEY = 'seu_xuanke_planner_state_v1';
const STORAGE_KEY = 'seu_xuanke_planner_state_v2';

export function createEmptyPlannerState(): PlannerPersistedState {
  const defaultPlan: SavedPlan = {
    id: 'plan-a',
    name: '方案 A',
    selectedIds: [],
    updatedAt: new Date().toISOString(),
  };

  return {
    version: SCHEMA_VERSION,
    meta: {
      schoolId: 'seu',
      schoolName: '东南大学',
      semester: '',
      batchName: '尚未导入课程数据',
      allowCrossCampus: false,
      allowConflict: false,
      capturedAt: '',
      stage: 'empty',
    },
    sectionsById: {},
    customExclusiveGroups: [],
    plans: [defaultPlan],
    activePlanId: defaultPlan.id,
    lastStage2Stats: null,
  };
}

export function pickDefaultCompulsoryIds(
  sections: TeachingSection[],
  exclusiveGroups: ExclusiveGroup[],
): string[] {
  const chosen: TeachingSection[] = [];
  const chosenCodes = new Set<string>();
  const compulsory = sections.filter((s) => s.nature === 'compulsory' || s.isPreEnrolled);

  // Prefer already-enrolled, non-English, and non-8am sections as clean initial skeleton
  const sorted = [...compulsory].sort((a, b) => {
    const score = (s: TeachingSection): number => {
      let val = 0;
      if (s.isPreEnrolled) val -= 100;
      if (s.isEnglish) val += 10;
      if (s.sessions.some((m) => m.startPeriod <= 2)) val += 5;
      return val;
    };
    return score(a) - score(b);
  });

  for (const sec of sorted) {
    if (chosenCodes.has(sec.courseCode)) continue;
    const peers = getExclusivePeerCodes(sec.courseCode, exclusiveGroups);
    let hasPeer = false;
    for (const p of peers) {
      if (chosenCodes.has(p)) {
        hasPeer = true;
        break;
      }
    }
    if (hasPeer) continue;

    chosen.push(sec);
    chosenCodes.add(sec.courseCode);
  }

  return chosen.map((s) => s.id);
}

export function buildInitialStateFromSnapshot(snapshot: CourseSnapshot): PlannerPersistedState {
  const sectionsById: Record<string, TeachingSection> = {};
  for (const sec of snapshot.sections) {
    sectionsById[sec.id] = sec;
  }

  const autoGroups = detectAutoExclusiveGroups(snapshot.sections);
  const customExclusiveGroups = (snapshot.exclusiveGroups ?? []).filter((g) => !g.autoDetected);
  const allGroups = [...autoGroups, ...customExclusiveGroups];
  const defaultSelectedIds = pickDefaultCompulsoryIds(snapshot.sections, allGroups);

  const defaultPlan: SavedPlan = {
    id: 'plan-a',
    name: '方案 A',
    selectedIds: defaultSelectedIds,
    updatedAt: new Date().toISOString(),
  };

  return {
    version: SCHEMA_VERSION,
    meta: snapshot.meta,
    sectionsById,
    customExclusiveGroups,
    plans: [defaultPlan],
    activePlanId: defaultPlan.id,
    lastStage2Stats: null,
  };
}

export function loadPersistedState(): PlannerPersistedState {
  try {
    // Clean up legacy v1 cache that previously held demo data
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PlannerPersistedState;
      if (
        parsed &&
        parsed.meta &&
        parsed.sectionsById &&
        Array.isArray(parsed.plans) &&
        parsed.plans.length > 0
      ) {
        return parsed;
      }
    }
  } catch {
    // localStorage may be unavailable in strict file:// or privacy contexts
  }
  return createEmptyPlannerState();
}

export function savePersistedState(state: PlannerPersistedState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or file:// restrictions cleanly
  }
}

export function clearPersistedState(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Toggles a section in a plan. Selecting a section automatically swaps out any sibling section
 * with the same courseCode OR within any shared ExclusiveGroup (1-click parallel/track switch).
 */
export function toggleSectionInIds(
  currentIds: string[],
  targetId: string,
  sectionsById: Record<string, TeachingSection>,
  allExclusiveGroups: ExclusiveGroup[],
): string[] {
  if (currentIds.includes(targetId)) {
    return currentIds.filter((id) => id !== targetId);
  }
  const target = sectionsById[targetId];
  if (!target) return currentIds;

  const peerCodes = getExclusivePeerCodes(target.courseCode, allExclusiveGroups);
  const filtered = currentIds.filter((id) => {
    const sec = sectionsById[id];
    if (!sec) return false;
    return !peerCodes.has(sec.courseCode);
  });

  return [...filtered, targetId];
}

export function buildSnapshotFromState(state: PlannerPersistedState): CourseSnapshot {
  const sections = Object.values(state.sectionsById);
  return {
    schemaVersion: SCHEMA_VERSION,
    meta: state.meta,
    sections,
    exclusiveGroups: [
      ...detectAutoExclusiveGroups(sections),
      ...state.customExclusiveGroups,
    ],
  };
}
