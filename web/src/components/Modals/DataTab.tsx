import React, { useState, useRef, useEffect } from 'react';
import { Download, Upload, Database, AlertTriangle, CheckCircle } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogPortal,
  AlertDialogOverlay,
} from '@/components/ui/alert-dialog';

import { taskService } from '../../services/taskwarrior';

interface DataTabProps {
  onDataChange: () => void;
}

export const DataTab: React.FC<DataTabProps> = ({ onDataChange }) => {
  const [isExporting, setIsExporting] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSuccess, setImportSuccess] = useState<string | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isWipeDialogOpen, setIsWipeDialogOpen] = useState(false);
  const [wipeConfirmText, setWipeConfirmText] = useState('');
  const [isWiping, setIsWiping] = useState(false);
  const [wipeSuccess, setWipeSuccess] = useState(false);
  const [hasData, setHasData] = useState(true);
  
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Check if there's data to wipe
  useEffect(() => {
    const checkData = async () => {
      try {
        const jsonData = await taskService.exportTasks();
        const tasks = JSON.parse(jsonData);
        setHasData(tasks.length > 0);
      } catch (err) {
        console.error('[DataTab] Failed to check data:', err);
        setHasData(true); // Assume data exists on error
      }
    };

    checkData();

    // Listen for task changes to update hasData
    const handleRefresh = () => checkData();
    window.addEventListener('taskwarrior-refresh', handleRefresh);
    
    return () => {
      window.removeEventListener('taskwarrior-refresh', handleRefresh);
    };
  }, []);

  const handleExport = async () => {
    setIsExporting(true);
    setExportError(null);
    setExportSuccess(null);

    try {
      const jsonData = await taskService.exportTasks();
      const tasks = JSON.parse(jsonData);
      
      // Create blob and download
      const blob = new Blob([jsonData], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tasks-export-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      
      setExportSuccess(`Successfully exported ${tasks.length} task${tasks.length !== 1 ? 's' : ''}`);
    } catch (err) {
      console.error('[DataTab] Export failed:', err);
      setExportError('Failed to export tasks');
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileSelect = (file: File) => {
    if (file.type !== 'application/json' && !file.name.endsWith('.json')) {
      setImportError('Please select a valid JSON file');
      return;
    }
    setSelectedFile(file);
    setImportError(null);
    setImportSuccess(null);
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    const file = e.dataTransfer.files?.[0];
    if (file) {
      handleFileSelect(file);
    }
  };

   const handleImport = async () => {
     if (!selectedFile) return;

     setIsImporting(true);
     setImportError(null);
     setImportSuccess(null);

      try {
        const fileContent = await selectedFile.text();
        const result = await taskService.importTasks(fileContent);
        
        // Log the result for debugging
        console.log('[DataTab] Import result:', result);
        
        // Handle the import result - show both successes and errors
        if (result.imported > 0) {
          setImportSuccess(`Successfully imported ${result.imported} task${result.imported !== 1 ? 's' : ''}`);
          onDataChange();
          window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
        }
        
        if (result.errors.length > 0) {
          // Show errors with more detail
          const errorMessage = result.errors.length === 1 
            ? `${result.errors[0]}`
            : `${result.errors.length} error(s) occurred:\n${result.errors.map((e, i) => `${i + 1}. ${e}`).join('\n')}`;
          setImportError(errorMessage);
        }
        
        if (result.imported === 0 && result.errors.length === 0) {
          setImportError('No tasks were imported. Please check your JSON file.');
        }
        
        // Clear the file selection
        setSelectedFile(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = '';
        }
      } catch (err) {
        console.error('[DataTab] Import failed:', err);
        const errorMsg = err instanceof Error ? err.message : 'Failed to import tasks';
        setImportError(errorMsg);
      } finally {
        setIsImporting(false);
      }
   };

  const handleWipeConfirm = async () => {
    setIsWiping(true);
    setWipeSuccess(false);
    
    try {
      await taskService.wipeDatabase();
      setIsWipeDialogOpen(false);
      setWipeConfirmText('');
      setWipeSuccess(true);
      setHasData(false);
      onDataChange();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (err) {
      console.error('[DataTab] Wipe failed:', err);
    } finally {
      setIsWiping(false);
    }
  };

  const isWipeConfirmValid = wipeConfirmText.trim().toUpperCase() === 'DELETE ALL';

  return (
    <div className="h-full overflow-auto bg-background p-6 space-y-8">
      {/* Export Section */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b-2 border-border">
          <Download size={20} className="text-accent" />
          <h3 className="text-lg font-bold text-accent uppercase tracking-wide">Export Tasks</h3>
        </div>
        
        <p className="text-sm text-muted-foreground">
          Download all your tasks as a JSON file for backup or transfer.
        </p>

        {exportSuccess && (
          <div className="p-3 bg-green-900/20 text-green-400 text-sm border-2 border-green-600">
            {exportSuccess}
          </div>
        )}

        {exportError && (
          <div className="p-3 bg-destructive/10 text-destructive text-sm border-2 border-destructive">
            {exportError}
          </div>
        )}

        <Button 
          onClick={handleExport} 
          disabled={isExporting}
          className="gap-2"
        >
          <Download size={16} />
          {isExporting ? 'Exporting...' : 'Download Tasks (JSON)'}
        </Button>
      </div>

      {/* Import Section */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b-2 border-border">
          <Upload size={20} className="text-accent" />
          <h3 className="text-lg font-bold text-accent uppercase tracking-wide">Import Tasks</h3>
        </div>
        
        <p className="text-sm text-muted-foreground">
          Upload a JSON file to import tasks. Tasks will be merged with your existing data.
        </p>

        {importSuccess && (
          <div className="p-3 bg-green-900/20 text-green-400 text-sm border-2 border-green-600">
            {importSuccess}
          </div>
        )}

         {importError && (
           <div className="p-3 bg-destructive/10 text-destructive text-sm border-2 border-destructive space-y-1">
             {importError.split('\n').map((line, idx) => (
               <div key={idx}>{line}</div>
             ))}
           </div>
         )}

        {/* Drag & Drop Zone */}
        <div
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`
            border-2 border-dashed rounded-none p-8 text-center cursor-pointer
            transition-colors
            ${isDragging 
              ? 'border-accent bg-accent/10' 
              : 'border-border hover:border-accent/50 hover:bg-accent/5'
            }
          `}
        >
          <Upload size={48} className="mx-auto mb-4 text-muted-foreground" />
          <p className="text-sm font-bold mb-1">
            {selectedFile ? selectedFile.name : 'Drop JSON file here or click to browse'}
          </p>
          <p className="text-xs text-muted-foreground">
            Accepts .json files only
          </p>
        </div>

        <Input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          onChange={handleFileInputChange}
          className="hidden"
        />

        {selectedFile && (
          <Button 
            onClick={handleImport} 
            disabled={isImporting}
            className="gap-2 w-full"
          >
            <Upload size={16} />
            {isImporting ? 'Importing...' : 'Import Tasks'}
          </Button>
        )}
      </div>

      {/* Wipe Database Section */}
      <div className="space-y-4">
        <div className="flex items-center gap-2 pb-2 border-b-2 border-destructive">
          <AlertTriangle size={20} className="text-destructive" />
          <h3 className="text-lg font-bold text-destructive uppercase tracking-wide">Danger Zone</h3>
        </div>
        
        {wipeSuccess && (
          <div className="p-3 bg-green-900/20 text-green-400 text-sm border-2 border-green-600 flex items-center gap-2">
            <CheckCircle size={16} />
            Database wiped successfully! All tasks have been deleted.
          </div>
        )}

        <div className="p-4 bg-destructive/10 border-2 border-destructive space-y-3">
          <div className="flex items-start gap-3">
            <Database size={20} className="text-destructive flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <p className="text-sm font-bold text-destructive mb-1">Wipe All Tasks</p>
              <p className="text-xs text-destructive/80">
                This will permanently delete ALL tasks and configuration. This action cannot be undone.
                Consider exporting your tasks first as a backup.
              </p>
            </div>
          </div>
          
          <Button 
            onClick={() => {
              setWipeSuccess(false);
              setIsWipeDialogOpen(true);
            }}
            variant="destructive"
            className="gap-2 w-full"
            disabled={!hasData}
          >
            <AlertTriangle size={16} />
            {hasData ? 'Wipe All Tasks' : 'No Tasks to Wipe'}
          </Button>
        </div>
      </div>

      {/* Wipe Confirmation Dialog */}
      <AlertDialog open={isWipeDialogOpen} onOpenChange={setIsWipeDialogOpen}>
        <AlertDialogPortal>
          <AlertDialogOverlay className="z-[1100]" />
          <AlertDialogContent className="border-2 border-destructive z-[1200]">
            <AlertDialogHeader>
              <AlertDialogTitle className="text-destructive flex items-center gap-2">
                <AlertTriangle size={24} />
                Wipe All Tasks?
              </AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="space-y-4">
                  <p>
                    This will <span className="font-bold text-destructive">permanently delete ALL tasks</span> from 
                    your database. This action cannot be undone.
                  </p>
                  <div className="space-y-2">
                    <Label htmlFor="confirm-text" className="text-sm font-bold">
                      Type <span className="font-mono bg-destructive/20 px-1">DELETE ALL</span> to confirm:
                    </Label>
                    <Input
                      id="confirm-text"
                      type="text"
                      value={wipeConfirmText}
                      onChange={(e) => setWipeConfirmText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && isWipeConfirmValid && !isWiping) {
                          e.preventDefault();
                          handleWipeConfirm();
                        }
                      }}
                      placeholder="DELETE ALL"
                      className="font-mono"
                      autoFocus
                    />
                  </div>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel 
                onClick={() => {
                  setWipeConfirmText('');
                  setIsWipeDialogOpen(false);
                }}
                disabled={isWiping}
              >
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                onClick={handleWipeConfirm}
                disabled={!isWipeConfirmValid || isWiping}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {isWiping ? 'Wiping...' : 'Wipe All Tasks'}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialogPortal>
      </AlertDialog>
    </div>
  );
};
