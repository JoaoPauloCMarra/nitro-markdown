// NitroUI defines no __DEV__; an app that wants dev diagnostics sets it on globalThis.
export const isDev = (): boolean =>
  (globalThis as { __DEV__?: unknown }).__DEV__ === true;
