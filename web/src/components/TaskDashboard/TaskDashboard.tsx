import React, { useState, useEffect, useCallback, useMemo } from 'react';

import { Settings, Menu, RefreshCw, Undo2, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Kbd } from '@/components/ui/kbd';

import { TaskList } from '../TaskList/TaskList';
import { SettingsModal } from '../Modals/SettingsModal';
import { SearchBar } from '../Search/SearchBar';
import { Sidebar } from '../Sidebar/Sidebar';
import { Logo } from '../Logo/Logo';
import { TaskModal } from '../TaskModal/TaskModal';
import { InlineErrorBoundary } from '../ErrorBoundary/ErrorBoundary';

import { Task } from '../../types/task';
import { taskService } from '../../services/taskwarrior';
import { tuiTooltip, tuiKbd } from '@/lib/tui';
import { Terminal as XTerm } from 'xterm';

interface TaskDashboardProps {
  onTerminalInit: (term: XTerm) => void;
}

export const TaskDashboard: React.FC<TaskDashboardProps> = ({ onTerminalInit }) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterTokens, setFilterTokens] = useState<string[]>([]);
  const [filterInput, setFilterInput] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<'settings' | 'terminal' | 'data'>('settings');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSyncConfigured, setIsSyncConfigured] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [isUndoing, setIsUndoing] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined);

  // Memoize filter string to avoid recalculating on every render
  const filterString = useMemo(() => {
    const parts = [...filterTokens];
    if (filterInput) parts.push(filterInput);
    if (!showCompleted) parts.push('status:pending');
    return parts.join(' ');
  }, [filterTokens, filterInput, showCompleted]);

  const refreshTasks = useCallback(async () => {
    try {
      const fetchedTasks = await taskService.getTasks(filterString);
      setTasks(fetchedTasks);
    } catch (error) {
      console.error('Failed to refresh tasks:', error);
    } finally {
      setIsLoading(false);
    }
  }, [filterString]);

  // Check if undo is available
  const checkUndoAvailability = useCallback(async () => {
    try {
      const undoAvailable = await taskService.canUndo();
      setCanUndo(undoAvailable);
    } catch (error) {
      console.error('Failed to check undo availability:', error);
      setCanUndo(false);
    }
  }, []);

  // Refresh when filters change
  useEffect(() => {
    refreshTasks();
  }, [refreshTasks]);

  // Check undo availability on mount and after taskwarrior-refresh events
  useEffect(() => {
    checkUndoAvailability();
    
    const handleRefresh = () => {
      checkUndoAvailability();
    };
    
    window.addEventListener('taskwarrior-refresh', handleRefresh);
    return () => window.removeEventListener('taskwarrior-refresh', handleRefresh);
  }, [checkUndoAvailability]);

  const handleToggleStatus = useCallback(async (task: Task) => {
    try {
      // Cycle through: pending -> started -> completed -> pending
      if (task.status === 'completed' || task.status === 'deleted') {
        // Un-complete: go back to pending (without start time)
        await taskService.toggleTaskStatus(task.uuid, 'pending');
        // If it had a start time, stop it
        if (task.start) {
          await taskService.stopTask(task.uuid);
        }
      } else if (task.status === 'pending' && !task.start) {
        // Not started yet: start the task
        await taskService.startTask(task.uuid);
      } else if (task.status === 'pending' && task.start) {
        // Task is active: complete it
        await taskService.toggleTaskStatus(task.uuid, 'completed');
      }
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (error) {
      console.error('Failed to toggle task status:', error);
    }
  }, [refreshTasks]);

  const handleRemoveProject = useCallback(async (task: Task) => {
    try {
      await taskService.removeProject(task.uuid);
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (error) {
      console.error('Failed to remove project:', error);
    }
  }, [refreshTasks]);

  const handleRemoveTag = useCallback(async (task: Task, tag: string) => {
    try {
      await taskService.removeTag(task.uuid, tag);
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (error) {
      console.error('Failed to remove tag:', error);
    }
  }, [refreshTasks]);

  const handleAssignProject = useCallback(async (task: Task, project: string) => {
    try {
      await taskService.assignProject(task.uuid, project);
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (error) {
      console.error('Failed to assign project:', error);
    }
  }, [refreshTasks]);

  const handleAssignTag = useCallback(async (task: Task, tag: string) => {
    try {
      await taskService.assignTag(task.uuid, tag);
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (error) {
      console.error('Failed to assign tag:', error);
    }
  }, [refreshTasks]);

  const handlePriorityChange = useCallback(async (task: Task, priority: string | undefined) => {
    try {
      await taskService.setPriority(task.uuid, priority);
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (error) {
      console.error('Failed to set priority:', error);
    }
  }, [refreshTasks]);

  const handleTaskClick = useCallback((task: Task) => {
    // Open modal in edit mode
    setEditingTask(task);
    setIsTaskModalOpen(true);
  }, []);

  const handleAddProjectFilter = useCallback((project: string) => {
    if (project) {
      const token = `project:${project}`;
      setFilterTokens(prev => {
        const others = prev.filter(t => !t.startsWith('project:'));
        return [...others, token];
      });
    } else {
      setFilterTokens(prev => prev.filter(t => !t.startsWith('project:')));
    }
  }, []);

  const handleAddTagFilter = useCallback((tag: string) => {
    if (tag) {
      const token = `+${tag}`;
      if (!filterTokens.includes(token)) {
        setFilterTokens(prev => [...prev, token]);
      }
    } else {
      setFilterTokens([]);
      setFilterInput('');
    }
  }, [filterTokens]);

  const handleSync = useCallback(async () => {
    setIsSyncing(true);
    setSyncError(null);
    try {
      await taskService.sync();
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (e: any) {
      console.error('[TaskDashboard] Sync failed:', e);
      // ExitStatus errors are normal for taskwarrior commands
      if (e.name !== 'ExitStatus') {
        setSyncError(`Sync failed: ${e.message || 'Unknown error'}`);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [refreshTasks]);

  const handleUndo = useCallback(async () => {
    setIsUndoing(true);
    try {
      const result = await taskService.undo();
      if (result.success) {
        await refreshTasks();
        window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
      }
      console.log('[TaskDashboard] Undo result:', result);
    } catch (e: any) {
      console.error('[TaskDashboard] Undo failed:', e);
    } finally {
      setIsUndoing(false);
    }
  }, [refreshTasks]);

  const checkSyncConfiguration = useCallback(async () => {
    try {
      const configured = await taskService.isSyncConfigured();
      setIsSyncConfigured(configured);
    } catch (e) {
      console.error('[TaskDashboard] Failed to check sync configuration:', e);
    }
  }, []);

  useEffect(() => {
    // Initial load
    taskService.waitForInitialization().then(() => {
      refreshTasks();
      checkSyncConfiguration();
    });

    // Set up an interval to refresh tasks occasionally or listen for events
    // For now, we'll rely on manual refreshes or specific triggers
    const handleRefresh = () => refreshTasks();
    window.addEventListener('taskwarrior-refresh', handleRefresh);
    
    // Keyboard shortcuts
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore shortcuts when typing in input fields
      const target = e.target as HTMLElement;
      if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
        return;
      }

      // Ctrl/Cmd + K: Toggle terminal
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        if (isSettingsOpen && settingsInitialTab === 'terminal') {
          // If terminal is already open, close the modal
          setIsSettingsOpen(false);
        } else {
          // Otherwise open terminal
          setSettingsInitialTab('terminal');
          setIsSettingsOpen(true);
        }
      }

      // Ctrl/Cmd + ,: Open settings
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsInitialTab('settings');
        setIsSettingsOpen(true);
      }

      // Ctrl/Cmd + R: Refresh tasks
      if ((e.ctrlKey || e.metaKey) && e.key === 'r') {
        e.preventDefault();
        refreshTasks();
      }

      // Ctrl/Cmd + Z: Undo
      if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (canUndo) {
          handleUndo();
        }
      }

      // N: Open new task modal
      if (e.key === 'n' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setEditingTask(undefined);
        setIsTaskModalOpen(true);
      }

      // C: Toggle show completed
      if (e.key === 'c' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShowCompleted(prev => !prev);
      }

      // /: Focus search
      if (e.key === '/' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const searchInput = document.querySelector('input[placeholder*="Filter"]') as HTMLInputElement;
        if (searchInput) searchInput.focus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    
    return () => {
      window.removeEventListener('taskwarrior-refresh', handleRefresh);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [tasks, refreshTasks, handleToggleStatus, checkSyncConfiguration, isSettingsOpen, settingsInitialTab, handleUndo, canUndo]);

  return (
    <TooltipProvider>
      <div className="flex flex-col h-screen bg-background text-primary">
        {/* Header */}
        <header className="bg-card px-4 md:px-6 py-3 md:py-4 flex items-center justify-between z-20 border-b-2 border-border flex-shrink-0">
          <div className="flex items-center gap-2 md:gap-4">
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                  className="md:hidden h-8 w-8"
                >
                  <Menu size={18} />
                </Button>
              </TooltipTrigger>
              <TooltipContent className={tuiTooltip}>
                <p>Toggle Sidebar</p>
              </TooltipContent>
            </Tooltip>
            <div className="text-accent flex items-center">
              <Logo variant="desktop" className="hidden sm:block h-8 md:h-10 w-auto" />
              <Logo variant="mobile" className="block sm:hidden h-8 w-auto" />
            </div>
          </div>

          <div className="flex items-center gap-2 md:gap-4">
            <div className="flex items-center space-x-2">
              <Checkbox
                id="show-completed"
                checked={showCompleted}
                onCheckedChange={(checked) => setShowCompleted(checked === true)}
              />
              <Label
                htmlFor="show-completed"
                className="text-xs md:text-sm text-secondary cursor-pointer select-none uppercase tracking-wide"
              >
                <span className="hidden sm:inline">Show Completed</span>
                <span className="sm:hidden">Done</span>
              </Label>
            </div>
            
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setEditingTask(undefined);
                    setIsTaskModalOpen(true);
                  }}
                  className="h-8 w-8 md:h-10 md:w-10"
                >
                  <Plus size={18} className="md:w-5 md:h-5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent className={tuiTooltip}>
                <p className="flex items-center gap-2">
                  New Task <Kbd className={tuiKbd}>N</Kbd>
                </p>
              </TooltipContent>
            </Tooltip>
            
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={handleUndo}
                  disabled={isUndoing || !canUndo}
                  className="h-8 w-8 md:h-10 md:w-10"
                >
                  <Undo2 
                    size={18} 
                    className={`md:w-5 md:h-5 ${isUndoing ? 'animate-pulse' : ''}`} 
                  />
                </Button>
              </TooltipTrigger>
              <TooltipContent className={tuiTooltip}>
                <p className="flex items-center gap-2">
                  {isUndoing ? 'Undoing...' : canUndo ? 'Undo' : 'Nothing to undo'} <Kbd className={tuiKbd}>Ctrl+Z</Kbd>
                </p>
              </TooltipContent>
            </Tooltip>
            
            {isSyncConfigured && (
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={handleSync}
                    disabled={isSyncing}
                    className="h-8 w-8 md:h-10 md:w-10"
                  >
                    <RefreshCw 
                      size={18} 
                      className={`md:w-5 md:h-5 ${isSyncing ? 'animate-spin' : ''}`} 
                    />
                  </Button>
                </TooltipTrigger>
                <TooltipContent className={tuiTooltip}>
                  <p>{isSyncing ? 'Syncing...' : 'Sync tasks with server'}</p>
                </TooltipContent>
              </Tooltip>
            )}
            
            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setIsSettingsOpen(true)}
                  className="h-8 w-8 md:h-10 md:w-10"
                >
                  <Settings size={18} className="md:w-5 md:h-5" />
                </Button>
              </TooltipTrigger>
              <TooltipContent className={tuiTooltip}>
                <p className="flex items-center gap-2">
                  Settings <Kbd className={tuiKbd}>Ctrl+,</Kbd>
                </p>
              </TooltipContent>
            </Tooltip>
          </div>
        </header>

        {/* Content Area with Sidebar */}
        <div className="flex flex-1 overflow-hidden">
          <InlineErrorBoundary fallbackMessage="Error loading sidebar">
            <Sidebar
              tasks={tasks}
              currentProject={filterTokens.find(t => t.startsWith('project:'))?.substring(8) || ''}
              onSelectProject={handleAddProjectFilter}
              isOpen={isSidebarOpen}
              onClose={() => setIsSidebarOpen(false)}
              showCompleted={showCompleted}
              onTagClick={handleAddTagFilter}
            />
          </InlineErrorBoundary>

          {/* Main Content */}
          <main className="flex-1 overflow-y-auto p-4 md:p-8 w-full">
            <div className="max-w-4xl mx-auto pb-20 md:pb-8">
              {syncError && (
                <div className="mb-4 p-3 bg-destructive/10 text-destructive text-xs sm:text-sm border-2 border-destructive">
                  {syncError}
                </div>
              )}
              
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 md:mb-6 gap-2 sm:gap-4">
                <div className="flex-1 w-full sm:w-auto">
                  <InlineErrorBoundary fallbackMessage="Error loading search">
                    <SearchBar
                      tokens={filterTokens}
                      onTokensChange={setFilterTokens}
                      inputValue={filterInput}
                      onInputChange={setFilterInput}
                    />
                  </InlineErrorBoundary>
                </div>
                <span className="text-xs md:text-sm text-secondary whitespace-nowrap">
                  {tasks.length} tasks
                </span>
              </div>

              <div className="bg-card border-2 border-border overflow-hidden">
                <InlineErrorBoundary fallbackMessage="Error loading task list">
                  <TaskList
                    tasks={tasks}
                    onTaskClick={handleTaskClick}
                    onToggleStatus={handleToggleStatus}
                    onRemoveProject={handleRemoveProject}
                    onRemoveTag={handleRemoveTag}
                    onAssignProject={handleAssignProject}
                    onAssignTag={handleAssignTag}
                    onPriorityChange={handlePriorityChange}
                    onProjectClick={handleAddProjectFilter}
                    onTagClick={handleAddTagFilter}
                    isLoading={isLoading}
                  />
                </InlineErrorBoundary>
              </div>
            </div>
          </main>
        </div>

        <SettingsModal
          isOpen={isSettingsOpen}
          onClose={() => setIsSettingsOpen(false)}
          onSave={() => {
            // refreshTasks is called via the event listener in useEffect
            window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
            // Re-check sync configuration after saving settings
            checkSyncConfiguration();
          }}
          onTerminalInit={onTerminalInit}
          initialTab={settingsInitialTab}
        />

        <TaskModal
          isOpen={isTaskModalOpen}
          onClose={() => {
            setIsTaskModalOpen(false);
            setEditingTask(undefined);
          }}
          onTaskSaved={() => {
            refreshTasks();
            window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
          }}
          task={editingTask}
          existingTasks={tasks}
        />
      </div>
    </TooltipProvider>
  );
};