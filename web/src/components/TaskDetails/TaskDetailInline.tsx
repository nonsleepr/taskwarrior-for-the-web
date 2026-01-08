import React, { useState, useMemo } from 'react';
import { Task } from '../../types/task';
import { Trash2, Plus, Check, X, Calendar as CalendarIcon, Repeat, Link, Unlink } from 'lucide-react';
import { taskService } from '../../services/taskwarrior';
import { Linkify } from '../../utils/text';
import { formatDateForInput, formatDateForDisplay } from '../../utils/format';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { tuiAlertDialog, tuiAlertDialogTitle, tuiAlertDialogDescription, tuiCalendar, tuiPopover } from '@/lib/tui';

// Common recurrence patterns for Taskwarrior
const RECURRENCE_PATTERNS = [
  { value: '', label: 'No recurrence' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'biweekly', label: 'Every 2 weeks' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'yearly', label: 'Yearly' },
  { value: 'weekdays', label: 'Weekdays' },
] as const;

interface TaskDetailInlineProps {
  task: Task;
  tasks: Task[];
  onUpdate: () => void;
}

export const TaskDetailInline: React.FC<TaskDetailInlineProps> = ({ task, tasks, onUpdate }) => {
  const [newAnnotation, setNewAnnotation] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [editedDescription, setEditedDescription] = useState(task.description);
  const [editedDue, setEditedDue] = useState(formatDateForInput(task.due));
  const [editedScheduled, setEditedScheduled] = useState(formatDateForInput(task.scheduled));
  const [editedWait, setEditedWait] = useState(formatDateForInput(task.wait));
  const [editedUntil, setEditedUntil] = useState(formatDateForInput(task.until));
  const [newTag, setNewTag] = useState('');
  const [newProject, setNewProject] = useState('');
  const [showCustomProjectInput, setShowCustomProjectInput] = useState(false);
  const [editedRecur, setEditedRecur] = useState(task.recur || '');
  const [showCustomRecurInput, setShowCustomRecurInput] = useState(false);
  const [showDependencyPicker, setShowDependencyPicker] = useState(false);
  const [dependencySearch, setDependencySearch] = useState('');
  
  // Alert dialog state
  const [deleteAnnotationDialog, setDeleteAnnotationDialog] = useState<{ isOpen: boolean; text?: string }>({ isOpen: false });
  const [deleteTaskDialog, setDeleteTaskDialog] = useState(false);

  // Extract all unique projects from tasks
  const availableProjects = useMemo(() => {
    const projects = new Set<string>();
    tasks.forEach(task => {
      if (task.project) {
        projects.add(task.project);
      }
    });
    return Array.from(projects).sort();
  }, [tasks]);

  // Extract all unique tags from tasks
  const availableTags = useMemo(() => {
    const tags = new Set<string>();
    tasks.forEach(task => {
      if (task.tags) {
        task.tags.forEach(tag => tags.add(tag));
      }
    });
    return Array.from(tags).sort();
  }, [tasks]);

  // Parse current dependencies (comma-separated UUIDs)
  const currentDependencies = useMemo(() => {
    if (!task.depends) return [];
    return task.depends.split(',').map(d => d.trim()).filter(d => d);
  }, [task.depends]);

  // Get dependency task details
  const dependencyTasks = useMemo(() => {
    return currentDependencies
      .map(uuid => tasks.find(t => t.uuid === uuid))
      .filter((t): t is Task => t !== undefined);
  }, [currentDependencies, tasks]);

  // Find tasks that depend on this task (reverse dependencies)
  const reverseDependencies = useMemo(() => {
    return tasks.filter(t => {
      if (!t.depends) return false;
      const deps = t.depends.split(',').map(d => d.trim());
      return deps.includes(task.uuid);
    });
  }, [tasks, task.uuid]);

  // Available tasks for dependency picker (exclude self and current dependencies)
  const availableForDependency = useMemo(() => {
    const currentDepSet = new Set(currentDependencies);
    return tasks.filter(t => 
      t.uuid !== task.uuid && 
      !currentDepSet.has(t.uuid) &&
      t.status === 'pending'
    );
  }, [tasks, task.uuid, currentDependencies]);

  // Filter available tasks by search
  const filteredDependencyTasks = useMemo(() => {
    if (!dependencySearch.trim()) return availableForDependency.slice(0, 10);
    const search = dependencySearch.toLowerCase();
    return availableForDependency
      .filter(t => 
        t.description.toLowerCase().includes(search) ||
        t.project?.toLowerCase().includes(search) ||
        t.tags?.some(tag => tag.toLowerCase().includes(search))
      )
      .slice(0, 10);
  }, [availableForDependency, dependencySearch]);

  const handleAddAnnotation = async () => {
    if (!newAnnotation.trim()) return;
    
    setIsSubmitting(true);
    try {
      await taskService.addAnnotation(task.uuid, newAnnotation);
      setNewAnnotation('');
      onUpdate();
    } catch (error) {
      console.error('Failed to add annotation:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveAnnotation = async (text: string) => {
    setDeleteAnnotationDialog({ isOpen: true, text });
  };

  const confirmRemoveAnnotation = async () => {
    if (!deleteAnnotationDialog.text) return;
    
    setIsSubmitting(true);
    try {
      await taskService.removeAnnotation(task.uuid, deleteAnnotationDialog.text);
      onUpdate();
    } catch (error) {
      console.error('Failed to remove annotation:', error);
    } finally {
      setIsSubmitting(false);
      setDeleteAnnotationDialog({ isOpen: false });
    }
  };

  const handleSaveDescription = async () => {
    if (!editedDescription.trim() || editedDescription === task.description) return;
    
    setIsSubmitting(true);
    try {
      await taskService.modifyDescription(task.uuid, editedDescription);
      onUpdate();
    } catch (error) {
      console.error('Failed to modify description:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveAll = async () => {
    setIsSubmitting(true);
    try {
      // Save description if changed
      if (editedDescription.trim() && editedDescription !== task.description) {
        await taskService.modifyDescription(task.uuid, editedDescription);
      }
      
      // Save due date if changed
      const currentDue = formatDateForInput(task.due);
      if (editedDue !== currentDue) {
        await taskService.setDueDate(task.uuid, editedDue || undefined);
      }
      
      // Save scheduled date if changed
      const currentScheduled = formatDateForInput(task.scheduled);
      if (editedScheduled !== currentScheduled) {
        await taskService.setScheduledDate(task.uuid, editedScheduled || undefined);
      }
      
      // Save wait date if changed
      const currentWait = formatDateForInput(task.wait);
      if (editedWait !== currentWait) {
        await taskService.setWaitDate(task.uuid, editedWait || undefined);
      }
      
      // Save until date if changed
      const currentUntil = formatDateForInput(task.until);
      if (editedUntil !== currentUntil) {
        await taskService.setUntilDate(task.uuid, editedUntil || undefined);
      }
      
      // Save recurrence if changed (only for non-parent recurring tasks)
      const currentRecur = task.recur || '';
      if (editedRecur !== currentRecur && !task.parent) {
        await taskService.setRecurrence(task.uuid, editedRecur || undefined);
      }
      
      onUpdate();
    } catch (error) {
      console.error('Failed to save changes:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTask = async () => {
    setDeleteTaskDialog(true);
  };

  const confirmDeleteTask = async () => {
    setIsSubmitting(true);
    try {
      await taskService.deleteTask(task.uuid);
      onUpdate();
    } catch (error) {
      console.error('Failed to delete task:', error);
    } finally {
      setIsSubmitting(false);
      setDeleteTaskDialog(false);
    }
  };

  const handleDueDateSelect = (date: Date | undefined) => {
    if (date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      setEditedDue(`${year}-${month}-${day}`);
    } else {
      setEditedDue('');
    }
  };

  const handleScheduledDateSelect = (date: Date | undefined) => {
    if (date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      setEditedScheduled(`${year}-${month}-${day}`);
    } else {
      setEditedScheduled('');
    }
  };

  const handleWaitDateSelect = (date: Date | undefined) => {
    if (date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      setEditedWait(`${year}-${month}-${day}`);
    } else {
      setEditedWait('');
    }
  };

  const handleUntilDateSelect = (date: Date | undefined) => {
    if (date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      setEditedUntil(`${year}-${month}-${day}`);
    } else {
      setEditedUntil('');
    }
  };

  const handleAddTag = async () => {
    if (!newTag.trim()) return;
    
    setIsSubmitting(true);
    try {
      await taskService.assignTag(task.uuid, newTag.trim());
      setNewTag('');
      onUpdate();
    } catch (error) {
      console.error('Failed to add tag:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveTag = async (tag: string) => {
    setIsSubmitting(true);
    try {
      await taskService.removeTag(task.uuid, tag);
      onUpdate();
    } catch (error) {
      console.error('Failed to remove tag:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSetProject = async (projectName?: string) => {
    let project = projectName || newProject.trim();
    if (!project) return;
    
    // TaskWarrior doesn't support spaces in project names - replace with periods
    // This creates hierarchical projects (e.g., "Test Project" becomes "Test.Project")
    project = project.replace(/\s+/g, '.');
    
    setIsSubmitting(true);
    try {
      await taskService.assignProject(task.uuid, project);
      setNewProject('');
      setShowCustomProjectInput(false);
      onUpdate();
    } catch (error) {
      console.error('Failed to set project:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleProjectSelectChange = (value: string) => {
    if (value === '__custom__') {
      setShowCustomProjectInput(true);
      setNewProject('');
    } else if (value === '__remove__') {
      // Remove project
      handleRemoveProject();
    } else {
      handleSetProject(value);
    }
  };

  const handleRemoveProject = async () => {
    setIsSubmitting(true);
    try {
      await taskService.removeProject(task.uuid);
      onUpdate();
    } catch (error) {
      console.error('Failed to remove project:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRecurSelectChange = (value: string) => {
    if (value === '__custom__') {
      setShowCustomRecurInput(true);
      setEditedRecur('');
    } else {
      setEditedRecur(value);
      setShowCustomRecurInput(false);
    }
  };

  const handleSaveRecurrence = async () => {
    // For recurring tasks, warn that a due date is required
    if (editedRecur && !task.due && !editedDue) {
      console.warn('[TaskDetailInline] Recurrence requires a due date');
    }
    
    setIsSubmitting(true);
    try {
      await taskService.setRecurrence(task.uuid, editedRecur || undefined);
      onUpdate();
    } catch (error) {
      console.error('Failed to set recurrence:', error);
    } finally {
      setIsSubmitting(false);
      setShowCustomRecurInput(false);
    }
  };

  const handleAddDependency = async (depUuid: string) => {
    setIsSubmitting(true);
    try {
      await taskService.addDependency(task.uuid, depUuid);
      setDependencySearch('');
      setShowDependencyPicker(false);
      onUpdate();
    } catch (error) {
      console.error('Failed to add dependency:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveDependency = async (depUuid: string) => {
    setIsSubmitting(true);
    try {
      await taskService.removeDependency(task.uuid, depUuid);
      onUpdate();
    } catch (error) {
      console.error('Failed to remove dependency:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <div className="p-6 bg-surface border-t border-border cursor-default" onClick={(e) => e.stopPropagation()}>
        <div className="space-y-6">
          {/* Description Editor - Always Editable */}
          <div>
            <span className="text-secondary text-sm block mb-2">Description</span>
            <Input
              type="text"
              value={editedDescription}
              onChange={(e) => setEditedDescription(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveDescription();
              }}
              disabled={isSubmitting}
              className="w-full"
            />
          </div>

          {/* Project Section */}
          <div>
            <span className="text-secondary block text-sm mb-2">Project</span>
            
            {!showCustomProjectInput ? (
              <Select 
                value={task.project || ''} 
                onValueChange={handleProjectSelectChange} 
                disabled={isSubmitting}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Select a project..." />
                </SelectTrigger>
                <SelectContent>
                  {task.project && (
                    <>
                      <SelectItem value="__remove__">
                        <span className="flex items-center gap-2 text-sol-red">
                          <X size={14} />
                          Remove project
                        </span>
                      </SelectItem>
                      <div className="border-t border-border my-1" />
                    </>
                  )}
                  {availableProjects.map((project) => (
                    <SelectItem key={project} value={project}>
                      {project}
                    </SelectItem>
                  ))}
                  {availableProjects.length > 0 && (
                    <div className="border-t border-border my-1" />
                  )}
                  <SelectItem value="__custom__">
                    <span className="flex items-center gap-2">
                      <Plus size={14} />
                      New...
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <Input
                    type="text"
                    value={newProject}
                    onChange={(e) => setNewProject(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSetProject();
                      if (e.key === 'Escape') {
                        setShowCustomProjectInput(false);
                        setNewProject('');
                      }
                    }}
                    placeholder="Enter project name..."
                    disabled={isSubmitting}
                    className="flex-1"
                    autoFocus
                  />
                  <Button
                    onClick={() => handleSetProject()}
                    disabled={isSubmitting || !newProject.trim()}
                    size="sm"
                    className="flex items-center gap-1"
                  >
                    <Plus size={16} />
                    Add
                  </Button>
                  <Button
                    onClick={() => {
                      setShowCustomProjectInput(false);
                      setNewProject('');
                    }}
                    disabled={isSubmitting}
                    variant="outline"
                    size="sm"
                  >
                    <X size={16} />
                  </Button>
                </div>
                <p className="text-xs text-secondary">
                  Note: Spaces will be converted to periods (e.g., "Test Project" → "Test.Project")
                </p>
              </div>
            )}
          </div>

          {/* Meta Info Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-x-4 gap-y-4 text-sm">
            <div>
              <span className="text-secondary block mb-1">Priority</span>
              <span className="font-medium text-primary">{task.priority || '-'}</span>
            </div>
            <div>
              <span className="text-secondary block mb-1">Urgency</span>
              <span className="font-medium text-primary">{task.urgency?.toFixed(2) || '-'}</span>
            </div>
            <div>
              <span className="text-secondary block mb-1">Entered</span>
              <span className="font-medium text-primary">
                {formatDateForDisplay(task.entry)}
              </span>
            </div>

            {task.modified && (
              <div>
                <span className="text-secondary block mb-1">Modified</span>
                <span className="font-medium text-primary">
                  {formatDateForDisplay(task.modified)}
                </span>
              </div>
            )}

            {task.end && (
              <div>
                <span className="text-secondary block mb-1">Ended</span>
                <span className="font-medium text-primary">
                  {formatDateForDisplay(task.end)}
                </span>
              </div>
            )}
            
            {/* Due Date - Always Editable */}
            <div>
              <span className="text-secondary block mb-1">Due</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-left font-normal text-xs h-7 px-2"
                    disabled={isSubmitting}
                  >
                    <CalendarIcon className="mr-2 h-3 w-3 flex-shrink-0" />
                    <span className="truncate">{editedDue || '-'}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className={tuiPopover} align="start">
                  <Calendar
                    mode="single"
                    selected={editedDue ? new Date(editedDue + 'T00:00:00') : undefined}
                    onSelect={handleDueDateSelect}
                    disabled={isSubmitting}
                    className={tuiCalendar}
                  />
                </PopoverContent>
              </Popover>
            </div>

            {/* Scheduled Date - Always Editable */}
            <div>
              <span className="text-secondary block mb-1">Scheduled</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-left font-normal text-xs h-7 px-2"
                    disabled={isSubmitting}
                  >
                    <CalendarIcon className="mr-2 h-3 w-3 flex-shrink-0" />
                    <span className="truncate">{editedScheduled || '-'}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className={tuiPopover} align="start">
                  <Calendar
                    mode="single"
                    selected={editedScheduled ? new Date(editedScheduled + 'T00:00:00') : undefined}
                    onSelect={handleScheduledDateSelect}
                    disabled={isSubmitting}
                    className={tuiCalendar}
                  />
                </PopoverContent>
              </Popover>
            </div>

            {/* Wait Date - Always Editable */}
            <div>
              <span className="text-secondary block mb-1">Wait</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-left font-normal text-xs h-7 px-2"
                    disabled={isSubmitting}
                  >
                    <CalendarIcon className="mr-2 h-3 w-3 flex-shrink-0" />
                    <span className="truncate">{editedWait || '-'}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className={tuiPopover} align="start">
                  <Calendar
                    mode="single"
                    selected={editedWait ? new Date(editedWait + 'T00:00:00') : undefined}
                    onSelect={handleWaitDateSelect}
                    disabled={isSubmitting}
                    className={tuiCalendar}
                  />
                </PopoverContent>
              </Popover>
            </div>

            {/* Until Date - Always Editable */}
            <div>
              <span className="text-secondary block mb-1">Until</span>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-left font-normal text-xs h-7 px-2"
                    disabled={isSubmitting}
                  >
                    <CalendarIcon className="mr-2 h-3 w-3 flex-shrink-0" />
                    <span className="truncate">{editedUntil || '-'}</span>
                  </Button>
                </PopoverTrigger>
                <PopoverContent className={tuiPopover} align="start">
                  <Calendar
                    mode="single"
                    selected={editedUntil ? new Date(editedUntil + 'T00:00:00') : undefined}
                    onSelect={handleUntilDateSelect}
                    disabled={isSubmitting}
                    className={tuiCalendar}
                  />
                </PopoverContent>
              </Popover>
            </div>

            {task.start && (
              <div>
                <span className="text-secondary block mb-1">Started</span>
                <span className="font-medium text-accent">
                  {formatDateForDisplay(task.start)}
                </span>
              </div>
            )}

            {task.parent && (
              <div className="col-span-2">
                <span className="text-secondary block mb-1">Parent Task</span>
                <span className="font-mono text-xs text-accent break-all">
                  {task.parent}
                </span>
              </div>
            )}

            <div className="col-span-4">
              <span className="text-secondary block mb-1">UUID</span>
              <span className="font-mono text-xs text-secondary select-all">
                {task.uuid}
              </span>
            </div>
          </div>

          {/* Dependencies Section */}
          <div>
            <span className="text-secondary block text-sm mb-2 flex items-center gap-1">
              <Link size={14} />
              Dependencies
            </span>
            
            {/* Current dependencies */}
            {dependencyTasks.length > 0 ? (
              <div className="space-y-2 mb-3">
                {dependencyTasks.map(depTask => (
                  <div 
                    key={depTask.uuid} 
                    className="flex items-center justify-between p-2 bg-card border border-border text-sm group"
                  >
                    <div className="flex-1 min-w-0">
                      <span className="text-primary truncate block">{depTask.description}</span>
                      <span className="text-xs text-secondary">
                        {depTask.project && <span className="mr-2">{depTask.project}</span>}
                        <span className="font-mono">{depTask.uuid.slice(0, 8)}</span>
                      </span>
                    </div>
                    <button
                      onClick={() => handleRemoveDependency(depTask.uuid)}
                      className="ml-2 text-secondary hover:text-sol-red opacity-0 group-hover:opacity-100 transition-opacity p-1"
                      title="Remove dependency"
                      disabled={isSubmitting}
                    >
                      <Unlink size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-secondary italic mb-3">No dependencies</p>
            )}

            {/* Add dependency picker */}
            {!showDependencyPicker ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setShowDependencyPicker(true)}
                disabled={isSubmitting || availableForDependency.length === 0}
                className="flex items-center gap-1"
              >
                <Plus size={14} />
                Add Dependency
              </Button>
            ) : (
              <div className="space-y-2 p-3 border border-border bg-card">
                <div className="flex gap-2">
                  <Input
                    type="text"
                    value={dependencySearch}
                    onChange={(e) => setDependencySearch(e.target.value)}
                    placeholder="Search tasks..."
                    disabled={isSubmitting}
                    className="flex-1"
                    autoFocus
                  />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setShowDependencyPicker(false);
                      setDependencySearch('');
                    }}
                  >
                    <X size={14} />
                  </Button>
                </div>
                <div className="max-h-48 overflow-y-auto space-y-1">
                  {filteredDependencyTasks.length > 0 ? (
                    filteredDependencyTasks.map(t => (
                      <button
                        key={t.uuid}
                        onClick={() => handleAddDependency(t.uuid)}
                        disabled={isSubmitting}
                        className="w-full text-left p-2 hover:bg-highlight text-sm border border-transparent hover:border-accent transition-colors"
                      >
                        <span className="text-primary block truncate">{t.description}</span>
                        <span className="text-xs text-secondary">
                          {t.project && <span className="mr-2">{t.project}</span>}
                          <span className="font-mono">{t.uuid.slice(0, 8)}</span>
                        </span>
                      </button>
                    ))
                  ) : (
                    <p className="text-sm text-secondary italic p-2">No matching tasks</p>
                  )}
                </div>
              </div>
            )}

            {/* Reverse dependencies (tasks that depend on this one) */}
            {reverseDependencies.length > 0 && (
              <div className="mt-4">
                <span className="text-secondary block text-xs mb-2">
                  Tasks depending on this ({reverseDependencies.length}):
                </span>
                <div className="space-y-1">
                  {reverseDependencies.map(t => (
                    <div key={t.uuid} className="text-xs text-muted-foreground p-1 bg-muted/50">
                      <span className="truncate block">{t.description}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Recurrence - Editable for non-child tasks */}
          <div>
            <span className="text-secondary block text-sm mb-2 flex items-center gap-1">
              <Repeat size={14} />
              Recurrence
            </span>
            {task.parent ? (
              // Child of a recurring task - show read-only
              <span className="font-medium text-accent text-sm">
                {task.recur || '-'} (inherited from parent)
              </span>
            ) : !showCustomRecurInput ? (
              <Select 
                value={editedRecur || '__none__'} 
                onValueChange={(v) => handleRecurSelectChange(v === '__none__' ? '' : v)} 
                disabled={isSubmitting}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="No recurrence" />
                </SelectTrigger>
                <SelectContent>
                  {RECURRENCE_PATTERNS.map((pattern) => (
                    <SelectItem key={pattern.value || '__none__'} value={pattern.value || '__none__'}>
                      {pattern.label}
                    </SelectItem>
                  ))}
                  <div className="border-t border-border my-1" />
                  <SelectItem value="__custom__">
                    <span className="flex items-center gap-2">
                      <Plus size={12} />
                      Custom...
                    </span>
                  </SelectItem>
                </SelectContent>
              </Select>
            ) : (
                <div className="flex gap-1">
                  <Input
                    type="text"
                    value={editedRecur}
                    onChange={(e) => setEditedRecur(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleSaveRecurrence();
                      if (e.key === 'Escape') {
                        setShowCustomRecurInput(false);
                        setEditedRecur(task.recur || '');
                      }
                    }}
                    placeholder="e.g., 2weeks, 3months"
                    disabled={isSubmitting}
                    className="flex-1 h-7 text-xs"
                    autoFocus
                  />
                  <Button
                    onClick={handleSaveRecurrence}
                    disabled={isSubmitting}
                    size="sm"
                    className="h-7 px-2"
                  >
                    <Check size={12} />
                  </Button>
                  <Button
                    onClick={() => {
                      setShowCustomRecurInput(false);
                      setEditedRecur(task.recur || '');
                    }}
                    disabled={isSubmitting}
                    variant="outline"
                    size="sm"
                    className="h-7 px-2"
                  >
                    <X size={12} />
                  </Button>
                </div>
              )}
              {editedRecur && !task.due && !editedDue && (
                <p className="text-xs text-sol-yellow mt-1">
                  Note: Recurring tasks require a due date
                </p>
              )}
          </div>

          {/* Tags */}
          <div>
            <span className="text-secondary block text-sm mb-2">Tags</span>
            
            {task.tags && task.tags.length > 0 && (
              <div className="flex flex-wrap gap-2 mb-3">
                {task.tags.map(tag => (
                  <span key={tag} className="px-2 py-1 bg-surface text-accent text-sm rounded-md group/tag relative hover:bg-highlight">
                    {tag}
                    <button
                      onClick={() => handleRemoveTag(tag)}
                      className="ml-2 text-secondary hover:text-sol-red opacity-0 group-hover/tag:opacity-100 transition-opacity"
                      title="Remove tag"
                      disabled={isSubmitting}
                    >
                      <X size={12} />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <Input
                type="text"
                value={newTag}
                onChange={(e) => setNewTag(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddTag()}
                placeholder="Add a tag..."
                disabled={isSubmitting}
                className="flex-1"
                list="available-tags"
              />
              <datalist id="available-tags">
                {availableTags.map(tag => (
                  <option key={tag} value={tag} />
                ))}
              </datalist>
              <Button
                onClick={handleAddTag}
                disabled={isSubmitting || !newTag.trim()}
                size="sm"
                className="flex items-center gap-1"
              >
                <Plus size={16} />
                Add
              </Button>
            </div>
          </div>

          {/* Annotations */}
          <div>
            <span className="text-secondary block text-sm mb-2">Annotations</span>
            
            {task.annotations && task.annotations.length > 0 ? (
              <ul className="space-y-2 mb-4">
                {task.annotations.map((ann, idx) => (
                  <li key={idx} className="text-sm text-primary bg-card border border-border p-3 rounded relative group">
                    <span className="text-secondary text-xs block mb-1">
                      {formatDateForDisplay(ann.entry)}
                    </span>
                    <div className="pr-8 break-words"><Linkify text={ann.description} /></div>
                    
                    <button
                      onClick={() => handleRemoveAnnotation(ann.description)}
                      className="absolute top-2 right-2 text-secondary hover:text-sol-red opacity-0 group-hover:opacity-100 transition-opacity p-1"
                      title="Remove annotation"
                      disabled={isSubmitting}
                    >
                      <Trash2 size={14} />
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-secondary italic mb-4">No annotations</p>
            )}

            <div className="flex gap-2">
              <Input
                type="text"
                value={newAnnotation}
                onChange={(e) => setNewAnnotation(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleAddAnnotation()}
                placeholder="Add an annotation..."
                disabled={isSubmitting}
                className="flex-1"
              />
              <Button
                onClick={handleAddAnnotation}
                disabled={!newAnnotation.trim() || isSubmitting}
                variant="outline"
                size="icon"
              >
                <Plus size={18} />
              </Button>
            </div>
          </div>

          {/* Save and Delete Buttons */}
          <div className="flex gap-2 pt-4 border-t border-border justify-center">
            <Button
              onClick={handleSaveAll}
              disabled={isSubmitting}
              className="flex items-center gap-2 w-40"
            >
              <Check size={16} />
              Save Changes
            </Button>
            <Button
              onClick={handleDeleteTask}
              disabled={isSubmitting}
              variant="destructive"
              className="flex items-center gap-2 w-40"
            >
              <Trash2 size={16} />
              Delete Task
            </Button>
          </div>
        </div>
      </div>

      {/* Delete Task Alert Dialog */}
      <AlertDialog open={deleteTaskDialog} onOpenChange={setDeleteTaskDialog}>
        <AlertDialogContent className={tuiAlertDialog}>
          <AlertDialogHeader>
            <AlertDialogTitle className={tuiAlertDialogTitle}>
              Delete Task
            </AlertDialogTitle>
            <AlertDialogDescription className={tuiAlertDialogDescription}>
              Are you sure you want to delete this task? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeleteTask} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Annotation Alert Dialog */}
      <AlertDialog open={deleteAnnotationDialog.isOpen} onOpenChange={(open) => setDeleteAnnotationDialog({ isOpen: open })}>
        <AlertDialogContent className={tuiAlertDialog}>
          <AlertDialogHeader>
            <AlertDialogTitle className={tuiAlertDialogTitle}>
              Remove Annotation
            </AlertDialogTitle>
            <AlertDialogDescription className={tuiAlertDialogDescription}>
              Are you sure you want to remove this annotation?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={confirmRemoveAnnotation} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};