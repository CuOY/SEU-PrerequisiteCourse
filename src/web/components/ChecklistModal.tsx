import { useState } from 'react';
import {
  COURSE_NATURE_LABELS,
  generateCheatSheetText,
  generateSelectionCsv,
  sortSectionsForChecklist,
  type BatchMeta,
  type TeachingSection,
} from '@core/index';
import { Check, ClipboardCopy, Download, X } from 'lucide-react';

interface ChecklistModalProps {
  open: boolean;
  planName: string;
  meta: BatchMeta;
  sections: TeachingSection[];
  onClose: () => void;
}

export function ChecklistModal({
  open,
  planName,
  meta,
  sections,
  onClose,
}: ChecklistModalProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (!open) return null;

  const ordered = sortSectionsForChecklist(sections);
  const totalCredits =
    Math.round(ordered.reduce((sum, s) => sum + s.credits, 0) * 100) / 100;

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1800);
    }
  };

  const handleDownloadCsv = () => {
    const csv = generateSelectionCsv(ordered, planName, meta);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${planName.replace(/[^\w\u4e00-\u9fa5-]+/g, '_')}_选课清单.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              选课操作备忘清单 · {planName}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              共 {ordered.length} 门课程 · 合计 {totalCredits} 学分 · 按「必修 → 体育 → 限选 → 任选 → 通选」排序，开选时可逐行复制课程号快速检索
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {ordered.length === 0 ? (
            <div className="text-center py-10 text-sm text-slate-500">当前方案尚未选择任何课程。</div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 rounded-xl">
              <table className="w-full text-left text-xs border-collapse min-w-[680px]">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">性质</th>
                    <th className="px-3 py-2.5 font-semibold">课程号 / 班号</th>
                    <th className="px-3 py-2.5 font-semibold">课程名称</th>
                    <th className="px-3 py-2.5 font-semibold">教师</th>
                    <th className="px-3 py-2.5 font-semibold">学分</th>
                    <th className="px-3 py-2.5 font-semibold">时间与地点</th>
                    <th className="px-3 py-2.5 font-semibold text-right">快捷复制</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {ordered.map((sec) => {
                    const quickCode = `${sec.courseCode}`;
                    const isCopied = copiedKey === sec.id;
                    return (
                      <tr key={sec.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-medium text-[11px]">
                            {COURSE_NATURE_LABELS[sec.nature]}
                          </span>
                        </td>
                        <td className="px-3 py-2.5 font-mono whitespace-nowrap">
                          <span className="font-semibold text-slate-900">{sec.courseCode}</span>{' '}
                          <span className="text-blue-700 font-semibold">[{sec.sectionNo}]</span>
                        </td>
                        <td className="px-3 py-2.5 font-medium text-slate-900">
                          {sec.courseName}
                          {sec.sportName ? (
                            <span className="ml-1 text-emerald-700">({sec.sportName})</span>
                          ) : null}
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap text-slate-700">
                          {sec.teachers.join('、') || '未安排教师'}
                        </td>
                        <td className="px-3 py-2.5 tabular-nums">{sec.credits}</td>
                        <td className="px-3 py-2.5 text-slate-600 max-w-[260px]">
                          {sec.rawTimePlace}
                        </td>
                        <td className="px-3 py-2.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => copyText(sec.id, quickCode)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-[11px] font-medium text-slate-700 cursor-pointer"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-600" />
                                已复制
                              </>
                            ) : (
                              <>
                                <ClipboardCopy className="w-3 h-3" />
                                复制课号
                              </>
                            )}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs text-slate-500">
            CSV 已使用 UTF-8 BOM 编码，Windows Excel 双击打开不乱码。
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => copyText('__all__', generateCheatSheetText(ordered, planName, meta))}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              {copiedKey === '__all__' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  已复制全部备忘
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  一键复制全部备忘
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              导出 UTF-8 CSV
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
