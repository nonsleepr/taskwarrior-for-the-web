import React, { useState, useEffect } from 'react';

import { Settings, Terminal as TerminalIcon, Database, X } from 'lucide-react';
import type { WTerm } from '@wterm/dom';
import type { TerminalPtyBridge } from '@/lib/terminalPty';

import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Kbd } from '@/components/ui/kbd';

import { tuiTabs, tuiTabsList, tuiTabsTrigger, tuiKbd } from '@/lib/tui';
import { SettingsTab } from './SettingsTab';
import { TerminalTab } from './TerminalTab';
import { DataTab } from './DataTab';
import { SETTINGS_TABS, KEYS } from '../../constants';

import type { SettingsTab as SettingsTabType } from '../../constants';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
  onTerminalInit: (term: WTerm, pty: TerminalPtyBridge) => void;
  initialTab?: SettingsTabType;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ 
  isOpen, 
  onClose, 
  onSave, 
  onTerminalInit,
  initialTab = SETTINGS_TABS.SETTINGS
}) => {
  const [activeTab, setActiveTab] = useState<SettingsTabType>(initialTab);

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
      if (e.key === KEYS.ESCAPE) {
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
      
      {/* HUD Panel - always rendered for terminal, just hidden (not off-screen) when closed.
          Keeping its real layout size while closed (instead of moving it off-screen with no
          width constraint) means the terminal measures its true final width from the start,
          since wterm's built-in core doesn't reflow previously-written rows after a resize. */}
      <div 
        className={`fixed inset-0 z-[1000] flex items-center justify-center ${isOpen ? 'animate-in fade-in duration-300' : 'invisible pointer-events-none'}`}
      >
        <div className="bg-card border-2 border-border w-full max-w-6xl m-4 flex flex-col h-[95vh] shadow-2xl">
          {/* Header */}
          <div className="px-4 py-2 bg-card flex justify-between items-center border-b-2 border-border flex-shrink-0">
            <div>
              <h2 className="text-lg md:text-xl font-bold text-accent uppercase tracking-wide">
                {activeTab === SETTINGS_TABS.SETTINGS ? 'Settings' : activeTab === SETTINGS_TABS.TERMINAL ? 'Terminal' : 'Data Management'}
              </h2>
              <p className="text-xs md:text-sm text-muted-foreground mt-1">
                {activeTab === SETTINGS_TABS.SETTINGS 
                  ? 'Edit your .taskrc configuration file' 
                  : activeTab === SETTINGS_TABS.TERMINAL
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
            onValueChange={(value) => setActiveTab(value as SettingsTabType)}
            className={`${tuiTabs} flex-1 flex flex-col min-h-0`}
          >
            <TabsList className={`${tuiTabsList} w-full justify-start gap-2 px-4 border-b-2 border-border rounded-none h-auto bg-muted p-0 flex-shrink-0`}>
              <TabsTrigger 
                value={SETTINGS_TABS.SETTINGS} 
                className={`${tuiTabsTrigger} gap-2`}
              >
                <Settings size={16} />
                Settings
              </TabsTrigger>
              <TabsTrigger 
                value={SETTINGS_TABS.TERMINAL} 
                className={`${tuiTabsTrigger} gap-2`}
              >
                <TerminalIcon size={16} />
                Terminal
                <Kbd className={tuiKbd}>Ctrl+K</Kbd>
              </TabsTrigger>
              <TabsTrigger 
                value={SETTINGS_TABS.DATA} 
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
                className={`h-full overflow-hidden flex flex-col ${activeTab === SETTINGS_TABS.SETTINGS ? '' : 'invisible pointer-events-none absolute inset-0'}`}
              >
                <SettingsTab
                  isActive={activeTab === SETTINGS_TABS.SETTINGS}
                  onSave={onSave}
                  onClose={onClose}
                />
              </div>
              
              {/* Terminal Tab - CRITICAL: Must be in DOM immediately for WASM/PTY to initialize */}
              <div 
                className={`h-full overflow-hidden ${activeTab === SETTINGS_TABS.TERMINAL ? '' : 'invisible pointer-events-none absolute inset-0'}`}
              >
                <TerminalTab
                  isActive={activeTab === SETTINGS_TABS.TERMINAL}
                  onTerminalInit={onTerminalInit}
                />
              </div>

              {/* Data Tab */}
              {activeTab === SETTINGS_TABS.DATA && (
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
