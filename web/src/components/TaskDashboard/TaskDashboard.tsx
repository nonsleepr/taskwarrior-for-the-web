import React, { useState, useEffect } from 'react';
import { ProjectPicker } from '../ProjectPicker/ProjectPicker';
import { TagList } from '../Tags/TagList';
import { TaskList } from '../TaskList/TaskList';
import { SettingsModal } from '../Modals/SettingsModal';
import { SearchBar } from '../Search/SearchBar';
import { Sidebar } from '../Sidebar/Sidebar';
import { Task } from '../../types/task';
import { CheckSquare, Settings, Menu } from 'lucide-react';
import { taskService } from '../../services/taskwarrior';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

interface TaskDashboardProps {
  onOpenTerminal: () => void;
}

export const TaskDashboard: React.FC<TaskDashboardProps> = ({ onOpenTerminal }) => {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterTokens, setFilterTokens] = useState<string[]>([]);
  const [filterInput, setFilterInput] = useState('');
  const [showCompleted, setShowCompleted] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);

  const refreshTasks = async () => {
    try {
      // Build filter string
      const parts = [...filterTokens];
      if (filterInput) parts.push(filterInput);
      if (!showCompleted) parts.push('status:pending');
      
      const filterString = parts.join(' ');
      const fetchedTasks = await taskService.getTasks(filterString);
      setTasks(fetchedTasks);
    } catch (error) {
      console.error('Failed to refresh tasks:', error);
    } finally {
      setIsLoading(false);
    }
  };

  // Refresh when filters change
  useEffect(() => {
    refreshTasks();
  }, [filterTokens, filterInput, showCompleted]);

  const handleToggleStatus = async (task: Task) => {
    try {
      const newStatus = task.status === 'pending' ? 'completed' : 'pending';
      await taskService.toggleTaskStatus(task.uuid, newStatus);
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (error) {
      console.error('Failed to toggle task status:', error);
    }
  };

  const handleRemoveProject = async (task: Task) => {
    try {
      await taskService.removeProject(task.uuid);
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (error) {
      console.error('Failed to remove project:', error);
    }
  };

  const handleRemoveTag = async (task: Task, tag: string) => {
    try {
      await taskService.removeTag(task.uuid, tag);
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (error) {
      console.error('Failed to remove tag:', error);
    }
  };

  const handleAssignProject = async (task: Task, project: string) => {
    try {
      await taskService.assignProject(task.uuid, project);
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (error) {
      console.error('Failed to assign project:', error);
    }
  };

  const handleAssignTag = async (task: Task, tag: string) => {
    try {
      await taskService.assignTag(task.uuid, tag);
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (error) {
      console.error('Failed to assign tag:', error);
    }
  };

  const handlePriorityChange = async (task: Task, priority: string | undefined) => {
    try {
      await taskService.setPriority(task.uuid, priority);
      await refreshTasks();
      window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    } catch (error) {
      console.error('Failed to set priority:', error);
    }
  };

  const handleTaskClick = (task: Task) => {
    if (selectedTask?.uuid === task.uuid) {
      setSelectedTask(null);
    } else {
      setSelectedTask(task);
    }
  };

  const handleTaskUpdate = async () => {
    // Build filter string
    const parts = [...filterTokens];
    if (filterInput) parts.push(filterInput);
    if (!showCompleted) parts.push('status:pending');
    
    const filterString = parts.join(' ');
    const fetchedTasks = await taskService.getTasks(filterString);
    setTasks(fetchedTasks);
    window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
    
    // Update selected task with fresh data
    if (selectedTask) {
      const updated = fetchedTasks.find(t => t.uuid === selectedTask.uuid);
      if (updated) {
        setSelectedTask(updated);
      }
    }
  };

  const handleAddProjectFilter = (project: string) => {
    if (project) {
      const token = `project:${project}`;
      setFilterTokens(prev => {
        const others = prev.filter(t => !t.startsWith('project:'));
        return [...others, token];
      });
    } else {
      setFilterTokens(prev => prev.filter(t => !t.startsWith('project:')));
    }
  };

  const handleAddTagFilter = (tag: string) => {
    if (tag) {
      const token = `+${tag}`;
      if (!filterTokens.includes(token)) {
        setFilterTokens(prev => [...prev, token]);
      }
    } else {
      setFilterTokens([]);
      setFilterInput('');
    }
  };

  useEffect(() => {
    // Initial load
    taskService.waitForInitialization().then(() => {
      refreshTasks();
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

      // Ctrl/Cmd + K: Open terminal
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        onOpenTerminal();
      }

      // Ctrl/Cmd + ,: Open settings
      if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setIsSettingsOpen(true);
      }

      // Ctrl/Cmd + R: Refresh tasks
      if ((e.ctrlKey || e.metaKey) && e.key === 'r') {
        e.preventDefault();
        refreshTasks();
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

      // Escape: Clear selection
      if (e.key === 'Escape') {
        setSelectedTask(null);
      }

      // J/K: Navigate tasks (vim-style)
      if (e.key === 'j' || e.key === 'k') {
        e.preventDefault();
        const currentIndex = selectedTask ? tasks.findIndex(t => t.uuid === selectedTask.uuid) : -1;
        
        if (e.key === 'j' && currentIndex < tasks.length - 1) {
          // Next task
          setSelectedTask(tasks[currentIndex + 1] || tasks[0]);
        } else if (e.key === 'k' && currentIndex > 0) {
          // Previous task
          setSelectedTask(tasks[currentIndex - 1]);
        } else if (e.key === 'j' && currentIndex === -1 && tasks.length > 0) {
          // Select first task if none selected
          setSelectedTask(tasks[0]);
        }
      }

      // X: Toggle task status
      if (e.key === 'x' && selectedTask) {
        e.preventDefault();
        handleToggleStatus(selectedTask);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    
    return () => {
      window.removeEventListener('taskwarrior-refresh', handleRefresh);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedTask, tasks, showCompleted]);

  return (
    <div className="flex flex-col h-screen bg-background text-primary">
      {/* Header */}
      <header className="bg-card shadow-sm px-4 md:px-6 py-3 md:py-4 flex items-center justify-between z-20 border-b border-border flex-shrink-0">
        <div className="flex items-center gap-2 md:gap-4">
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="md:hidden rounded-full h-8 w-8"
            title="Toggle sidebar"
          >
            <Menu size={18} />
          </Button>
          <h1 className="text-lg md:text-xl font-semibold text-accent flex items-center gap-2">
            <CheckSquare className="w-5 h-5 md:w-6 md:h-6" />
            <span className="hidden sm:inline">Taskwarrior</span>
            <span className="sm:hidden">Tasks</span>
          </h1>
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
                className="text-xs md:text-sm text-secondary cursor-pointer select-none"
              >
                <span className="hidden sm:inline">Show Completed</span>
                <span className="sm:hidden">Done</span>
              </Label>
            </div>
            
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setIsSettingsOpen(true)}
              className="rounded-full h-8 w-8 md:h-10 md:w-10"
              title="Settings"
            >
              <Settings size={18} className="md:w-5 md:h-5" />
            </Button>
          </div>
        </header>

      {/* Content Area with Sidebar */}
      <div className="flex flex-1 overflow-hidden">
        <Sidebar
          tasks={tasks}
          currentProject={filterTokens.find(t => t.startsWith('project:'))?.substring(8) || ''}
          onSelectProject={handleAddProjectFilter}
          isOpen={isSidebarOpen}
          onClose={() => setIsSidebarOpen(false)}
          showCompleted={showCompleted}
        />

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto p-4 md:p-8 w-full">
        <div className="max-w-4xl mx-auto pb-20 md:pb-8">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-4 md:mb-6 gap-2 sm:gap-4">
            <div className="flex-1 w-full sm:w-auto">
              <SearchBar
                tokens={filterTokens}
                onTokensChange={setFilterTokens}
                inputValue={filterInput}
                onInputChange={setFilterInput}
              />
            </div>
            <span className="text-xs md:text-sm text-secondary whitespace-nowrap">
              {tasks.length} tasks
            </span>
          </div>

          <ProjectPicker
            tasks={tasks}
            currentProject={filterTokens.find(t => t.startsWith('project:'))?.substring(8) || ''}
            onSelectProject={handleAddProjectFilter}
            showCompleted={showCompleted}
          />

          <TagList
            tasks={tasks}
            currentTag={filterTokens.find(t => t.startsWith('+'))?.substring(1) || ''}
            onSelectTag={handleAddTagFilter}
            showCompleted={showCompleted}
          />

          <div className="bg-card rounded-lg border border-border shadow-sm overflow-hidden">
              <TaskList
                tasks={tasks}
                currentProject=""
                currentTag=""
                showCompleted={showCompleted}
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
                expandedTaskId={selectedTask?.uuid || null}
                onTaskUpdate={handleTaskUpdate}
              />
          </div>
        </div>
      </main>
      </div>

      {/* Floating Terminal Button - All screens */}
      <Button
        onClick={onOpenTerminal}
        className="fixed bottom-4 right-4 md:bottom-6 md:right-6 z-50 w-12 h-12 md:w-14 md:h-14 rounded-full bg-[#1e1e2e] text-[#00ff88] border-2 border-[#00ff88] shadow-lg hover:scale-105 active:scale-95 hover:bg-[#1e1e2e] touch-manipulation"
        title="Open Terminal"
        style={{ WebkitTapHighlightColor: 'transparent' }}
      >
        <span className="font-mono font-bold text-lg md:text-xl">{'>_'}</span>
      </Button>

      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onSave={() => {
          // refreshTasks is called via the event listener in useEffect
          window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
        }}
      />
    </div>
  );
};