import './gm-types';
import { SeuNewxkAdapter } from './adapters/seu-newxk';
import type { PortalAdapter } from './adapters/types';
import { startPortalBridgeHost, startWebBridgeRelay } from './bridge-host';
import { mountPortalPanel } from './ui-panel';

const ADAPTERS: PortalAdapter[] = [new SeuNewxkAdapter()];

function onDomReady(cb: () => void): void {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', cb, { once: true });
  } else {
    cb();
  }
}

function bootstrap(): void {
  const matchedAdapter = ADAPTERS.find((a) => a.matchesLocation(window.location));

  if (matchedAdapter) {
    let panelRef: { refresh: () => void; showStatus: (msg: string) => void } | null = null;
    let bridgeRef: { pushHeartbeat: () => void } | null = null;

    // Install passive read-only XHR/Fetch sniffer immediately at document-start
    matchedAdapter.installNetworkTap(() => {
      panelRef?.refresh();
      bridgeRef?.pushHeartbeat();
    });

    bridgeRef = startPortalBridgeHost(matchedAdapter, (msg) => {
      panelRef?.showStatus(msg);
      panelRef?.refresh();
    });

    onDomReady(() => {
      if (document.body) {
        panelRef = mountPortalPanel(matchedAdapter);
      }
    });
    return;
  }

  // On non-portal pages, ONLY activate relay if the page explicitly declares xuanke-planner-app meta tag
  onDomReady(() => {
    startWebBridgeRelay();
  });
}

bootstrap();
