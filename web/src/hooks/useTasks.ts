/**
 * Custom hooks for task management and display
 */

import { useMemo } from 'react';
import { Task } from '../types/task';
import { TASK_STATUS } from '../constants';

/**
 * Sort modes for tasks
 */
export type TaskSortMode = 'urgency' | 'due' | 'entry' | 'modified';

/**
 * Project tree node structure
 */
export interface ProjectTreeNode {
  _name: string;
  _fullPath: string;
  _children: Record<string, ProjectTreeNode>;
}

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

/**
 * Hook to build a hierarchical project tree from tasks
 * 
 * Projects with dot notation (e.g., "work.frontend.ui") are converted into
 * a tree structure with parent-child relationships.
 * 
 * @param tasks - Array of tasks
 * @param showCompleted - Whether to include completed/deleted tasks
 * @returns Hierarchical project tree
 * 
 * @example
 * ```typescript
 * const projectTree = useProjectTree(tasks, showCompleted);
 * // Returns: { work: { _name: 'work', _fullPath: 'work', _children: { frontend: {...} } } }
 * ```
 */
export function useProjectTree(
  tasks: Task[],
  showCompleted: boolean
): Record<string, ProjectTreeNode> {
  return useMemo(() => {
    // Collect unique project names from tasks
    const projects = new Set<string>();
    tasks.forEach(task => {
      const isCompleted = task.status === TASK_STATUS.COMPLETED || task.status === TASK_STATUS.DELETED;
      if (task.project && (showCompleted || !isCompleted)) {
        projects.add(task.project);
      }
    });

    // Build hierarchical tree structure
    const tree: Record<string, ProjectTreeNode> = {};
    Array.from(projects).sort().forEach(project => {
      const parts = project.split('.');
      let current = tree;
      
      parts.forEach((part, index) => {
        if (!current[part]) {
          current[part] = {
            _name: part,
            _fullPath: parts.slice(0, index + 1).join('.'),
            _children: {}
          };
        }
        current = current[part]._children;
      });
    });
    
    return tree;
  }, [tasks, showCompleted]);
}

/**
 * Hook to build a tag cloud from tasks
 * 
 * Returns tags with their usage counts, sorted by count (descending) then alphabetically.
 * 
 * @param tasks - Array of tasks
 * @param showCompleted - Whether to include completed/deleted tasks
 * @returns Array of [tag, count] tuples sorted by frequency
 * 
 * @example
 * ```typescript
 * const tagCloud = useTagCloud(tasks, showCompleted);
 * // Returns: [['home', 5], ['work', 3], ['personal', 2]]
 * ```
 */
export function useTagCloud(
  tasks: Task[],
  showCompleted: boolean
): Array<[string, number]> {
  return useMemo(() => {
    const tagCounts = new Map<string, number>();
    
    tasks.forEach(task => {
      const isCompleted = task.status === TASK_STATUS.COMPLETED || task.status === TASK_STATUS.DELETED;
      if (task.tags && (showCompleted || !isCompleted)) {
        task.tags.forEach(tag => {
          tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
        });
      }
    });

    // Sort by count descending, then alphabetically
    return Array.from(tagCounts.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) {
          return b[1] - a[1]; // Sort by count descending
        }
        return a[0].localeCompare(b[0]); // Then alphabetically
      });
  }, [tasks, showCompleted]);
}
