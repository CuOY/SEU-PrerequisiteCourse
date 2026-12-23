import {
  findSectionConflicts,
  getExclusivePeerCodes,
  type TeachingSection as S,
  type ExclusiveGroup,
  type BatchMeta,
} from '@core/index';
import { seats, unavailable } from './store/refresh';

export const labels = [
  '偏好教师',
  '早八',
  '晚课',
  '周末',
  '空节',
  '跨校区',
  '空闲半天',
  '空闲日',
  '兴趣',
  '余量',
  '志愿顺序',
  '保留原班',
];
export const defaults = {
  required: '',
  optional: '',
  banned: '',
  avoid: '',
  prefer: '',
  campus: '',
  gender: '',
  blocked: '',
  min: '',
  max: '',
  locks: [] as string[],
  disabled: [] as string[],
  choices: {} as Record<string, string[]>,
  weights: [8, 4, 3, 5, 1, 6, 1, 3, 9, 1, 10, 4],
};
export type Options = typeof defaults;
export interface Input {
  rows: S[];
  current: string[];
  groups: ExclusiveGroup[];
  meta: BatchMeta;
  options: Options;
  backup: boolean;
}
export const split = (x: string) => x.split(/[,，、\s]+/).filter(Boolean);
const campus = (x?: string) => x?.replace(/校区$/, '').trim();

