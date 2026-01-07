import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';
import { taskService } from '../../services/taskwarrior';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSave: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose, onSave }) => {
  const [config, setConfig] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      loadConfig();
    }
  }, [isOpen]);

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

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 z-[2000] flex items-center justify-center p-2 sm:p-4">
      <div className="bg-card rounded-lg shadow-xl w-full max-w-2xl flex flex-col max-h-[95vh] sm:max-h-[90vh]">
        <div className="p-4 sm:p-6 border-b border-border flex justify-between items-center flex-shrink-0">
          <h2 className="text-lg sm:text-xl font-semibold text-accent">Settings</h2>
          <button
            onClick={onClose}
            className="text-secondary hover:text-primary transition-colors focus:outline-none p-1"
          >
            <X size={20} className="sm:w-6 sm:h-6" />
          </button>
        </div>
        
        <div className="p-4 sm:p-6 flex-1 overflow-y-auto min-h-0">
          <p className="mb-2 text-xs sm:text-sm text-secondary">Edit your .taskrc configuration file:</p>
          
          {error && (
            <div className="mb-4 p-3 bg-surface text-sol-red rounded-md text-xs sm:text-sm border border-sol-red">
              {error}
            </div>
          )}

          <textarea
            value={config}
            onChange={(e) => setConfig(e.target.value)}
            spellCheck={false}
            className="w-full h-48 sm:h-64 md:h-80 p-3 sm:p-4 font-mono text-xs sm:text-sm border border-border rounded-md focus:ring-2 focus:ring-accent focus:border-transparent resize-none sm:resize-y bg-background text-primary"
            disabled={isLoading}
          />
        </div>
        
        <div className="p-3 sm:p-4 border-t border-border flex justify-end gap-2 sm:gap-4 bg-surface flex-shrink-0">
          <button
            onClick={onClose}
            className="px-3 sm:px-4 py-2 bg-card border border-border text-primary rounded hover:bg-highlight transition-colors text-xs sm:text-sm font-medium"
            disabled={isLoading}
          >
            Cancel
          </button>
          <button
            onClick={handleSave}
            className="px-3 sm:px-4 py-2 bg-accent text-inverted rounded hover:bg-accent-secondary transition-colors text-xs sm:text-sm font-medium disabled:opacity-50"
            disabled={isLoading}
          >
            {isLoading ? 'Saving...' : 'Save & Reload'}
          </button>
        </div>
      </div>
    </div>
  );
};