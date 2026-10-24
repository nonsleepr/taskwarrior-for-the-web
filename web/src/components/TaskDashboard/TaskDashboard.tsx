import React, { useState, useEffect, useCallback, useMemo } from 'react';

import { Settings, Menu, RefreshCw, Undo2, Plus } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { Kbd } from '@/components/ui/kbd';

import { TaskList } from '../TaskList/TaskList';
import { SettingsModal } from '../Modals/SettingsModal';
import { ShortcutsModal } from '../Modals/ShortcutsModal';
import { SearchBar } from '../Search/SearchBar';
import { Sidebar } from '../Sidebar/Sidebar';
import { Logo } from '../Logo/Logo';
import { TaskModal } from '../TaskModal/TaskModal';
import { InlineErrorBoundary } from '../ErrorBoundary/ErrorBoundary';

import { Task } from '../../types/task';
import { taskService } from '../../services/taskwarrior';
import { tuiTooltip, tuiKbd } from '@/lib/tui';
import type { WTerm } from '@wterm/dom';
import type { TerminalPtyBridge } from '@/lib/terminalPty';
import { TASK_STATUS, KEYS, TIMING, FILTER_PREFIXES } from '../../constants';
import { handleTaskError } from '../../utils/errors';

interface TaskDashboardProps {
  onTerminalInit: (term: WTerm, pty: TerminalPtyBridge) => void;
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
  const [undoError, setUndoError] = useState<string | null>(null);
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | undefined>(undefined);
  const [isShortcutsModalOpen, setIsShortcutsModalOpen] = useState(false);

  // Memoize filter string to avoid recalculating on every render
  const filterString = useMemo(() => {
    const parts = [...filterTokens];
    if (filterInput) parts.push(filterInput);
    if (!showCompleted) parts.push(`${FILTER_PREFIXES.STATUS}${TASK_STATUS.PENDING}`);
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

  // Refresh when filters change
  useEffect(() => {
    refreshTasks();
  }, [refreshTasks]);

  const handleToggleStatus = useCallback(async (task: Task) => {
    try {
      // Cycle through: pending -> started -> completed -> pending
      if (task.status === TASK_STATUS.COMPLETED || task.status === TASK_STATUS.DELETED) {
        // Un-complete: go back to pending (without start time)
        await taskService.toggleTaskStatus(task.uuid, TASK_STATUS.PENDING);
        // If it had a start time, stop it
        if (task.start) {
          await taskService.stopTask(task.uuid);
        }
      } else if (task.status === TASK_STATUS.PENDING && !task.start) {
        // Not started yet: start the task
        await taskService.startTask(task.uuid);
      } else if (task.status === TASK_STATUS.PENDING && task.start) {
        // Task is active: complete it
        await taskService.toggleTaskStatus(task.uuid, TASK_STATUS.COMPLETED);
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
      const token = `${FILTER_PREFIXES.PROJECT}${project}`;
      setFilterTokens(prev => {
        const others = prev.filter(t => !t.startsWith(FILTER_PREFIXES.PROJECT));
        return [...others, token];
      });
    } else {
      setFilterTokens(prev => prev.filter(t => !t.startsWith(FILTER_PREFIXES.PROJECT)));
    }
  }, []);

  const handleAddTagFilter = useCallback((tag: string) => {
    if (tag) {
      const token = `${FILTER_PREFIXES.TAG}${tag}`;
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
    } catch (error) {
      const errorMsg = handleTaskError(error, 'Sync failed');
      if (errorMsg) {
        setSyncError(errorMsg);
      }
    } finally {
      setIsSyncing(false);
    }
  }, [refreshTasks]);

  const handleUndo = useCallback(async () => {
    setIsUndoing(true);
    setUndoError(null); // Clear previous error
    try {
      const result = await taskService.undo();
      if (result.success) {
        await refreshTasks();
        window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
      } else {
        // Show error message when undo fails (e.g., "No operations to undo")
        setUndoError(result.message);
        // Auto-clear error after timeout
        setTimeout(() => setUndoError(null), TIMING.ERROR_DISMISS_TIMEOUT);
      }
      console.log('[TaskDashboard] Undo result:', result);
    } catch (error) {
      const errorMsg = handleTaskError(error, 'Undo operation failed');
      if (errorMsg) {
        setUndoError(errorMsg);
        setTimeout(() => setUndoError(null), TIMING.ERROR_DISMISS_TIMEOUT);
      }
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
      if ((e.ctrlKey || e.metaKey) && (e.key === KEYS.K_LOWER || e.key === KEYS.K_UPPER)) {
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
      if ((e.ctrlKey || e.metaKey) && e.key === KEYS.COMMA) {
        e.preventDefault();
        setSettingsInitialTab('settings');
        setIsSettingsOpen(true);
      }

      // Ctrl/Cmd + R: Refresh tasks
      if ((e.ctrlKey || e.metaKey) && (e.key === KEYS.R_LOWER || e.key === KEYS.R_UPPER)) {
        e.preventDefault();
        refreshTasks();
      }

      // Ctrl/Cmd + Z: Undo
      if ((e.ctrlKey || e.metaKey) && (e.key === KEYS.Z_LOWER || e.key === KEYS.Z_UPPER) && !e.shiftKey) {
        e.preventDefault();
        if (!isUndoing) {
          handleUndo();
        }
      }

      // N: Open new task modal
      if ((e.key === KEYS.N_LOWER || e.key === KEYS.N_UPPER) && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setEditingTask(undefined);
        setIsTaskModalOpen(true);
      }

      // C: Toggle show completed
      if ((e.key === KEYS.C_LOWER || e.key === KEYS.C_UPPER) && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setShowCompleted(prev => !prev);
      }

      // /: Focus search
      if (e.key === KEYS.SLASH && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        const searchInput = document.querySelector('input[placeholder*="Filter"]') as HTMLInputElement;
        if (searchInput) searchInput.focus();
      }

      // ?: Show keyboard shortcuts
      if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        e.preventDefault();
        setIsShortcutsModalOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    
    return () => {
      window.removeEventListener('taskwarrior-refresh', handleRefresh);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [refreshTasks, checkSyncConfiguration, isSettingsOpen, settingsInitialTab, handleUndo, isUndoing]);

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
                Show Completed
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
                  disabled={isUndoing}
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
                  {isUndoing ? 'Undoing...' : 'Undo Last Action'} <Kbd className={tuiKbd}>Ctrl+Z</Kbd>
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
              
              {undoError && (
                <div className="mb-4 p-3 bg-sol-yellow/10 text-sol-yellow text-xs sm:text-sm border-2 border-sol-yellow">
                  {undoError}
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
                    onCreateTask={() => {
                      setEditingTask(undefined);
                      setIsTaskModalOpen(true);
                    }}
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

        <ShortcutsModal
          isOpen={isShortcutsModalOpen}
          onClose={() => setIsShortcutsModalOpen(false)}
        />
      </div>
    </TooltipProvider>
  );
};