import {
  COURSE_NATURE_LABELS,
  COURSE_NATURE_ORDER,
  SCHEMA_VERSION,
  type BatchMeta,
  type CourseSnapshot,
  type TeachingSection,
} from './schema';

function escapeCsvCell(value: string | number): string {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function sortSectionsForChecklist(sections: TeachingSection[]): TeachingSection[] {
  return [...sections].sort((a, b) => {
    const orderDiff = COURSE_NATURE_ORDER[a.nature] - COURSE_NATURE_ORDER[b.nature];
    if (orderDiff !== 0) return orderDiff;
    const codeDiff = a.courseCode.localeCompare(b.courseCode);
    if (codeDiff !== 0) return codeDiff;
    return a.sectionNo.localeCompare(b.sectionNo);
  });
}

/**
 * Generates an Excel-friendly UTF-8 BOM CSV cheat sheet for rapid enrollment.
 */
export function generateSelectionCsv(
  sections: TeachingSection[],
  planName: string,
  meta?: BatchMeta,
): string {
  const ordered = sortSectionsForChecklist(sections);
  const header = [
    '方案名称',
    '课程性质',
    '课程号',
    '教学班号',
    '课程名称',
    '专项/类别',
    '学分',
    '任课教师',
    '上课时间与地点',
    '容量/已选/剩余',
    '开课单位',
    '备注', '余量获取时间',
  ];

  const rows: string[][] = [header];
  for (const s of ordered) {
    const subTag = s.sportName ?? s.generalCategory ?? '';
    const capInfo = [s.capacity || '未知', s.enrolled < 0 ? '未知' : s.enrolled, s.remaining < 0 || (!s.fetchedAt && !s.capacity && !s.remaining) ? '未知' : s.remaining].join('/');
    const remarks = [
      ...s.remarks,
      s.genderLimit === 'male' ? '限男' : s.genderLimit === 'female' ? '限女' : '',
    ]
      .filter(Boolean)
      .join('；');

    rows.push([
      planName,
      COURSE_NATURE_LABELS[s.nature],
      s.courseCode,
      s.sectionNo,
      s.courseName,
      subTag,
      String(s.credits),
      s.teachers.join('、') || '未安排教师',
      s.rawTimePlace ||
        s.sessions
          .map((m) => `${m.weekLabel} 周${m.day} ${m.startPeriod}-${m.endPeriod}节 ${m.room}`)
          .join('；'),
      capInfo,
      s.department,
      remarks, s.fetchedAt || '未知',
    ]);
  }

  if (meta?.batchName) {
    rows.push([
      '批次信息',
      meta.semester,
      meta.batchName,
      meta.campus ?? '',
      meta.program ?? '',
      '',
      '',
      '',
      meta.selectionWindow ?? '',
      '',
      meta.schoolName,
      `导出时间 ${new Date().toLocaleString('zh-CN')}`, '',
    ]);
  }

  const body = rows.map((r) => r.map(escapeCsvCell).join(',')).join('\r\n');
  return `\uFEFF${body}\r\n`;
}

/**
 * Generates a compact plain-text cheat sheet suitable for clipboard copy before selection opens.
 */
export function generateCheatSheetText(
  sections: TeachingSection[],
  planName: string,
  meta?: BatchMeta,
): string {
  const ordered = sortSectionsForChecklist(sections);
  const totalCredits =
    Math.round(ordered.reduce((acc, s) => acc + s.credits, 0) * 100) / 100;

  const lines: string[] = [
    `【${planName}】选课备忘清单（共 ${ordered.length} 门 / ${totalCredits} 学分）`,
  ];

  if (meta) {
    lines.push(
      `批次：${meta.batchName}${meta.selectionWindow ? ` | 窗口：${meta.selectionWindow}` : ''}`,
    );
  }
  lines.push('----------------------------------------');

  ordered.forEach((s, idx) => {
    const natureLabel = COURSE_NATURE_LABELS[s.nature];
    const extraTitle = s.sportName ? ` · ${s.sportName}` : '';
    const teachers = s.teachers.join('、') || '未安排教师';
    const note =
      s.genderLimit === 'male'
        ? ' [限男]'
        : s.genderLimit === 'female'
          ? ' [限女]'
          : '';
    lines.push(
      `${idx + 1}. [${natureLabel}] ${s.courseCode} [${s.sectionNo}] ${s.courseName}${extraTitle} (${s.credits}分) | ${teachers}${note}`,
    );
    if (s.rawTimePlace) {
      lines.push(`   时间地点：${s.rawTimePlace}`);
    }
  });

  return lines.join('\n');
}

export function validateCourseSnapshot(
  raw: unknown,
): { ok: true; snapshot: CourseSnapshot } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'JSON 根节点必须是对象' };
  }
  const obj = raw as Record<string, unknown>;
  if (!obj.meta || typeof obj.meta !== 'object') {
    return { ok: false, error: '缺少 meta 批次元数据字段' };
  }
  if (!Array.isArray(obj.sections)) {
    return { ok: false, error: '缺少 sections 课程教学班数组' };
  }

  if (obj.exclusiveGroups && (!Array.isArray(obj.exclusiveGroups) || !obj.exclusiveGroups.every(g => g && Array.isArray(g.courseCodes)))) {
    return { ok:false, error:'课程互斥组格式错误' };
  }
  const ids = new Map<string,string>();
  for (let i = 0; i < obj.sections.length; i++) {
    const item = obj.sections[i] as Record<string, unknown> | null;
    if (
      !item ||
      typeof item !== 'object' ||
      typeof item.id !== 'string' || !item.id || item.id === '__proto__' ||
      (item.sources != null && !Array.isArray(item.sources)) ||
      typeof item.credits !== 'number' ||
      typeof item.courseCode !== 'string' ||
      typeof item.courseName !== 'string' ||
      typeof item.sectionNo !== 'string' || !Array.isArray(item.teachers) || !Array.isArray(item.remarks) ||
      !Array.isArray(item.sessions) || !item.sessions.every(m => m && Array.isArray(m.weeks) && m.weeks.every((w: number) => Number.isInteger(w) && w > 0) &&
        Number.isInteger(m.day) && m.day >= 1 && m.day <= 7 && Number.isInteger(m.startPeriod) &&
        Number.isInteger(m.endPeriod) && m.startPeriod > 0 && m.endPeriod >= m.startPeriod && m.endPeriod <= 30)
    ) {
      return { ok: false, error: `第 ${i + 1} 条教学班记录缺少必要字段 (id/courseCode/courseName/sessions)` };
    }
    const key = JSON.stringify([item.courseCode,item.sectionNo]);
    if (ids.has(item.id) && ids.get(item.id) !== key) return {ok:false,error:'教学班 ID 重复且课程号或班号不同'};
    ids.set(item.id,key);
  }

  const snapshot: CourseSnapshot = {
    schemaVersion: typeof obj.schemaVersion === 'string' ? obj.schemaVersion : SCHEMA_VERSION,
    meta: obj.meta as BatchMeta,
    sections: obj.sections as TeachingSection[],
    exclusiveGroups: Array.isArray(obj.exclusiveGroups)
      ? (obj.exclusiveGroups as CourseSnapshot['exclusiveGroups'])
      : undefined,
  };

  return { ok: true, snapshot };
}
