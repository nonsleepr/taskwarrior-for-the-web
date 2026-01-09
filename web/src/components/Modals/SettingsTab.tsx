import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { ConfigEditor } from '../ConfigEditor/ConfigEditor';
import { taskService } from '../../services/taskwarrior';

interface SettingsTabProps {
  isActive: boolean;
  onSave: () => void;
  onClose: () => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({ 
  isActive,
  onSave,
  onClose 
}) => {
  const [config, setConfig] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isWasmReady, setIsWasmReady] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);

  // Listen for WASM initialization
  useEffect(() => {
    const checkWasmReady = () => {
      setIsWasmReady(true);
    };
    
    window.addEventListener('taskwarrior-refresh', checkWasmReady);
    
    // Check if already ready
    if (window.Module && window.Module.FS && window.Module.calledRun) {
      setIsWasmReady(true);
    }
    
    return () => {
      window.removeEventListener('taskwarrior-refresh', checkWasmReady);
    };
  }, []);

  useEffect(() => {
    if (isActive && isWasmReady && !hasLoaded) {
      loadConfig();
    }
  }, [isActive, isWasmReady, hasLoaded]);

  const loadConfig = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const content = await taskService.getConfig();
      setConfig(content);
      setHasLoaded(true);
    } catch (err) {
      console.error('[SettingsTab] Failed to load config:', err);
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

  return (
    <div className="h-full flex flex-col">
      {/* Content area */}
      <div className="flex-1 overflow-hidden bg-background p-4 flex flex-col">
        {error && (
          <div className="mb-4 p-3 bg-destructive/10 text-destructive text-xs sm:text-sm border-2 border-destructive flex-shrink-0">
            {error}
          </div>
        )}

        {isLoading && !error ? (
          <div className="flex-1 flex items-center justify-center text-muted-foreground">
            <div className="text-center">
              <div className="mb-2 text-lg">Loading .taskrc...</div>
              <div className="text-xs">Please wait</div>
            </div>
          </div>
        ) : (
          <ConfigEditor
            value={config}
            onChange={setConfig}
            disabled={isLoading}
            className="flex-1 !min-h-0"
          />
        )}
      </div>
      
      {/* Footer */}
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
    </div>
  );
};
