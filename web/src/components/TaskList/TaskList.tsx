import React from 'react';

import { X, Link, ArrowUp, Plus, FileText } from 'lucide-react';
import clsx from 'clsx';
import { useAutoAnimate } from '@formkit/auto-animate/react';

import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';

import { Task } from '../../types/task';
import { Linkify } from '../../utils/text';
import { getUrgencyColor, getDueDateStatus, formatTaskDate } from '../../utils/format';
import { PriorityPicker } from '../Priority/PriorityPicker';
import { tuiSkeleton } from '@/lib/tui';
import { TASK_STATUS, UI_SIZES } from '../../constants';
import { useTaskSorting } from '../../hooks/useTasks';

interface TaskListProps {
  tasks: Task[];
  onTaskClick: (task: Task) => void;
  onToggleStatus: (task: Task) => void;
  onRemoveProject: (task: Task) => void;
  onRemoveTag: (task: Task, tag: string) => void;
  onAssignProject: (task: Task, project: string) => void;
  onAssignTag: (task: Task, tag: string) => void;
  onPriorityChange: (task: Task, priority: string | undefined) => void;
  onProjectClick: (project: string) => void;
  onTagClick: (tag: string) => void;
  isLoading: boolean;
  onCreateTask?: () => void; // Optional callback to open create task modal
}

