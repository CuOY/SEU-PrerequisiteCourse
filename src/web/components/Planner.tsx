import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { generateSelectionCsv, type ExclusiveGroup, type TeachingSection as S } from '@core/index';
import { defaults, labels, optimize, type Options } from '../optimizer';
import WorkerSearch from '../search.worker?worker&inline';
import { freshness } from '../store/refresh';
import type { PlannerPersistedState as State } from '../store/planner-store';

const fields = {
  required: '必选课程号（留空沿用当前方案）',
  optional: '兴趣课程号（可选）',
  banned: '禁选课程号',
  avoid: '禁选教师',
  prefer: '偏好教师',
  campus: '指定校区',
  blocked: '禁排 星期:起节-止节',
  min: '最低学分',
  max: '最高学分',
};
const toggle = (a: string[], v: string) => (a.includes(v) ? a.filter((x) => x !== v) : [...a, v]);
const title = (s: S) =>
  [
    s.courseCode,
    s.sectionNo,
    s.courseName,
    s.sportName,
    s.teachers.join('、') || '教师未知',
    s.campus || '校区未知',
    s.rawTimePlace,
  ].join(' ');
export function Planner({
  state,
  setState,
  groups,
  rows,
}: {
  state: State;
  setState: Dispatch<SetStateAction<State>>;
  groups: ExclusiveGroup[];
  rows: S[];
}) {
  const o = state.options || defaults;
  const [query, search] = useState('');
  const [target, setTarget] = useState('');
  const [result, show] = useState<ReturnType<typeof optimize>>();
  const [status, message] = useState('');
  const [busy, setBusy] = useState(false);
  const worker = useRef<Worker | null>(null);
  const current = (state.plans.find((p) => p.id === state.activePlanId) || state.plans[0])
    .selectedIds;
  const db = state.sectionsById;
  useEffect(() => {
    show(undefined);
    setBusy(false);
    return () => worker.current?.terminate();
  }, [rows, current, o, groups, state.meta]);
  function update(change: Partial<Options>) {
    setState((prev) => ({ ...prev, options: { ...o, ...change } }));
  }
  function run(backup: boolean) {
    worker.current?.terminate();
    const w = (worker.current = new WorkerSearch());
    setBusy(true);
    message('');
    w.onmessage = (e) => {
      show(e.data);
      setBusy(false);
      w.terminate();
    };
    w.onerror = () => {
      message('搜索失败，请核对课程数据和浏览器权限');
      setBusy(false);
      w.terminate();
    };
    w.postMessage({ rows, current, groups, meta: state.meta, options: o, backup });
  }
  function save(list: S[], name: string) {
    const plan = {
      name,
      id: crypto.randomUUID(),
      selectedIds: list.map((s) => s.id),
      updatedAt: new Date().toISOString(),
    };
    setState((prev) => ({ ...prev, plans: [...prev.plans, plan] }));
    message('已保存 ' + name + '，可在方案栏切换');
  }
  function csv(list: S[], name: string) {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      new Blob([generateSelectionCsv(list, name, state.meta)], { type: 'text/csv' }),
    );
    link.download = name + '.csv';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  }
  const matches = rows.filter((s) => title(s).toLowerCase().includes(query.trim().toLowerCase()));
  function choices(code: string, ids: string[]) {
    update({ choices: { ...o.choices, [code]: ids } });
  }
  return (
    <details className="smart no-print bg-white rounded-xl border border-slate-200 p-4 text-xs text-slate-700">
      <summary className="font-semibold text-sm text-blue-800 cursor-pointer">
        智能排课 · 备选课程 · 方案对比　｜　课程数据库 {rows.length} 班　v1.1.0
      </summary>
      <div className="grid lg:grid-cols-2 gap-5 mt-4">
        <section>
          <b>目标和限制</b>　多个值用空格分开，教师填全名。已选课自动锁定。
          <div className="grid grid-cols-3 gap-2 my-2">
            {Object.entries(fields).map(([k, v]) => (
              <label key={k}>
                {v}
                <input
                  className="w-full"
                  placeholder={k === 'blocked' ? '2:6-8' : k === 'campus' ? state.meta.campus : ''}
                  type={['min', 'max'].includes(k) ? 'number' : 'text'}
                  value={o[k as keyof typeof fields]}
                  onChange={(e) => update({ [k]: e.target.value })}
                />
              </label>
            ))}
            <select value={o.gender} onChange={(e) => update({ gender: e.target.value })}>
              <option value="">排除限性别班</option>
              <option value="male">男</option>
              <option value="female">女</option>
            </select>
          </div>
          <details>
            <summary>偏好权重 · 数值越大影响越大</summary>
            <div className="grid grid-cols-3 gap-2">
              {labels.map((l, i) => (
                <label key={l}>
                  {l}
                  <input
                    className="w-full"
                    type="number"
                    min="0"
                    value={o.weights[i]}
                    onChange={(e) =>
                      update({
                        weights: o.weights.map((v, j) => (i === j ? Number(e.target.value) : v)),
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </details>
          <p className="my-2">
            拖动同组志愿排序。每组仅从列表选一个，可跨课程号。清空列表恢复全部平行班。
          </p>
          {Object.entries(o.choices).map(
            ([code, ids]) =>
              ids.length > 0 && (
                <div key={code}>
                  <b>{code}</b>
                  {ids.map((id, i) => (
                    <div
                      key={id}
                      draggable
                      className="bg-blue-50 p-1 cursor-move mb-1"
                      onDragStart={(e) => e.dataTransfer.setData('text/plain', id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => {
                        const from = e.dataTransfer.getData('text/plain');
                        if (!ids.includes(from)) return;
                        const a = ids.filter((x) => x !== from);
                        a.splice(i, 0, from);
                        choices(code, a);
                      }}
                    >
                      {i + 1}. {title(db[id])} {o.disabled.includes(id) && '不可选'}{' '}
                      <button onClick={() => choices(code, toggle(ids, id))}>移除</button>
                    </div>
                  ))}
                </div>
              ),
          )}
          {o.locks.map((id) => (
            <button key={id} onClick={() => update({ locks: toggle(o.locks, id) })}>
              解锁 {id}
            </button>
          ))}
        </section>
        <section>
          <input
            placeholder="搜索课程、教师、体育项目"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <input
            placeholder="替代目标课程号，默认本课"
            value={target}
            onChange={(e) => setTarget(e.target.value.trim())}
          />
          <p>匹配 {matches.length} 班，展示前 80 班。添加志愿后请将目标填入必选或兴趣。</p>
          <div className="overflow-auto max-h-64">
            {matches.slice(0, 80).map((s) => {
              const code = target || s.courseCode,
                ids = o.choices[code] || [];
              return (
                <div key={s.id} className="border-b border-slate-100 py-2">
                  <b>{title(s)}</b> · {s.credits} 学分 · {freshness(s)}
                  <br />
                  <button onClick={() => choices(code, toggle(ids, s.id))}>
                    {ids.includes(s.id) ? '撤销志愿' : '加志愿'}
                  </button>
                  <button
                    disabled={s.isPreEnrolled}
                    onClick={() => update({ locks: toggle(o.locks, s.id) })}
                  >
                    {s.isPreEnrolled ? '正式已选' : o.locks.includes(s.id) ? '解锁' : '锁定'}
                  </button>
                  <button onClick={() => update({ disabled: toggle(o.disabled, s.id) })}>
                    {o.disabled.includes(s.id) ? '恢复可选' : '满员 / 不可选'}
                  </button>
                  <button
                    disabled={s.sectionNo === '未知' || s.courseCode === 'UNKNOWN'}
                    onClick={() =>
                      navigator.clipboard.writeText(s.courseCode + '\t' + s.sectionNo).then(
                        () => message('已复制 ' + s.id),
                        () => message('请手动复制 ' + s.id),
                      )
                    }
                  >
                    复制双号
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      <div className="my-3">
        <button disabled={busy} onClick={() => run(false)}>
          生成 5 套课表
        </button>
        <button disabled={busy} onClick={() => run(true)}>
          生成 A / B / C 备选
        </button>
        {busy ? '搜索中…' : status}　束搜索每轮最多保留 128 组，结果近似。备选优先保留原班。
      </div>
      {result && (
        <>
          <p>
            检查 {result.examined} 次组合 · 找到 {result.plans.length} 套　{result.error}
          </p>
          <details open={!!result.error}>
            <summary>排除原因</summary>
            {result.reasons.map(([r, n]) => (
              <span key={r}>
                {r} × {n}　
              </span>
            ))}
          </details>
          <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
            {result.plans.map((p, i) => {
              const name = '候选 ' + String.fromCharCode(65 + i);
              return (
                <article key={name} className="rounded-lg bg-slate-50 p-3 leading-6">
                  <b>
                    {name} · {p.total.toFixed(1)} 分 · {p.credits} 学分 · {p.list.length} 门 ·
                    无时间冲突
                  </b>
                  <p>
                    教师命中 {p.hits}/{p.list.length} · 早八 {p.early} · 晚课 {p.late} · 空闲日{' '}
                    {p.free.map((d) => '一二三四五六日'[d - 1]).join('、') || '无'}
                  </p>
                  <p>{labels.map((l, j) => l + ' ' + Number(p.parts[j].toFixed(1))).join(' / ')}</p>
                  <p>
                    移出{' '}
                    {current.filter((id) => !p.list.some((s) => s.id === id)).join('、') || '无'}
                  </p>
                  {p.list.map((s) => (
                    <p key={s.id}>
                      {current.includes(s.id) ? '保留' : '新增'} {title(s)} · {freshness(s)}
                    </p>
                  ))}
                  <button onClick={() => save(p.list, name)}>保存方案</button>
                  <button onClick={() => csv(p.list, name)}>导出 CSV</button>
                </article>
              );
            })}
          </div>
        </>
      )}
    </details>
  );
}
