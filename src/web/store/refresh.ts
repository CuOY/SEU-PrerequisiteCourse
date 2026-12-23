import {
  CATEGORY_TAB_LABELS,
  findPlanInternalConflicts,
  type CourseCategoryTab as Tab,
  type TeachingSection as Section,
} from '@core/index';
import {
  buildInitialStateFromSnapshot,
  type PlannerPersistedState as State,
} from './planner-store';

export function unavailable(s: Section) {
  return !!s.missingFrom?.length && s.missingFrom.length === (s.sources?.length ?? 1);
}

export function seats(s: Section) {
  if (
    !Number.isFinite(s.remaining) ||
    s.remaining < 0 ||
    (!s.fetchedAt && !s.capacity && !s.remaining)
  )
    return '余量未知';
  return s.remaining ? '余 ' + s.remaining : '已满';
}

export function freshness(s: Section) {
  const age = Math.floor((Date.now() - Date.parse(s.fetchedAt || '')) / 60000);
  return [
    (s.sources || [s.sourceTab]).map((t) => CATEGORY_TAB_LABELS[t]).join('/'),
    unavailable(s) ? '疑似取消' : s.refreshError,
    age >= 0 ? (age < 10 ? '最新获取' : '可能过期') + ' · ' + age + ' 分钟前' : '获取时间未知',
    seats(s),
  ]
    .filter(Boolean)
    .join(' · ');
}

export function refresh(
  state: State,
  rows: Section[],
  requested: Tab[],
  complete: Tab[],
  warnings: string[],
  meta = state.meta,
): State {
  const db = { ...state.sectionsById };
  const seen = new Set(rows.map((s) => s.id + ':' + s.sourceTab));
  for (const old of Object.values(db)) {
    const tabs = old.sources || [old.sourceTab];
    if (!tabs.some((t) => requested.includes(t))) continue;
    const missingFrom = tabs.filter((t) =>
      complete.includes(t) ? !seen.has(old.id + ':' + t) : old.missingFrom?.includes(t),
    );
    db[old.id] = {
      ...old,
      missingFrom,
      isPreEnrolled: complete.includes('enrolled')
        ? seen.has(old.id + ':enrolled')
        : old.isPreEnrolled,
      refreshError: tabs.some((t) => requested.includes(t) && !complete.includes(t))
        ? '刷新不完整'
        : undefined,
    };
  }
  for (const row of rows) {
    const old = db[row.id];
    const sources = [
      ...new Set([...(old?.sources || (old ? [old.sourceTab] : [])), row.sourceTab]),
    ];
    const newest = old?.fetchedAt && row.fetchedAt && old.fetchedAt > row.fetchedAt ? old : row;
    db[row.id] = {
      ...newest,
      sources,
      missingFrom: old?.missingFrom?.filter((t) => t !== row.sourceTab),
      refreshError: complete.includes(row.sourceTab) ? undefined : '刷新不完整',
      isPreEnrolled: row.isPreEnrolled || old?.isPreEnrolled,
      nature:
        old && ['pe', 'general'].includes(old.nature) && !['pe', 'general'].includes(row.nature)
          ? old.nature
          : row.nature,
      sportName: row.sportName || old?.sportName,
      generalCategory: row.generalCategory || old?.generalCategory,
    };
  }
  const notes = [...warnings];
  for (const plan of state.plans) {
    for (const id of plan.selectedIds) {
      const s = db[id],
        prev = state.sectionsById[id];
      if (!s || !prev) continue;
      const changes = [
        unavailable(s) && '疑似取消',
        !!prev.isPreEnrolled !== !!s.isPreEnrolled && '正式已选状态',
        String(prev.teachers) !== String(s.teachers) && '教师',
        JSON.stringify(prev.sessions) !== JSON.stringify(s.sessions) && '时间地点',
        prev.capacity !== s.capacity && '容量',
        prev.remaining !== s.remaining && '余量',
      ].filter(Boolean);
      if (changes.length) notes.push(plan.name + ' · ' + id + ' ' + changes.join('、'));
    }
    for (const pair of findPlanInternalConflicts(
      plan.selectedIds.map((id) => db[id]).filter(Boolean),
    ))
      notes.push(plan.name + ' 时间冲突 ' + pair.sectionA.id + ' / ' + pair.sectionB.id);
  }
  const initial =
    !Object.keys(state.sectionsById).length &&
    state.plans.length === 1 &&
    !state.plans[0].selectedIds.length &&
    rows.length &&
    requested.includes('enrolled');
  const plans = initial
    ? [
        {
          ...state.plans[0],
          selectedIds: buildInitialStateFromSnapshot({
            schemaVersion: state.version,
            meta,
            sections: Object.values(db),
            exclusiveGroups: state.customExclusiveGroups,
          }).plans[0].selectedIds,
        },
      ]
    : state.plans;
  return { ...state, meta, plans, sectionsById: db, notes };
}