export function optimize({ rows, current, groups, meta, options: o, backup }: Input) {
  const db = new Map(rows.map((s) => [s.id, s]));
  const locks = new Set([...o.locks, ...rows.filter((s) => s.isPreEnrolled).map((s) => s.id)]);
  const required = new Set(
    o.required.trim() ? split(o.required) : current.map((id) => db.get(id)!.courseCode),
  );
  const interests = split(o.optional);
  const preferred = split(o.prefer),
    avoid = split(o.avoid),
    banned = split(o.banned);
  const blocked = split(o.blocked).map((t) => t.split(/[:-]/).map(Number));
  const reasons = new Map<string, number>();
  let examined = 0;
  const reject = (msg: string) => reasons.set(msg, (reasons.get(msg) || 0) + 1);
  const min = Number(o.min),
    max = o.max ? Number(o.max) : Infinity;
  const home = campus(meta.campus),
    target = campus(o.campus);
  const locked = [...locks].map((id) => db.get(id));
  const slots: { name: string; list: S[]; optional: boolean }[] = [];
  const rank = new Map<string, number>();
  function violation(s: S) {
    if (o.disabled.includes(s.id) || unavailable(s)) return '标记不可选或疑似取消';
    if (!s.isPreEnrolled && seats(s) === '已满') return '已满';
    if (banned.includes(s.courseCode)) return '禁选课程';
    if (avoid.length && !s.teachers.length) return '教师未知';
    if (s.teachers.some((t) => avoid.includes(t))) return '禁选教师';
    if (s.genderLimit !== 'none' && s.genderLimit !== o.gender) return '性别限制，请核对性别';
    if (!s.sessions.length || s.sessions.some((m) => !m.weeks.length)) return '时间或周次缺失';
    if (!(s.credits > 0)) return '学分缺失或为零';
    if (s.courseCode === 'UNKNOWN' || !s.sectionNo || s.sectionNo === '未知')
      return '课程号或班号缺失';
    if (!meta.allowCrossCampus && !home && !target) return '请填写本校区';
    for (const m of s.sessions) {
      const site = campus(m.campus || s.campus);
      if ((target && site !== target) || (!meta.allowCrossCampus && home && site !== home))
        return '校区不符或未知';
      if (blocked.some(([d, a, b]) => m.day === d && m.startPeriod <= b && m.endPeriod >= a))
        return '禁排时段';
    }
    return '';
  }

  function score(list: S[]) {
    const days = new Map<number, S['sessions']>();
    for (const s of list)
      for (const m of s.sessions) {
        if (!days.has(m.day)) days.set(m.day, []);
        days.get(m.day)!.push({ ...m, campus: m.campus || s.campus });
      }
    let gaps = 0,
      transfers = 0,
      half = 14;
    for (const meetings of days.values()) {
      if (meetings.some((m) => m.startPeriod <= 5)) half--;
      if (meetings.some((m) => m.startPeriod <= 10 && m.endPeriod >= 6)) half--;
      const weeks = new Set(meetings.flatMap((m) => m.weeks));
      for (const week of weeks) {
        const seq = meetings
          .filter((m) => m.weeks.includes(week))
          .sort((a, b) => a.startPeriod - b.startPeriod);
        seq.slice(1).forEach((m, i) => {
          gaps += Math.max(0, m.startPeriod - seq[i].endPeriod - 1) / weeks.size;
          if (m.campus && seq[i].campus && campus(m.campus) !== campus(seq[i].campus))
            transfers += 1 / weeks.size;
        });
      }
    }
    const sessions = list.flatMap((s) => s.sessions);
    const free = [1, 2, 3, 4, 5, 6, 7].filter((d) => !days.has(d));
    const hits = list.filter((s) => s.teachers.some((t) => preferred.includes(t))).length;
    const early = sessions.filter((m) => m.startPeriod <= 2).length,
      late = sessions.filter((m) => m.endPeriod >= 11).length;
    const kept = list.filter((s) => current.includes(s.id)).length;
    const parts = [
      hits,
      -early,
      -late,
      -sessions.filter((m) => m.day > 5).length,
      -gaps,
      -transfers,
      half,
      free.length,
      list.filter((s) => interests.includes(s.courseCode)).length,
      list.reduce((n, s) => n + Math.max(0, Math.min(1, s.remaining / Math.max(1, s.capacity))), 0),
      -list.reduce((n, s) => n + (rank.get(s.id) || 0), 0),
      kept,
    ].map((v, i) => v * o.weights[i]);
    return {
      list,
      parts,
      kept,
      total: parts.reduce((a, b) => a + b, 0),
      free,
      hits,
      early,
      late,
      credits: Math.round(list.reduce((n, s) => n + s.credits, 0) * 100) / 100,
    };
  }
  type Result = ReturnType<typeof score>;
  let beam: Result[] = [score([])];
  function finish(error = '') {
    return {
      error,
      examined,
      reasons: [...reasons].slice(0, 12),
      plans: error ? [] : beam.slice(0, backup ? 3 : 5),
    };
  }
  if (
    blocked.some(
      ([d, a, b, ...extra]) =>
        extra.length ||
        ![d, a, b].every(Number.isInteger) ||
        d < 1 ||
        d > 7 ||
        a < 1 ||
        b < a ||
        b > 13,
    )
  )
    return finish('禁排时间请按 2:6-8 填写，多个用空格分隔');
  if (!(min >= 0 && max >= min)) return finish('请检查学分上下限');
  if (o.weights.some((n) => !Number.isFinite(n) || n < 0)) return finish('请填写非负权重');
  for (const s of locked) {
    if (!s) return finish('锁定班缺失，请检查数据库');
    slots.push({ name: s.id, list: [s], optional: false });
  }
  const assignedLocks = new Set<string>();
  for (const code of new Set([...required, ...interests])) {
    const ids = Object.hasOwn(o.choices, code) ? o.choices[code] : [];
    const fixed = locked.find(s => s && !assignedLocks.has(s.id) &&
      (ids.length ? ids.includes(s.id) : s.courseCode === code));
    if (fixed) {
      assignedLocks.add(fixed.id);
      continue;
    }
    const list = ids.length
      ? rows.filter((s) => ids.includes(s.id))
      : rows.filter((s) => s.courseCode === code);
    ids.forEach((id, i) => rank.set(id, i));
    slots.push({ name: code, list, optional: !required.has(code) });
  }
  if (!slots.length) return finish('请指定目标课程号或先排入课程');
  slots.sort((a, b) => Number(a.optional) - Number(b.optional) || a.list.length - b.list.length);
  for (const slot of slots) {
    const next = slot.optional ? [...beam] : [];
    for (const s of slot.list) {
      const issue = violation(s);
      if (issue) {
        reject(slot.name + ' ' + issue);
        continue;
      }
      const peers = getExclusivePeerCodes(s.courseCode, groups);
      for (const prev of beam) {
        examined++;
        const peer = prev.list.find((x) => peers.has(x.courseCode));
        if (peer) {
          reject(s.courseCode + ' 与 ' + peer.courseCode + ' 重复或互斥');
          continue;
        }
        const conflict = findSectionConflicts(s, prev.list)[0];
        if (conflict) {
          reject(s.courseCode + ' 与 ' + conflict.withSection.courseCode + ' 时间冲突');
          continue;
        }
        const plan = score([...prev.list, s]);
        if (plan.credits > max) {
          reject('超过学分上限');
          continue;
        }
        next.push(plan);
      }
      if (next.length > 512) next.sort(compare).splice(128);
    }
    beam = next.sort(compare).slice(0, 128);
    if (!beam.length)
      return finish(
        slot.name +
          (slot.list.length
            ? ' 无可行组合，请核对锁定、禁排或补充备选班'
            : ' 未找到教学班，请先刷新栏目'),
      );
  }
  const keys = new Set<string>();
  beam = beam.filter((p) => {
    const key = JSON.stringify(p.list.map((s) => s.id).sort());
    if (!p.list.length || p.credits < min || keys.has(key)) return false;
    keys.add(key);
    return true;
  });
  return finish(beam.length ? '' : '未找到达到学分下限的组合，请增加可选课程或检查限制');
  function compare(a: Result, b: Result) {
    return (backup && b.kept - a.kept) || b.total - a.total;
  }
}
