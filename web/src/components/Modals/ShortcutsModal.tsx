import React, { useEffect } from 'react';
import { X, Keyboard } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import { KEYS } from '../../constants';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface ShortcutGroup {
  title: string;
  shortcuts: Array<{
    keys: string;
    description: string;
    isMac?: boolean;
  }>;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ 
  isOpen, 
  onClose 
}) => {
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

  if (!isOpen) return null;

  const isMac = typeof navigator !== 'undefined' && navigator.platform.toUpperCase().indexOf('MAC') >= 0;
  const modKey = isMac ? '⌘' : 'Ctrl';

  const shortcutGroups: ShortcutGroup[] = [
    {
      title: 'General',
      shortcuts: [
        { keys: '?', description: 'Show keyboard shortcuts' },
        { keys: 'Esc', description: 'Close modals / Clear selection' },
      ],
    },
    {
      title: 'Navigation',
      shortcuts: [
        { keys: `${modKey}+,`, description: 'Open Settings' },
        { keys: `${modKey}+K`, description: 'Open Terminal' },
        { keys: '/', description: 'Focus search' },
        { keys: 'j', description: 'Next task (Vim-style)' },
        { keys: 'k', description: 'Previous task (Vim-style)' },
      ],
    },
    {
      title: 'Task Actions',
      shortcuts: [
        { keys: 'n', description: 'Create new task' },
        { keys: 'c', description: 'Toggle show completed tasks' },
        { keys: `${modKey}+R`, description: 'Refresh task list' },
        { keys: `${modKey}+Z`, description: 'Undo last action' },
      ],
    },
  ];

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-background/80 backdrop-blur-sm z-[900] animate-in fade-in duration-200"
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="fixed inset-0 z-[1000] flex items-center justify-center p-4 animate-in fade-in duration-300">
        <div className="bg-card border-2 border-border w-full max-w-2xl shadow-2xl">
          {/* Header */}
          <div className="px-4 py-3 bg-card flex justify-between items-center border-b-2 border-border">
            <div className="flex items-center gap-2">
              <Keyboard className="w-5 h-5 text-accent" />
              <h2 className="text-lg md:text-xl font-bold text-accent uppercase tracking-wide">
                Keyboard Shortcuts
              </h2>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={onClose}
              className="h-8 w-8 p-0 hover:bg-accent/10"
              aria-label="Close (Esc)"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>

          {/* Content */}
          <div className="p-6 max-h-[70vh] overflow-y-auto">
            <div className="space-y-6">
              {shortcutGroups.map((group, idx) => (
                <div key={idx}>
                  <h3 className="text-sm font-bold text-foreground uppercase tracking-wide mb-3 border-b border-border pb-2">
                    {group.title}
                  </h3>
                  <div className="space-y-2">
                    {group.shortcuts.map((shortcut, shortcutIdx) => (
                      <div 
                        key={shortcutIdx}
                        className="flex items-center justify-between py-2 px-3 hover:bg-accent/5 rounded-none transition-colors"
                      >
                        <span className="text-sm text-muted-foreground flex-1">
                          {shortcut.description}
                        </span>
                        <Kbd className="bg-muted text-muted-foreground px-2 py-1 text-xs font-mono border border-border">
                          {shortcut.keys}
                        </Kbd>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Footer note */}
            <div className="mt-6 pt-4 border-t border-border">
              <p className="text-xs text-muted-foreground text-center">
                Single-key shortcuts work when not focused on input fields
              </p>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};
