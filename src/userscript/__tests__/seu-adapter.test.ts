import { describe, expect, it } from 'vitest';
import {
  inferTabFromRequest,
  normalizeSectionRows,
  sanitizeValueForProbe,
} from '../adapters/seu-newxk';

describe('SEU newxk adapter calibrated against real probe payloads', () => {
  it('normalizes flat general-education (通选课) rows with untruncated teachingPlace', () => {
    const rawGeneralRow = {
      SFXZXB: '0',
      NSKRL: 0,
      NVSKRL: 0,
      NSXKRS: 0,
      NVSXKRS: 0,
      JXBID: '202620273B00XL00101',
      XQ: '九龙湖',
      KCH: 'B00XL001',
      KCM: '大学生情感心理学',
      KXH: '01',
      SKJS: '邓旭阳',
      KKDW: '教务处',
      teachingPlace: '1-10周 星期二 11-13节 教一-204,11周 星期二 11-12节 教一-204',
      XF: '2',
      KRL: 80,
      YXRS: 12,
      SFYX: '0',
      SFYM: '0',
      KCXZ: '通选',
      KCLB: '人文社科类',
      XGXKLB: '心理健康',
    };

    const inferredTab = inferTabFromRequest('/xsxk/elective/clazz/list', { teachingClassType: 'PUBLIC' }, [
      rawGeneralRow,
    ]);
    expect(inferredTab).toBe('general');

    const [sec] = normalizeSectionRows([rawGeneralRow], 'general');
    expect(sec).toMatchObject({
      id: 'B00XL001#01',
      courseCode: 'B00XL001',
      courseName: '大学生情感心理学',
      sectionNo: '01',
      nature: 'general',
      credits: 2,
      generalCategory: '心理健康',
      teachers: ['邓旭阳'],
      capacity: 80,
      enrolled: 12,
      remaining: 68,
      genderLimit: 'none',
    });
    expect(sec.sessions).toHaveLength(2);
    expect(sec.sessions[0]).toMatchObject({
      day: 2,
      startPeriod: 11,
      endPeriod: 13,
      room: '教一-204',
    });
    expect(sec.sessions[1]).toMatchObject({
      day: 2,
      startPeriod: 11,
      endPeriod: 12,
      weeks: [11],
      room: '教一-204',
    });
  });

  it('normalizes nested tcList PE rows with SFXZXB / NSKRL male-only quota', () => {
    const rawPeCourse = {
      KCH: 'B18M0040',
      KCM: '体育IV',
      BJS: 103,
      KCLB: '军体类',
      XF: '0.5',
      KKDW: '体育系',
      KCXZ: '必修',
      tcList: [
        {
          JXBID: '202620273B18M004080',
          KXH: '80',
          TYXMMC: '游泳课',
          SKJS: '王牧',
          teachingPlace: '1-16周 星期二 6-7节 游泳馆',
          KRL: 30,
          YXRS: 0,
          SFXZXB: '1',
          NSKRL: 30,
          NVSKRL: 0,
          NSXKRS: 0,
          NVSXKRS: 0,
          SFYM: '0',
        },
      ],
    };

    const [sec] = normalizeSectionRows([rawPeCourse], 'pe');
    expect(sec).toMatchObject({
      id: 'B18M0040#80',
      courseCode: 'B18M0040',
      courseName: '体育IV',
      sectionNo: '80',
      nature: 'pe',
      sportName: '游泳课',
      credits: 0.5,
      genderLimit: 'male',
      remaining: 30,
    });
    expect(sec.remarks).toContain('限男 0/30');
  });

  it('redacts sensitive student/token fields without hiding KXH (课序号)', () => {
    expect(sanitizeValueForProbe('KXH', '01')).toBe('01');
    expect(sanitizeValueForProbe('XH', '213999999')).toBe('[REDACTED]');
    expect(sanitizeValueForProbe('secretVal', 'abc123')).toBe('[REDACTED]');
    expect(sanitizeValueForProbe('SKJSLB', '邓旭阳(教授)|101001234|')).toBe(
      '邓旭阳(教授)|[ID_REDACTED]|',
    );
  });
});
