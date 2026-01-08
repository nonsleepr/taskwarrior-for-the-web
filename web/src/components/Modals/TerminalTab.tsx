import React, { useEffect, useRef } from 'react';
import { Terminal as XTerm } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import 'xterm/css/xterm.css';

interface TerminalTabProps {
  isActive: boolean;
  onTerminalInit: (term: XTerm) => void;
}

export const TerminalTab: React.FC<TerminalTabProps> = ({ 
  isActive,
  onTerminalInit 
}) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);
  const hasCalledInitRef = useRef(false);

  // Detect dark mode
  const isDarkMode = () => {
    if (typeof window !== 'undefined') {
      return document.documentElement.classList.contains('dark') ||
        window.matchMedia('(prefers-color-scheme: dark)').matches;
    }
    return false;
  };

  // Get Solarized theme colors based on mode
  const getTerminalTheme = () => {
    const dark = isDarkMode();
    
    if (dark) {
      return {
        background: '#002b36',
        foreground: '#839496',
        cursor: '#268bd2',
        cursorAccent: '#002b36',
        black: '#073642',
        red: '#dc322f',
        green: '#859900',
        yellow: '#b58900',
        blue: '#268bd2',
        magenta: '#d33682',
        cyan: '#2aa198',
        white: '#eee8d5',
        brightBlack: '#002b36',
        brightRed: '#cb4b16',
        brightGreen: '#586e75',
        brightYellow: '#657b83',
        brightBlue: '#839496',
        brightMagenta: '#6c71c4',
        brightCyan: '#93a1a1',
        brightWhite: '#fdf6e3'
      };
    } else {
      return {
        background: '#fdf6e3',
        foreground: '#657b83',
        cursor: '#268bd2',
        cursorAccent: '#fdf6e3',
        black: '#073642',
        red: '#dc322f',
        green: '#859900',
        yellow: '#b58900',
        blue: '#268bd2',
        magenta: '#d33682',
        cyan: '#2aa198',
        white: '#eee8d5',
        brightBlack: '#002b36',
        brightRed: '#cb4b16',
        brightGreen: '#586e75',
        brightYellow: '#657b83',
        brightBlue: '#839496',
        brightMagenta: '#6c71c4',
        brightCyan: '#93a1a1',
        brightWhite: '#fdf6e3'
      };
    }
  };

  // Shared fit function - MUST be defined before terminal initialization
  const performFit = React.useCallback(() => {
    if (!xtermRef.current || !fitAddonRef.current || !terminalRef.current) return;

    try {
      if (terminalRef.current.offsetParent && terminalRef.current.clientWidth > 0) {
        fitAddonRef.current.fit();
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes('dimensions') && !msg.includes('undefined')) {
        console.warn('Terminal fit failed:', e);
      }
    }
  }, []);

  // Initialize terminal immediately on mount (even if tab is not active)
  // This is required because WASM needs PTY to be ready before it initializes
  useEffect(() => {
    if (!terminalRef.current || xtermRef.current || hasCalledInitRef.current) {
      return;
    }

    hasCalledInitRef.current = true;

    const theme = getTerminalTheme();
    const term = new XTerm({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: '"Courier New", "Courier", "Lucida Console", "Monaco", monospace',
      theme
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    
    term.open(terminalRef.current);
    
    xtermRef.current = term;
    fitAddonRef.current = fitAddon;

    const resizeObserver = new ResizeObserver(() => {
      requestAnimationFrame(performFit);
    });

    if (terminalRef.current) {
      resizeObserver.observe(terminalRef.current);
    }

    // Initialize PTY and WASM
    onTerminalInit(term);
    
    setTimeout(() => requestAnimationFrame(performFit), 100);

    return () => {
      resizeObserver.disconnect();
      term.dispose();
      xtermRef.current = null;
      fitAddonRef.current = null;
    };
  }, [onTerminalInit, performFit]);

  // Fit terminal when tab becomes active
  useEffect(() => {
    if (isActive && xtermRef.current) {
      const timer = setTimeout(() => {
        if (!xtermRef.current) return;
        try {
          if (terminalRef.current?.offsetParent) {
            xtermRef.current.focus();
            performFit();
          }
        } catch (e) {
          console.warn('Failed to focus terminal:', e);
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isActive, performFit]);

  // Listen for theme changes
  useEffect(() => {
    if (!xtermRef.current) return;

    const updateTheme = () => {
      if (xtermRef.current) {
        const theme = getTerminalTheme();
        xtermRef.current.options.theme = theme;
      }
    };

    const observer = new MutationObserver(updateTheme);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['class']
    });

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = () => updateTheme();
    mediaQuery.addEventListener('change', handleChange);

    return () => {
      observer.disconnect();
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  return (
    <div className="h-full overflow-hidden bg-background p-4 flex flex-col">
      <div 
        ref={terminalRef}
        className="flex-1 border-2 border-border bg-input overflow-hidden"
      />
    </div>
  );
};