export const TaskList: React.FC<TaskListProps> = ({
  tasks,
  onTaskClick,
  onToggleStatus,
  onRemoveProject,
  onRemoveTag,
  onAssignProject,
  onAssignTag,
  onPriorityChange,
  onProjectClick,
  onTagClick,
  isLoading,
  onCreateTask,
}) => {
  const [draggedOverTaskId, setDraggedOverTaskId] = React.useState<string | null>(null);
  const [parent] = useAutoAnimate();

  // Build a map of reverse dependencies (tasks that depend on each task)
  const reverseDependencyMap = React.useMemo(() => {
    const map = new Map<string, number>();
    tasks.forEach(t => {
      if (t.depends && typeof t.depends === 'string') {
        const deps = t.depends.split(',').map(d => d.trim());
        deps.forEach(depUuid => {
          map.set(depUuid, (map.get(depUuid) || 0) + 1);
        });
      }
    });
    return map;
  }, [tasks]);

  // Helper to count dependencies for a task
  const getDependencyCount = (task: Task) => {
    if (!task.depends || typeof task.depends !== 'string') return 0;
    return task.depends.split(',').filter(d => d.trim()).length;
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
  };

  const handleDragEnter = (task: Task) => {
    setDraggedOverTaskId(task.uuid);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    // Prevent flickering when dragging over children
    if (e.currentTarget.contains(e.relatedTarget as Node)) {
      return;
    }
    setDraggedOverTaskId(null);
  };

  const handleDrop = (e: React.DragEvent, task: Task) => {
    e.preventDefault();
    setDraggedOverTaskId(null);

    try {
      const data = JSON.parse(e.dataTransfer.getData('text/plain'));
      const { type, value } = data;

      if (type === 'project') {
        onAssignProject(task, value);
      } else if (type === 'tag') {
        onAssignTag(task, value);
      }
    } catch (error) {
      console.error('Failed to parse drop data:', error);
    }
  };
  
  // Use custom hook for sorting tasks
  const sortedTasks = useTaskSorting(tasks, 'urgency');

  if (isLoading) {
    return (
      <ul className="divide-y divide-border">
        {[1, 2, 3, 4, 5].map((i) => (
          <li key={i} className="flex items-stretch p-2">
            <div className="flex items-start gap-1.5 flex-1">
              <Skeleton className={`${tuiSkeleton} w-5 h-5 mt-0.5`} />
              <div className="w-3">
                <Skeleton className={`${tuiSkeleton} w-full h-16`} />
              </div>
              <div className="flex-1 space-y-1">
                <Skeleton className={`${tuiSkeleton} h-5 w-3/4`} />
                <div className="flex gap-1">
                  <Skeleton className={`${tuiSkeleton} h-4 w-20`} />
                  <Skeleton className={`${tuiSkeleton} h-4 w-16`} />
                </div>
              </div>
              <div className="flex gap-1">
                <Skeleton className={`${tuiSkeleton} h-6 w-16`} />
                <Skeleton className={`${tuiSkeleton} h-6 w-12`} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  if (sortedTasks.length === 0) {
    return (
      <div className="p-12 text-center">
        <div className="flex flex-col items-center gap-4 max-w-md mx-auto">
          <FileText className="w-16 h-16 text-muted-foreground/50" />
          <div className="space-y-2">
            <h3 className="text-lg font-bold text-foreground">No tasks found</h3>
            <p className="text-sm text-muted-foreground">
              {tasks.length === 0 
                ? "Get started by creating your first task. Stay organized and track what matters."
                : "Try adjusting your filters or search query to find tasks."}
            </p>
          </div>
          {onCreateTask && (
            <Button
              onClick={onCreateTask}
              className="mt-4"
              size="lg"
            >
              <Plus className="w-4 h-4 mr-2" />
              Create Your First Task
            </Button>
          )}
          <div className="mt-4 text-xs text-muted-foreground">
            <p>Press <kbd className="px-2 py-1 text-xs font-mono bg-muted border border-border rounded-none">n</kbd> to create a new task anytime</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <ul ref={parent} className="divide-y divide-border">
      {sortedTasks.map(task => (
        <li
          key={task.uuid}
          className={clsx(
            "flex flex-col cursor-pointer transition-colors group",
            draggedOverTaskId === task.uuid ? "bg-highlight" : "hover:bg-highlight"
          )}
          onClick={() => onTaskClick(task)}
          onDragOver={handleDragOver}
          onDragEnter={() => handleDragEnter(task)}
          onDragLeave={handleDragLeave}
          onDrop={(e) => handleDrop(e, task)}
        >
          <div className="flex items-stretch">
            <div className="pl-2 py-3 pr-1.5 flex flex-col items-center gap-1 w-[64px]">
              <input
                type="checkbox"
                checked={task.status === TASK_STATUS.COMPLETED || task.status === TASK_STATUS.DELETED}
                ref={(el) => {
                  if (el) {
                    // Show indeterminate state for started tasks
                    el.indeterminate = task.status === TASK_STATUS.PENDING && !!task.start;
                  }
                }}
                onChange={(e) => {
                  e.stopPropagation();
                  onToggleStatus(task);
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-5 h-5 text-accent focus:ring-accent border-border cursor-pointer bg-card"
                title={task.start && task.status === TASK_STATUS.PENDING ? 'Started (click to complete)' : task.status === TASK_STATUS.COMPLETED ? 'Completed (click to uncomplete)' : 'Pending (click to start)'}
              />
              {task.urgency !== undefined && (
                <span
                  className="px-1 py-0.5 text-[10px] leading-tight font-bold border border-border text-white w-[70%] text-center"
                  style={{ background: getUrgencyColor(task.urgency) }}
                  title={`Urgency Score: ${task.urgency.toFixed(2)}`}
                  onClick={(e) => e.stopPropagation()}
                >
                  {task.urgency.toFixed(1)}
                </span>
              )}
            </div>
            
            <PriorityPicker
              priority={task.priority}
              onChange={(priority) => onPriorityChange(task, priority)}
              className="self-stretch w-3 my-0.5 mr-1.5"
            />

            <div className="flex-1 flex gap-1.5 py-3 pl-1.5 pr-2 min-w-0">
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                <p className={clsx(
                  "text-sm font-medium text-primary truncate",
                  (task.status === TASK_STATUS.COMPLETED || task.status === TASK_STATUS.DELETED) && "line-through text-secondary"
                )}>
                  <Linkify text={task.description} />
                </p>
              </div>
              
              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-xs text-secondary">
                {task.project && (
                  <span
                    className="font-medium text-secondary bg-surface px-1.5 py-0.5 border border-border group/project relative hover:bg-highlight cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (task.project) onProjectClick(task.project);
                    }}
                  >
                    {task.project}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveProject(task);
                      }}
                      className="absolute -top-1 -right-1.5 bg-surface hover:bg-highlight text-primary p-0.5 opacity-0 group-hover/project:opacity-100 transition-opacity border border-border"
                      title="Remove project"
                    >
                      <X size={UI_SIZES.MIN_TOUCH_TARGET} />
                    </button>
                  </span>
                )}
                
                {task.tags?.map(tag => (
                  <span
                    key={tag}
                    className="text-accent bg-surface px-1.5 py-0.5 border border-border group/tag relative hover:bg-highlight cursor-pointer"
                    onClick={(e) => {
                      e.stopPropagation();
                      onTagClick(tag);
                    }}
                  >
                    {tag}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRemoveTag(task, tag);
                      }}
                      className="absolute -top-1 -right-1.5 bg-surface hover:bg-highlight text-accent p-0.5 opacity-0 group-hover/tag:opacity-100 transition-opacity border border-border"
                      title="Remove tag"
                    >
                      <X size={UI_SIZES.MIN_TOUCH_TARGET} />
                    </button>
                  </span>
                ))}
                
                {/* Dependency indicators */}
                {getDependencyCount(task) > 0 && (
                  <span
                    className="text-sol-orange bg-surface px-1.5 py-0.5 border border-border flex items-center gap-0.5"
                    title={`Depends on ${getDependencyCount(task)} task(s)`}
                  >
                    <Link size={10} />
                    <span>{getDependencyCount(task)}</span>
                  </span>
                )}
                {reverseDependencyMap.get(task.uuid) && (
                  <span
                    className="text-sol-cyan bg-surface px-1.5 py-0.5 border border-border flex items-center gap-0.5"
                    title={`${reverseDependencyMap.get(task.uuid)} task(s) depend on this`}
                  >
                    <ArrowUp size={10} />
                    <span>{reverseDependencyMap.get(task.uuid)}</span>
                  </span>
                )}
              </div>
            </div>
            
              {task.due && (() => {
                const { colorClass, icon, label } = getDueDateStatus(task.due);
                return (
                  <div className="flex items-center py-2 pr-2">
                    <span className={clsx(
                      "px-1.5 py-0.5 text-xs font-medium border border-border flex items-center gap-0.5",
                      colorClass
                    )} title={`Due: ${formatTaskDate(task.due)}`}>
                      <span>{icon}</span>
                      <span>{label}</span>
                    </span>
                  </div>
                );
              })()}
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
};