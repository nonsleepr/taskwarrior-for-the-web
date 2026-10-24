import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Terminal } from '@wterm/react';
import type { WTerm } from '@wterm/dom';
import '@wterm/react/css';

import { createPtyBridge, type TerminalPtyBridge } from '@/lib/terminalPty';

interface TerminalTabProps {
  isActive: boolean;
  onTerminalInit: (term: WTerm, pty: TerminalPtyBridge) => void;
}

const isDarkMode = () => {
  if (typeof window === 'undefined') return false;
  return document.documentElement.classList.contains('dark') ||
    window.matchMedia('(prefers-color-scheme: dark)').matches;
};

export const TerminalTab: React.FC<TerminalTabProps> = ({
  isActive,
  onTerminalInit
}) => {
  const wtermRef = useRef<WTerm | null>(null);
  // Created once and wired directly as <Terminal> props, since @wterm/react
  // resyncs WTerm.onData/onBinary to its own props on every render - anything
  // assigned to the instance from outside gets clobbered on the next render.
  const [pty] = useState<TerminalPtyBridge>(() => createPtyBridge());
  const [theme, setTheme] = useState(() => isDarkMode() ? 'tw-dark' : 'tw-light');
  const hasCalledInitRef = useRef(false);

  const handleReady = useCallback((wt: WTerm) => {
    wtermRef.current = wt;
    pty.bind(wt);
    if (hasCalledInitRef.current) return;
    hasCalledInitRef.current = true;
    onTerminalInit(wt, pty);
  }, [onTerminalInit, pty]);

  // Dispose the PTY line discipline when the terminal unmounts
  useEffect(() => () => pty.dispose(), [pty]);

  // Fit and focus the terminal when its tab becomes active. The terminal is
  // mounted off-screen (width 0) before then, so its initial auto-measured
  // size is wrong until we force a re-fit against its real, visible layout.
  useEffect(() => {
    if (isActive && wtermRef.current) {
      const timer = setTimeout(() => {
        wtermRef.current?.fit();
        wtermRef.current?.focus();
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isActive]);

  // Follow Solarized light/dark mode changes
  useEffect(() => {
    const updateTheme = () => setTheme(isDarkMode() ? 'tw-dark' : 'tw-light');

    const observer = new MutationObserver(updateTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class']
    });

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', updateTheme);

    return () => {
      observer.disconnect();
      mediaQuery.removeEventListener('change', updateTheme);
    };
  }, []);

  return (
    <div className="h-full overflow-hidden bg-background p-4 flex flex-col">
      <Terminal
        theme={theme}
        autoResize
        cursorBlink
        onData={pty.onData}
        onBinary={pty.onBinary}
        onResize={pty.onResize}
        onReady={handleReady}
        className="flex-1 border-2 border-border bg-input overflow-hidden"
      />
    </div>
  );
};
