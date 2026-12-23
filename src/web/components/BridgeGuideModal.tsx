import { useState } from 'react';
import type { BridgeClientState } from '@web/bridge/client';
import {
  CheckCircle2,
  FileJson,
  Radio,
  RefreshCw,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';

interface BridgeGuideModalProps {
  open: boolean;
  bridgeState: BridgeClientState;
  onRefreshHandshake: () => void;
  onPingPortal: () => Promise<string>;
  onExportProbe: () => Promise<void>;
  onClose: () => void;
}

export function BridgeGuideModal({
  open,
  bridgeState,
  onRefreshHandshake,
  onPingPortal,
  onExportProbe,
  onClose,
}: BridgeGuideModalProps) {
  const [probeMsg, setProbeMsg] = useState<string | null>(null);
  const [probing, setProbing] = useState(false);
  const [pinging, setPinging] = useState(false);

  if (!open) return null;

  const handlePing = async () => {
    setPinging(true);
    setProbeMsg(null);
    try {
      const info = await onPingPortal();
      setProbeMsg(info);
    } catch (err) {
      setProbeMsg(`双向连通测试失败：${(err as Error).message}`);
    } finally {
      setPinging(false);
    }
  };

  const handleProbe = async () => {
    setProbing(true);
    setProbeMsg(null);
    try {
      await onExportProbe();
      setProbeMsg('已复制/下载脱敏接口样本 JSON（不含学号与 Token），可用于校准 SEU 适配器字段。');
    } catch (err) {
      setProbeMsg(`获取失败：${(err as Error).message}`);
    } finally {
      setProbing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-blue-600" />
            <h2 className="text-base font-bold text-slate-900">油猴桥接诊断与安装指引</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-700">
          {/* Live status cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-slate-200 p-3 bg-slate-50/70">
              <div className="text-[11px] text-slate-500">当前运行模式</div>
              <div className="mt-1 font-semibold text-slate-900">
                {bridgeState.isFileProtocol ? '本地离线 HTML (file://)' : 'HTTP / GitHub Pages'}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3 bg-slate-50/70">
              <div className="text-[11px] text-slate-500">Tampermonkey 桥接</div>
              <div className="mt-1 font-semibold flex items-center gap-1">
                {bridgeState.userscriptInstalled ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">
                      已注入 (v{bridgeState.userscriptVersion})
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5 text-rose-500" />
                    <span className="text-rose-600">未检测到</span>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 p-3 bg-slate-50/70">
              <div className="text-[11px] text-slate-500">东大选课页标签</div>
              <div className="mt-1 font-semibold flex items-center gap-1">
                {bridgeState.portalOnline ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span className="text-emerald-700">
                      在线（已捕获 {bridgeState.heartbeat?.capturedCount ?? 0} 条）
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="w-3.5 h-3.5 text-amber-500" />
                    <span className="text-amber-700">未检测到在线选课页</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {bridgeState.isFileProtocol && !bridgeState.userscriptInstalled && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950 space-y-1">
              <div className="font-semibold">检测到你正在双击本地 HTML 文件（file://）</div>
              <p className="leading-relaxed">
                Chrome / Edge 默认禁止 Tampermonkey 注入本地文件网页。如需启用两阶段实时联动，请打开浏览器扩展管理页 → 点击 <strong>Tampermonkey 详细信息</strong> → 打开{' '}
                <strong>「允许访问文件网址」</strong>，然后刷新本页面。
              </p>
              <p className="text-[11px] text-amber-900/80">
                如果你不想改此权限，也可以直接访问免配置在线版{' '}
                <a
                  href="https://weier1493.github.io/SEU-PrerequisiteCourse/"
                  target="_blank"
                  rel="noreferrer"
                  className="underline font-semibold"
                >
                  weier1493.github.io/SEU-PrerequisiteCourse
                </a>
                ，或在选课页油猴浮窗导出 JSON 再导入本页。
              </p>
            </div>
          )}

          {/* 3-step guide */}
          <div className="rounded-xl border border-slate-200 p-4 space-y-2.5">
            <div className="font-semibold text-slate-900">Release 离线包 3 步使用流程</div>
            <ol className="list-decimal list-inside space-y-1.5 leading-relaxed">
              <li>
                安装浏览器扩展 <strong>Tampermonkey（篡改猴）</strong>，在扩展详情中开启
                <strong>「允许用户脚本」</strong>（本地双击版另需开启
                <strong>「允许访问文件网址」</strong>）。
              </li>
              <li>
                将 Release 中的{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 font-mono">
                  seu-xuanke-bridge.user.js
                </code>{' '}
                拖入浏览器完成安装。
              </li>
              <li>
                在浏览器正常登录{' '}
                <code className="px-1 py-0.5 rounded bg-slate-100 font-mono">
                  https://newxk.urp.seu.edu.cn/
                </code>
                （打开一次“系统推荐课程”让脚本学习接口模板），再回到本排课器执行第 1 / 第 2 阶段拉取。
              </li>
            </ol>
          </div>

          {/* Read-only commitment & probe button */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-3.5 space-y-2">
            <div className="font-semibold text-emerald-950 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              安全与只读边界说明
            </div>
            <p className="text-emerald-900/85 leading-relaxed">
              脚本内置只读白名单保护，绝不触碰任何选课、抢课、退选或提交接口；所有数据仅在你的浏览器本地流转，不会上传到任何第三方服务器。
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={onRefreshHandshake}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 font-medium hover:bg-slate-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                重新检测桥接
              </button>
              <button
                type="button"
                disabled={!bridgeState.portalOnline || pinging}
                onClick={handlePing}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-medium hover:bg-emerald-700 disabled:opacity-40 cursor-pointer"
              >
                <Radio className="w-3.5 h-3.5" />
                {pinging ? '测试中…' : '测试双向连通 (PING)'}
              </button>
              <button
                type="button"
                disabled={!bridgeState.portalOnline || probing}
                onClick={handleProbe}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 text-white font-medium hover:bg-slate-800 disabled:opacity-40 cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5" />
                {probing ? '正在获取…' : '导出脱敏接口样本（校准 SEU 适配器）'}
              </button>
            </div>
            {probeMsg && <div className="text-[11px] text-blue-700 pt-1">{probeMsg}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}
