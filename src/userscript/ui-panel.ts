import type { PortalAdapter } from './adapters/types';
import { SCRIPT_VERSION } from './bridge-host';

const ONLINE_PLANNER_URL = 'https://weier1493.github.io/SEU-PrerequisiteCourse/';

function triggerDownloadJson(filename: string, data: unknown): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Mounts a minimal collapsible Shadow DOM floating control widget on the portal page.
 */
export function mountPortalPanel(adapter: PortalAdapter): {
  refresh: () => void;
  showStatus: (msg: string) => void;
} {
  const host = document.createElement('div');
  host.id = 'seu-xuanke-bridge-host';
  host.style.position = 'fixed';
  host.style.right = '16px';
  host.style.bottom = '16px';
  host.style.zIndex = '2147483640';

  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `
    <style>
      * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; }
      .card {
        width: 280px;
        background: #0f172a;
        color: #f8fafc;
        border: 1px solid #334155;
        border-radius: 12px;
        box-shadow: 0 12px 32px rgba(15, 23, 42, 0.35);
        overflow: hidden;
        font-size: 12px;
      }
      .card.collapsed { width: auto; }
      .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding: 9px 12px;
        background: #1e293b;
        cursor: pointer;
        user-select: none;
      }
      .title { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 12px; }
      .dot { width: 8px; height: 8px; border-radius: 999px; background: #22c55e; flex-shrink: 0; }
      .badge {
        font-size: 10px;
        padding: 1px 6px;
        border-radius: 999px;
        background: rgba(34, 197, 94, 0.16);
        color: #86efac;
        border: 1px solid rgba(34, 197, 94, 0.35);
      }
      .body { padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; }
      .collapsed .body { display: none; }
      .meta { color: #cbd5e1; line-height: 1.5; font-size: 11px; }
      .meta strong { color: #f8fafc; }
      .btn {
        width: 100%;
        padding: 7px 10px;
        border-radius: 8px;
        border: 1px solid #475569;
        background: #1e293b;
        color: #f8fafc;
        font-size: 12px;
        font-weight: 500;
        cursor: pointer;
        text-align: left;
        transition: background 0.12s;
      }
      .btn:hover { background: #334155; }
      .btn.primary { background: #2563eb; border-color: #3b82f6; }
      .btn.primary:hover { background: #1d4ed8; }
      .btn:disabled { opacity: 0.6; cursor: wait; }
      .toast {
        font-size: 11px;
        color: #93c5fd;
        background: rgba(37, 99, 235, 0.15);
        border: 1px solid rgba(59, 130, 246, 0.35);
        border-radius: 6px;
        padding: 6px 8px;
        display: none;
        line-height: 1.4;
      }
      .toast.show { display: block; }
      .foot { font-size: 10px; color: #94a3b8; line-height: 1.4; }
    </style>
    <div id="rootCard" class="card">
      <div id="toggleHeader" class="header" title="点击展开/收起">
        <div class="title">
          <span class="dot"></span>
          <span>SEU 选课桥接 v${SCRIPT_VERSION}</span>
        </div>
        <span class="badge">纯只读</span>
      </div>
      <div class="body">
        <div id="metaBox" class="meta">等待学习选课接口…</div>
        <button id="btnOpenOnline" class="btn primary" type="button">打开在线排课器 (GitHub Pages)</button>
        <button id="btnStage1" class="btn" type="button">1. 导出第 1 阶段快照 (JSON)</button>
        <button id="btnExportAll" class="btn" type="button">2. 导出已捕获全部课程 (JSON)</button>
        <button id="btnProbe" class="btn" type="button">3. 复制脱敏接口样本（校准用）</button>
        <div id="toastBox" class="toast"></div>
        <div class="foot">已开启跨标签页联动：打开在线版或本地 xuanke-planner.html 即可触发两阶段按需拉取。绝不调用选课/退选接口。</div>
      </div>
    </div>
  `;

  const card = shadow.getElementById('rootCard')!;
  const header = shadow.getElementById('toggleHeader')!;
  const metaBox = shadow.getElementById('metaBox')!;
  const toastBox = shadow.getElementById('toastBox')!;
  const btnOpenOnline = shadow.getElementById('btnOpenOnline') as HTMLButtonElement;
  const btnStage1 = shadow.getElementById('btnStage1') as HTMLButtonElement;
  const btnExportAll = shadow.getElementById('btnExportAll') as HTMLButtonElement;
  const btnProbe = shadow.getElementById('btnProbe') as HTMLButtonElement;

  btnOpenOnline.addEventListener('click', () => {
    window.open(ONLINE_PLANNER_URL, '_blank', 'noopener');
  });

  const showToast = (msg: string) => {
    toastBox.textContent = msg;
    toastBox.classList.add('show');
  };

  header.addEventListener('click', () => {
    card.classList.toggle('collapsed');
  });

  const refresh = () => {
    const st = adapter.getStatus();
    const tabsText = st.learnedTabs.length > 0 ? st.learnedTabs.join(', ') : '尚未触发（点一下课程栏目即可）';
    metaBox.innerHTML = `已捕获教学班：<strong>${st.capturedCount}</strong> 条<br/>已学习栏目：<strong>${tabsText}</strong>`;
  };

  btnStage1.addEventListener('click', async () => {
    btnStage1.disabled = true;
    showToast('正在只读拉取必选与限选课…');
    try {
      const snap = await adapter.fetchStage1();
      triggerDownloadJson(`seu-stage1-${Date.now()}.json`, snap);
      showToast(`已导出第 1 阶段快照（${snap.sections.length} 条教学班）。`);
      refresh();
    } catch (err) {
      showToast(`拉取失败：${(err as Error).message}`);
    } finally {
      btnStage1.disabled = false;
    }
  });

  btnExportAll.addEventListener('click', () => {
    const snap = adapter.exportCapturedSnapshot();
    triggerDownloadJson(`seu-captured-${Date.now()}.json`, snap);
    showToast(`已导出当前已捕获的 ${snap.sections.length} 条教学班 JSON。`);
  });

  btnProbe.addEventListener('click', async () => {
    const probe = adapter.exportAnonymizedProbe();
    const jsonText = JSON.stringify(probe, null, 2);
    try {
      await navigator.clipboard.writeText(jsonText);
      showToast(`已复制 ${probe.entries.length} 条脱敏接口结构到剪贴板（无学号/Token）。`);
    } catch {
      triggerDownloadJson(`seu-probe-anonymized-${Date.now()}.json`, probe);
      showToast(`已下载脱敏接口样本（${probe.entries.length} 条）。`);
    }
  });

  document.body.appendChild(host);
  refresh();
  return { refresh, showStatus: showToast };
}
