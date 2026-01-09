/**
 * Custom hooks for task management and display
 */

import { useMemo } from 'react';
import { Task } from '../types/task';

/**
 * Sort modes for tasks
 */
export type TaskSortMode = 'urgency' | 'due' | 'entry' | 'modified';

/**
 * Hook to sort tasks by specified criteria
 * 
 * @param tasks - Array of tasks to sort
 * @param sortBy - Sort mode (default: 'urgency')
 * @returns Sorted array of tasks
 * 
 * @example
 * ```typescript
 * const sortedTasks = useTaskSorting(tasks, 'urgency');
 * ```
 */
export function useTaskSorting(
  tasks: Task[],
  sortBy: TaskSortMode = 'urgency'
): Task[] {
  return useMemo(() => {
    return [...tasks].sort((a, b) => {
      switch (sortBy) {
        case 'urgency':
          // Sort by urgency descending (higher urgency first)
          return (b.urgency || 0) - (a.urgency || 0);
        
        case 'due':
          // Sort by due date ascending (earlier dates first)
          // Tasks without due date go to the end
          if (!a.due && !b.due) return 0;
          if (!a.due) return 1;
          if (!b.due) return -1;
          return new Date(a.due).getTime() - new Date(b.due).getTime();
        
        case 'entry':
          // Sort by entry date descending (newest first)
          if (!a.entry && !b.entry) return 0;
          if (!a.entry) return 1;
          if (!b.entry) return -1;
          return new Date(b.entry).getTime() - new Date(a.entry).getTime();
        
        case 'modified':
          // Sort by modified date descending (most recently modified first)
          if (!a.modified && !b.modified) return 0;
          if (!a.modified) return 1;
          if (!b.modified) return -1;
          return new Date(b.modified).getTime() - new Date(a.modified).getTime();
        
        default:
          // Default to urgency
          return (b.urgency || 0) - (a.urgency || 0);
      }
    });
  }, [tasks, sortBy]);
}
