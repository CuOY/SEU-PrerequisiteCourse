declare global {
  function GM_setValue<T = unknown>(name: string, value: T): void;
  function GM_getValue<T = unknown>(name: string, defaultValue?: T): T;
  function GM_deleteValue(name: string): void;
  function GM_addValueChangeListener<T = unknown>(
    name: string,
    callback: (name: string, oldValue: T, newValue: T, remote: boolean) => void,
  ): number;
  function GM_removeValueChangeListener(listenerId: number): void;
  const unsafeWindow: Window & typeof globalThis;
}

export {};
