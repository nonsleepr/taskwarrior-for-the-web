import React, { useEffect, useRef, useCallback } from 'react';
import { Terminal as XTerm } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import { X } from 'lucide-react';
import 'xterm/css/xterm.css';

interface TerminalProps {
  isOpen: boolean;
  onClose: () => void;
  onInit: (term: XTerm) => void;
}

export const Terminal: React.FC<TerminalProps> = ({ isOpen, onClose, onInit }) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const xtermRef = useRef<XTerm | null>(null);
  const fitAddonRef = useRef<FitAddon | null>(null);

  // Shared fit function to be used in effects
  const performFit = useCallback(() => {
    if (!xtermRef.current || !fitAddonRef.current || !terminalRef.current) return;

    try {
      // Only fit if the terminal is visible and has dimensions
      // We check offsetParent for visibility and clientWidth for dimensions
      if (terminalRef.current.offsetParent && terminalRef.current.clientWidth > 0) {
        fitAddonRef.current.fit();
      }
    } catch (e) {
      // Suppress the specific "dimensions" error from xterm-addon-fit which can happen
      // when the renderer isn't fully ready yet, even if the DOM element is visible.
      // This is a known issue with xterm-addon-fit in some race conditions.
      const msg = e instanceof Error ? e.message : String(e);
      if (!msg.includes('dimensions') && !msg.includes('undefined')) {
        console.warn('Terminal fit failed:', e);
      }
    }
  }, []);

  useEffect(() => {
    if (!terminalRef.current || xtermRef.current) return;

    // Initialize xterm.js
    const term = new XTerm({
      cursorBlink: true,
      fontSize: 14,
      fontFamily: '"Cascadia Code", "Courier New", monospace',
      theme: {
        background: '#1e1e2e',
        foreground: '#e0e0e0',
        cursor: '#00ff88',
        black: '#000000',
        red: '#ff5555',
        green: '#00ff88',
        yellow: '#ffff55',
        blue: '#5555ff',
        magenta: '#ff55ff',
        cyan: '#55ffff',
        white: '#e0e0e0'
      }
    });

    const fitAddon = new FitAddon();
    term.loadAddon(fitAddon);
    
    term.open(terminalRef.current);
    
    xtermRef.current = term;
    fitAddonRef.current = fitAddon;

    // Use ResizeObserver to handle terminal resizing and visibility changes
    const resizeObserver = new ResizeObserver(() => {
      // Defer to next frame to ensure DOM is ready
      requestAnimationFrame(performFit);
    });

    if (terminalRef.current) {
      resizeObserver.observe(terminalRef.current);
    }

    // Initial fit - wait a bit for renderer to be ready
    setTimeout(() => requestAnimationFrame(performFit), 0);

    // Notify parent
    onInit(term);

    return () => {
      resizeObserver.disconnect();
      term.dispose();
      xtermRef.current = null;
      fitAddonRef.current = null;
    };
  }, [onInit, performFit]);

  useEffect(() => {
    if (isOpen && xtermRef.current) {
      // Give the browser a moment to render the container visible before focusing
      const timer = setTimeout(() => {
        if (!xtermRef.current) return;
        try {
          if (terminalRef.current?.offsetParent) {
            xtermRef.current.focus();
            // Explicitly call fit when opening, just in case ResizeObserver didn't catch it
            // or if the dimensions settled after the observer fired.
            performFit();
          }
        } catch (e) {
          console.warn('Failed to focus terminal:', e);
        }
      }, 50);
      return () => clearTimeout(timer);
    }
  }, [isOpen, performFit]);

  // We hide it with CSS instead of unmounting to preserve state/connection
  return (
    <div className={`fixed inset-0 bg-black/50 z-[1000] flex flex-col items-center justify-center backdrop-blur-[2px] ${isOpen ? '' : 'hidden'}`}>
      <div className="w-[90%] h-[80%] bg-[#1e1e2e] rounded-lg shadow-2xl flex flex-col overflow-hidden border border-gray-700">
        <div className="px-4 py-2 bg-[#2d2d44] flex justify-between items-center border-b border-gray-700 text-gray-300 font-mono">
          <span>Taskwarrior Terminal</span>
          <button 
            onClick={onClose}
            className="text-red-400 hover:text-red-300 transition-colors focus:outline-none"
          >
            <X size={24} />
          </button>
        </div>
        <div ref={terminalRef} className="flex-1 p-2 overflow-hidden bg-[#1e1e2e]" />
      </div>
    </div>
  );
};