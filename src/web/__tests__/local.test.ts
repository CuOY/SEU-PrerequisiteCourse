import { expect, it, vi } from 'vitest';
import demo from '../../../demo.json';
import {
  type CourseSnapshot,
  buildOccupiedMap,
  filterStage2Candidates,
  generateSelectionCsv,
  validateCourseSnapshot,
} from '@core/index';
import { SeuNewxkAdapter } from '../../userscript/adapters/seu-newxk';
import {
  createEmptyPlannerState,
  loadPersistedState,
  savePersistedState,
  clearPersistedState,
} from '../store/planner-store';
import { refresh, unavailable } from '../store/refresh';
import { defaults, optimize, type Options } from '../optimizer';

const { sections: rows, meta } = demo as CourseSnapshot;
const run = (
  options: Partial<Options> = {},
  groups: CourseSnapshot['exclusiveGroups'] = [],
  backup = false,
) =>
  optimize({
    rows,
    meta,
    groups,
    current: ['MA#01', 'EN#01'],
    options: { ...defaults, ...options },
    backup,
  });

it('keeps A-conflicting and full rows through bridge for local B and filter changes', async () => {
  const adapter = new SeuNewxkAdapter();
  const pull = vi.fn().mockResolvedValue({ sections: rows.slice(6, 9), pagesFetched: 1 });
  Object.assign(adapter, { pullTabPages: pull });
  const query = {
    targetTabs: ['pe' as const],
    occupiedMap: buildOccupiedMap([rows[0]]),
    excludeConflicts: true,
    hideFull: true,
  };
  const { sections } = await adapter.fetchStage2(query);
  expect(sections).toHaveLength(3);
  expect(filterStage2Candidates(sections, query).kept).toHaveLength(1);
  query.occupiedMap = buildOccupiedMap([rows[1]]);
  expect(filterStage2Candidates(sections, query).kept).toHaveLength(2);
  expect(filterStage2Candidates(sections, { ...query, hideFull: false }).kept).toHaveLength(3);
  expect(pull).toHaveBeenCalledTimes(1);
});
it('refresh retains plans, options, groups, enrollment, source and warns on changes', () => {
  const state = createEmptyPlannerState();
  state.options = { ...defaults, prefer: '李老师' };
  state.customExclusiveGroups = [{ id: 'g', name: 'g', courseCodes: ['MA', 'ART'] }];
  state.sectionsById = { 'MA#01': rows[0] };
  state.plans[0].selectedIds = ['MA#01'];
  state.plans.push({ ...state.plans[0], id: 'b', name: 'B' });
  const updated = refresh(
    state,
    [
      { ...rows[0], sourceTab: 'enrolled', isPreEnrolled: true },
      { ...rows[0], capacity: 50 },
    ],
    ['enrolled', 'recommended'],
    ['enrolled', 'recommended'],
    [],
  );
  expect(updated.plans).toEqual(state.plans);
  expect(updated.options).toEqual(state.options);
  expect(updated.customExclusiveGroups).toEqual(state.customExclusiveGroups);
  expect(updated.sectionsById['MA#01'].sources).toHaveLength(2);
  expect(updated.sectionsById['MA#01'].isPreEnrolled).toBe(true);
  expect(updated.notes).toHaveLength(2);
  expect(
    unavailable(refresh(updated, [], ['recommended'], [], ['截断']).sectionsById['MA#01']),
  ).toBe(false);
  expect(
    unavailable(
      refresh(updated, [], ['recommended', 'enrolled'], ['recommended', 'enrolled'], [])
        .sectionsById['MA#01'],
    ),
  ).toBe(true);
});
it('respects locks, full backups, exclusivity and explains dead ends', () => {
  const result = run({ locks: ['MA#02'], disabled: ['EN#01', 'EN#03'] }, [], true);
  expect(result.plans[0].list.map((s) => s.id).sort()).toEqual(['CS#01', 'EN#02', 'MA#02']);
  expect(
    run({ locks: ['MA#03'] })
      .reasons.flat()
      .join(),
  ).toContain('已满');
  expect(
    run({}, [{ name: 'x', id: 'x', courseCodes: ['MA', 'EN'] }])
      .reasons.flat()
      .join(),
  ).toContain('互斥');
  expect(run({ blocked: '2:6-8', locks: ['MA#01'] }).error).toContain('MA#01');
  expect(run({ min: '30' }).plans).toHaveLength(0);
  expect(run({ campus: '四牌楼' }).plans).toHaveLength(0);
});
it('offers distinct combinations and cross-course alternatives', () => {
  const plans = run({ required: 'MA EN PE' }).plans;
  expect(
    new Set(
      plans.map((p) =>
        p.list
          .map((s) => s.id)
          .sort()
          .join(),
      ),
    ).size,
  ).toBe(5);
  expect(
    run({ required: 'PE', choices: { PE: ['PE#03', 'ART#01'] } }).plans[0].list.map((s) => s.id),
  ).toContain('ART#01');
});
it('imports old snapshot and records capture time in CSV', () => {
  expect(validateCourseSnapshot(demo).ok).toBe(true);
  expect(generateSelectionCsv([{ ...rows[0], fetchedAt: '2026-01-01T00:00:00Z' }], 'A')).toContain(
    '2026-01-01',
  );
});
it('protects damaged storage and reports quota failures', () => {
  const setItem = vi.fn(() => {
    throw Error('quota');
  });
  vi.stubGlobal('window', { localStorage: { getItem: () => '{', removeItem: vi.fn(), setItem } });
  const state = loadPersistedState();
  expect(savePersistedState(state)).toContain('损坏');
  expect(setItem).not.toHaveBeenCalled();
  clearPersistedState();
  expect(savePersistedState(state)).toContain('不足');
  vi.unstubAllGlobals();
});
it('preserves successful tabs and reports missing pages or expired sessions', async () => {
  const adapter = new SeuNewxkAdapter();
  Object.assign(adapter, {
    pullTabPages: vi
      .fn()
      .mockResolvedValueOnce({ sections: [rows[6]], pagesFetched: 1, warning: '截断' })
      .mockResolvedValueOnce({ sections: [], pagesFetched: 1, sessionExpired: true }),
  });
  const { sections, stats } = await adapter.fetchStage2({
    targetTabs: ['pe', 'general'],
    excludeConflicts: false,
    occupiedMap: {},
  });
  expect(sections).toHaveLength(1);
  expect(stats.completeTabs).toEqual([]);
  expect(stats.warnings.join()).toContain('登录失效');
});
it('respects week sets, gender limits, bans and campus restrictions', () => {
  const pair = rows
    .slice(0, 2)
    .map((s, i) => ({
      ...s,
      courseCode: 'T' + i,
      genderLimit: 'female' as const,
      sessions: [{ ...rows[0].sessions[0], weeks: i ? [2, 4] : [1, 3] }],
    }));
  const solve = (options: Partial<Options>) =>
    optimize({
      rows: pair,
      current: [],
      groups: [],
      meta,
      backup: false,
      options: { ...defaults, required: 'T0 T1', gender: 'female', ...options },
    });
  expect(solve({}).plans).toHaveLength(1);
  expect(solve({ gender: 'male' }).plans).toHaveLength(0);
  expect(solve({ avoid: '张老师' }).plans).toHaveLength(0);
  expect(solve({ banned: 'T1' }).plans).toHaveLength(0);
  pair[1].sessions[0].weeks.push(3);
  expect(solve({}).reasons.flat().join()).toContain('时间冲突');
});
