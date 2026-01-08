export type TaskStatus = 'pending' | 'completed' | 'deleted' | 'waiting' | 'recurring';

export interface Task {
  id: number;
  uuid: string;
  description: string;
  status: TaskStatus;
  entry: string;
  modified?: string;
  start?: string;
  end?: string;
  due?: string;
  scheduled?: string;
  wait?: string;
  until?: string;
  recur?: string;
  mask?: string;
  imask?: number;
  parent?: string;
  project?: string;
  priority?: string;
  tags?: string[];
  urgency?: number;
  depends?: string;
  annotations?: Array<{
    entry: string;
    description: string;
  }>;
  [key: string]: any; // Allow for other custom UDA fields
}

export interface ProjectNode {
  name: string;
  fullPath: string;
  children: ProjectNode[];
  taskCount: number;
}

export interface TaskFilter {
  project?: string;
  tag?: string;
  search?: string;
  showCompleted: boolean;
}