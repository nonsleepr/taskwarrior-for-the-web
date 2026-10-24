import type { WTerm } from '@wterm/dom';
import { openpty } from 'xterm-pty';

/**
 * xterm-pty ships a line discipline (cooked mode: local echo, backspace,
 * Ctrl+C -> SIGINT, etc.) plus a `Slave` that Emscripten's PTY glue talks to.
 * The only xterm.js-specific piece is `Master.activate(xterm)`, which wires
 * the discipline to a concrete `Terminal` instance via `write`/`onData`/
 * `onBinary`/`onResize`. We provide a minimal shim satisfying that interface
 * backed by wterm's `WTerm`, without depending on xterm.js.
 *
 * Important: `@wterm/react`'s `<Terminal>` component resyncs `WTerm.onData`/
 * `onBinary` to its own `onData`/`onBinary` *props* on every render, nulling
 * out anything assigned to the instance from outside. So instead of poking
 * `wterm.onData` directly (which works once, then gets clobbered on the next
 * re-render), this bridge exposes stable `onData`/`onBinary`/`onResize`
 * functions meant to be passed as `<Terminal>` props. `bind()` supplies the
 * live `WTerm` once `onReady` fires, for the write-out direction.
 */
export interface TerminalPtyBridge {
  slave: ReturnType<typeof openpty>['slave'];
  /** Pass directly as the `<Terminal onData={...}>` prop. */
  onData: (data: string) => void;
  /** Pass directly as the `<Terminal onBinary={...}>` prop. */
  onBinary: (data: Uint8Array) => void;
  /** Pass directly as the `<Terminal onResize={...}>` prop. */
  onResize: (cols: number, rows: number) => void;
  /** Call once the terminal's `onReady` fires with its `WTerm` instance. */
  bind(wterm: WTerm): void;
  /** Register an additional raw keystroke listener (xterm.js `onData`-style). */
  onKeystroke(listener: (data: string) => void): { dispose: () => void };
  dispose(): void;
}

export function createPtyBridge(): TerminalPtyBridge {
  const { master, slave } = openpty();
  const keystrokeListeners = new Set<(data: string) => void>();
  const resizeListeners = new Set<(arg: { cols: number; rows: number }) => void>();
  let wtermRef: WTerm | null = null;

  const xtermLikeShim = {
    write(data: Uint8Array, callback?: () => void) {
      wtermRef?.write(data);
      // WTerm.write() is synchronous (no backpressure), so acknowledge immediately.
      callback?.();
    },
    onData(listener: (data: string) => void) {
      keystrokeListeners.add(listener);
      return { dispose: () => keystrokeListeners.delete(listener) };
    },
    onBinary(listener: (data: string) => void) {
      return xtermLikeShim.onData(listener);
    },
    onResize(listener: (arg: { cols: number; rows: number }) => void) {
      resizeListeners.add(listener);
      return { dispose: () => resizeListeners.delete(listener) };
    },
  };

  // Wires: ldisc output -> xtermLikeShim.write, keystrokes -> ldisc, resize -> SIGWINCH.
  master.activate(xtermLikeShim as unknown as Parameters<typeof master.activate>[0]);

  return {
    slave,
    onData: (data: string) => {
      for (const listener of keystrokeListeners) listener(data);
    },
    onBinary: (data: Uint8Array) => {
      const asString = String.fromCharCode(...data);
      for (const listener of keystrokeListeners) listener(asString);
    },
    onResize: (cols: number, rows: number) => {
      for (const listener of resizeListeners) listener({ cols, rows });
    },
    bind(wterm: WTerm) {
      wtermRef = wterm;
      // WTerm has already measured and applied its initial size by the time
      // `onReady` fires, so the `onResize` prop never fires for that first
      // size. Sync the PTY's winsize explicitly so the WASM program sees
      // correct dimensions from its very first ioctl(TIOCGWINSZ).
      for (const listener of resizeListeners) {
        listener({ cols: wterm.cols, rows: wterm.rows });
      }
    },
    onKeystroke: xtermLikeShim.onData,
    dispose: () => {
      master.dispose();
      keystrokeListeners.clear();
      resizeListeners.clear();
      wtermRef = null;
    },
  };
}
