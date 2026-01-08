import React, { useState, useEffect } from 'react';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Kbd } from '@/components/ui/kbd';
import { Settings, Terminal as TerminalIcon, Database, X } from 'lucide-react';
import { Terminal as XTerm } from 'xterm';
import { tuiTabs, tuiTabsList, tuiTabsTrigger, tuiKbd } from '@/lib/tui';
import { SettingsTab } from './SettingsTab';
import { TerminalTab } from './TerminalTab';
import { DataTab } from './DataTab';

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

  // Update active tab when initialTab prop changes
  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
    }
  }, [isOpen, initialTab]);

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
      
      {/* HUD Panel - always rendered for terminal, just positioned off-screen when closed */}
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
              {/* Settings Tab */}
              <div 
                className={`h-full overflow-hidden flex flex-col ${activeTab === 'settings' ? '' : 'invisible pointer-events-none absolute inset-0'}`}
              >
                <SettingsTab
                  isActive={activeTab === 'settings'}
                  onSave={onSave}
                  onClose={onClose}
                />
              </div>
              
              {/* Terminal Tab - CRITICAL: Must be in DOM immediately for WASM/PTY to initialize */}
              <div 
                className={`h-full overflow-hidden ${activeTab === 'terminal' ? '' : 'invisible pointer-events-none absolute inset-0'}`}
              >
                <TerminalTab
                  isActive={activeTab === 'terminal'}
                  onTerminalInit={onTerminalInit}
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
        </div>
      </div>
    </>
  );
};
