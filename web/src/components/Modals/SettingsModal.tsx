import React, { useState, useEffect, useRef } from 'react';
import { taskService } from '../../services/taskwarrior';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Kbd } from '@/components/ui/kbd';
import { Settings, Terminal as TerminalIcon, Database, X } from 'lucide-react';
import { Terminal as XTerm } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';
import { tuiTabs, tuiTabsList, tuiTabsTrigger, tuiKbd } from '@/lib/tui';
import { DataTab } from './DataTab';
import 'xterm/css/xterm.css';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
  onTerminalInit: (term: XTerm) => void;
  initialTab?: 'settings' | 'terminal' | 'data';
}

type TabType = 'settings' | 'terminal' | 'data';

export const SettingsModal: React.FC<SettingsModalProps> = ({ 
  isOpen, 
  onClose, 
  onSave, 
  onTerminalInit,
  initialTab = 'settings'
}) => {
  const [activeTab, setActiveTab] = useState<TabType>(initialTab);
  const [config, setConfig] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Terminal refs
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

  // Initialize terminal immediately on mount (even if modal is closed)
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

  // Update active tab when initialTab prop changes
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (isOpen && activeTab === 'settings') {
      loadConfig();
    }
  }, [isOpen, activeTab]);

  const loadConfig = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const content = await taskService.getConfig();
      setConfig(content);
    } catch (err) {
      console.error('Failed to load config:', err);
      setError('Failed to load configuration');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSave = async () => {
    setIsLoading(true);
    setError(null);
    try {
      await taskService.saveConfig(config);
      onSave();
      onClose();
    } catch (err) {
      console.error('Failed to save config:', err);
      setError('Failed to save configuration');
    } finally {
      setIsLoading(false);
    }
  };

  // Fit terminal when switching to terminal tab
  useEffect(() => {
    if (isOpen && activeTab === 'terminal' && xtermRef.current) {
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
  }, [isOpen, activeTab, performFit]);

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

  // Handle Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  return (
    <>
      {/* Backdrop - only show when open */}
      {isOpen && (
        <div 
          className="fixed inset-0 bg-background/80 backdrop-blur-sm z-[900] animate-in fade-in duration-200"
          onClick={onClose}
        />
      )}
      
      {/* HUD Panel - always rendered, just positioned off-screen when closed */}
      <div 
        className={`fixed z-[1000] flex items-center justify-center ${isOpen ? 'inset-0 animate-in fade-in duration-300' : 'pointer-events-none'}`}
        style={!isOpen ? { top: '-9999px', left: '-9999px' } : undefined}
      >
        <div className="bg-card border-2 border-border w-full max-w-6xl m-4 flex flex-col h-[95vh] shadow-2xl">
          {/* Header */}
          <div className="px-4 py-2 bg-card flex justify-between items-center border-b-2 border-border flex-shrink-0">
            <div>
              <h2 className="text-lg md:text-xl font-bold text-accent uppercase tracking-wide">
                {activeTab === 'settings' ? 'Settings' : activeTab === 'terminal' ? 'Terminal' : 'Data Management'}
              </h2>
              <p className="text-xs md:text-sm text-muted-foreground mt-1">
                {activeTab === 'settings' 
                  ? 'Edit your .taskrc configuration file' 
                  : activeTab === 'terminal'
                  ? 'Taskwarrior Interactive Shell'
                  : 'Import, Export, and Manage Your Tasks'}
              </p>
            </div>
            <button 
              onClick={onClose}
              className="text-destructive hover:text-destructive/80 transition-colors focus:outline-none border-2 border-destructive px-3 py-1 hover:bg-destructive/10"
              title="Close (Esc)"
            >
              <X size={20} />
            </button>
          </div>

          {/* Tabs */}
          <Tabs 
            value={activeTab} 
            onValueChange={(value) => setActiveTab(value as TabType)}
            className={`${tuiTabs} flex-1 flex flex-col min-h-0`}
          >
            <TabsList className={`${tuiTabsList} w-full justify-start gap-2 px-4 border-b-2 border-border rounded-none h-auto bg-muted p-0 flex-shrink-0`}>
              <TabsTrigger 
                value="settings" 
                className={`${tuiTabsTrigger} gap-2`}
              >
                <Settings size={16} />
                Settings
              </TabsTrigger>
              <TabsTrigger 
                value="terminal" 
                className={`${tuiTabsTrigger} gap-2`}
              >
                <TerminalIcon size={16} />
                Terminal
                <Kbd className={tuiKbd}>Ctrl+K</Kbd>
              </TabsTrigger>
              <TabsTrigger 
                value="data" 
                className={`${tuiTabsTrigger} gap-2`}
              >
                <Database size={16} />
                Data
              </TabsTrigger>
            </TabsList>
            
            {/* Content - unified structure for all tabs */}
            <div className="flex-1 min-h-0 relative">
              {/* Settings content - same structure as terminal */}
              <div 
                className={`h-full overflow-hidden bg-background p-4 flex flex-col ${activeTab === 'settings' ? '' : 'invisible pointer-events-none absolute inset-0'}`}
              >
                {error && (
                  <div className="mb-4 p-3 bg-destructive/10 text-destructive text-xs sm:text-sm border-2 border-destructive flex-shrink-0">
                    {error}
                  </div>
                )}

                <Textarea
                  value={config}
                  onChange={(e) => setConfig(e.target.value)}
                  spellCheck={false}
                  className="w-full flex-1 !min-h-0 font-mono text-xs sm:text-sm resize-none"
                  disabled={isLoading}
                />
              </div>
              
              {/* Terminal - CRITICAL: Must be in DOM immediately for WASM/PTY to initialize */}
              <div 
                className={`h-full overflow-hidden bg-background p-4 flex flex-col ${activeTab === 'terminal' ? '' : 'invisible pointer-events-none absolute inset-0'}`}
              >
                <div 
                  ref={terminalRef}
                  className="flex-1 border-2 border-border bg-input overflow-hidden"
                />
              </div>

              {/* Data Tab */}
              {activeTab === 'data' && (
                <div className="h-full overflow-hidden">
                  <DataTab onDataChange={onSave} />
                </div>
              )}
            </div>
          </Tabs>
          
          {/* Footer - only render on settings tab */}
          {activeTab === 'settings' && (
            <div className="px-4 py-2 bg-card border-t-2 border-border flex gap-2 justify-end flex-shrink-0">
              <Button
                onClick={onClose}
                variant="outline"
                disabled={isLoading}
              >
                Cancel
              </Button>
              <Button
                onClick={handleSave}
                disabled={isLoading}
              >
                {isLoading ? 'Saving...' : 'Save & Reload'}
              </Button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};