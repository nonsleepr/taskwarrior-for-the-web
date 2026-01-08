import React from 'react';
import { Task } from '../../types/task';
import { X, Link, ArrowUp } from 'lucide-react';
import clsx from 'clsx';
import { Linkify } from '../../utils/text';
import { getUrgencyColor, getDueDateStatus, formatTaskDate } from '../../utils/format';
import { TaskDetailInline } from '../TaskDetails/TaskDetailInline';
import { PriorityPicker } from '../Priority/PriorityPicker';
import { Skeleton } from '@/components/ui/skeleton';
import { tuiSkeleton } from '@/lib/tui';
import { useAutoAnimate } from '@formkit/auto-animate/react';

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
  expandedTaskId: string | null;
  onTaskUpdate: () => void;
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
  expandedTaskId,
  onTaskUpdate
}) => {
  const [draggedOverTaskId, setDraggedOverTaskId] = React.useState<string | null>(null);
  const [parent] = useAutoAnimate();

  // Build a map of reverse dependencies (tasks that depend on each task)
  const reverseDependencyMap = React.useMemo(() => {
    const map = new Map<string, number>();
    tasks.forEach(t => {
      if (t.depends) {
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
    if (!task.depends) return 0;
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
  const sortedTasks = React.useMemo(() => {
    return [...tasks].sort((a, b) => {
      // Sort by urgency descending
      return (b.urgency || 0) - (a.urgency || 0);
    });
  }, [tasks]);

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
      <div className="p-8 text-center text-secondary">
        No tasks found.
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
                checked={task.status === 'completed' || task.status === 'deleted'}
                ref={(el) => {
                  if (el) {
                    // Show indeterminate state for started tasks
                    el.indeterminate = task.status === 'pending' && !!task.start;
                  }
                }}
                onChange={(e) => {
                  e.stopPropagation();
                  onToggleStatus(task);
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-5 h-5 text-accent focus:ring-accent border-border cursor-pointer bg-card"
                title={task.start && task.status === 'pending' ? 'Started (click to complete)' : task.status === 'completed' ? 'Completed (click to uncomplete)' : 'Pending (click to start)'}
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
                  (task.status === 'completed' || task.status === 'deleted') && "line-through text-secondary"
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
                      <X size={8} />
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
                      <X size={8} />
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

          {expandedTaskId === task.uuid && (
            <div className="px-2 pb-2">
              <TaskDetailInline
                task={task}
                tasks={tasks}
                onUpdate={onTaskUpdate}
              />
            </div>
          )}
        </li>
      ))}
    </ul>
  );
};