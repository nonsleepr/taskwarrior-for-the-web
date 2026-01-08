import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { 
  CalendarIcon, Plus, X, Repeat, Link, Unlink, Trash2, Check, 
  Edit3, ChevronDown, ChevronUp 
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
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

import { taskService } from '../../services/taskwarrior';
import { Task } from '../../types/task';
import { Linkify } from '../../utils/text';
import { formatDateForInput, formatDateForDisplay } from '../../utils/format';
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

interface TaskModalProps {
  isOpen: boolean;
  onClose: () => void;
  onTaskSaved: () => void;
  /** Task to edit. If undefined, modal is in create mode */
  task?: Task;
  /** All tasks for extracting projects/tags and dependency selection */
  existingTasks?: Task[];
}

export const TaskModal: React.FC<TaskModalProps> = ({
  isOpen,
  onClose,
  onTaskSaved,
  task,
  existingTasks = [],
}) => {
  const isEditMode = !!task;
  
  // Form state
  const [description, setDescription] = useState('');
  const [project, setProject] = useState('');
  const [showCustomProjectInput, setShowCustomProjectInput] = useState(false);
  const [tagsInput, setTagsInput] = useState('');
  const [currentTags, setCurrentTags] = useState<string[]>([]);
  const [priority, setPriority] = useState<'H' | 'M' | 'L' | ''>('');
  const [dueDate, setDueDate] = useState('');
  const [scheduledDate, setScheduledDate] = useState('');
  const [waitDate, setWaitDate] = useState('');
  const [untilDate, setUntilDate] = useState('');
  const [recurrence, setRecurrence] = useState('');
  const [showCustomRecurInput, setShowCustomRecurInput] = useState(false);
  
  // Annotations (edit mode only)
  const [newAnnotation, setNewAnnotation] = useState('');
  
  // Dependencies (edit mode only)
  const [showDependencyPicker, setShowDependencyPicker] = useState(false);
  const [dependencySearch, setDependencySearch] = useState('');
  
  // Advanced section toggle
  const [showAdvanced, setShowAdvanced] = useState(false);
  
  // UI state
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleteTaskDialog, setDeleteTaskDialog] = useState(false);
  const [deleteAnnotationDialog, setDeleteAnnotationDialog] = useState<{ isOpen: boolean; text?: string }>({ isOpen: false });
  
  const inputRef = useRef<HTMLInputElement>(null);

  // Extract unique projects from existing tasks
  const existingProjects = useMemo(() => {
    const projects = new Set<string>();
    existingTasks.forEach(t => {
      if (t.project) projects.add(t.project);
    });
    return Array.from(projects).sort();
  }, [existingTasks]);

  // Extract unique tags from existing tasks
  const existingTags = useMemo(() => {
    const tags = new Set<string>();
    existingTasks.forEach(t => {
      if (t.tags) {
        t.tags.forEach(tag => tags.add(tag));
      }
    });
    return Array.from(tags).sort();
  }, [existingTasks]);

  // Parse current dependencies (edit mode)
  const currentDependencies = useMemo(() => {
    if (!task?.depends) return [];
    return task.depends.split(',').map(d => d.trim()).filter(d => d);
  }, [task?.depends]);

  // Get dependency task details
  const dependencyTasks = useMemo(() => {
    return currentDependencies
      .map(uuid => existingTasks.find(t => t.uuid === uuid))
      .filter((t): t is Task => t !== undefined);
  }, [currentDependencies, existingTasks]);

  // Find tasks that depend on this task (reverse dependencies)
  const reverseDependencies = useMemo(() => {
    if (!task) return [];
    return existingTasks.filter(t => {
      if (!t.depends) return false;
      const deps = t.depends.split(',').map(d => d.trim());
      return deps.includes(task.uuid);
    });
  }, [existingTasks, task]);

  // Available tasks for dependency picker
  const availableForDependency = useMemo(() => {
    if (!task) return [];
    const currentDepSet = new Set(currentDependencies);
    return existingTasks.filter(t => 
      t.uuid !== task.uuid && 
      !currentDepSet.has(t.uuid) &&
      t.status === 'pending'
    );
  }, [existingTasks, task, currentDependencies]);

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

  // Initialize form when opening or task changes
  useEffect(() => {
    if (isOpen) {
      if (task) {
        // Edit mode: populate from task
        setDescription(task.description);
        setProject(task.project || '');
        setCurrentTags(task.tags || []);
        setTagsInput('');
        setPriority((task.priority as 'H' | 'M' | 'L') || '');
        setDueDate(formatDateForInput(task.due));
        setScheduledDate(formatDateForInput(task.scheduled));
        setWaitDate(formatDateForInput(task.wait));
        setUntilDate(formatDateForInput(task.until));
        setRecurrence(task.recur || '');
        // Show advanced if any advanced fields have values
        setShowAdvanced(!!(task.scheduled || task.wait || task.until || task.depends));
      } else {
        // Create mode: reset form
        setDescription('');
        setProject('');
        setCurrentTags([]);
        setTagsInput('');
        setPriority('');
        setDueDate('');
        setScheduledDate('');
        setWaitDate('');
        setUntilDate('');
        setRecurrence('');
        setShowAdvanced(false);
      }
      setError(null);
      setShowCustomProjectInput(false);
      setShowCustomRecurInput(false);
      setNewAnnotation('');
      setShowDependencyPicker(false);
      setDependencySearch('');
      
      // Focus input
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen, task]);

  // Handle escape key
  useEffect(() => {
    if (!isOpen) return;
    
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  // Date helpers
  const handleDateSelect = (setter: (val: string) => void) => (date: Date | undefined) => {
    if (date) {
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const day = String(date.getDate()).padStart(2, '0');
      setter(`${year}-${month}-${day}`);
    } else {
      setter('');
    }
  };

  const parseDateForCalendar = (dateStr: string): Date | undefined => {
    if (!dateStr) return undefined;
    return new Date(dateStr + 'T00:00:00');
  };

  // Tag handling
  const handleAddTag = (tag: string) => {
    const cleanTag = tag.trim().replace(/^\+/, '');
    if (cleanTag && !currentTags.includes(cleanTag)) {
      setCurrentTags(prev => [...prev, cleanTag]);
    }
    setTagsInput('');
  };

  const handleRemoveTag = async (tag: string) => {
    if (isEditMode && task) {
      setIsSubmitting(true);
      try {
        await taskService.removeTag(task.uuid, tag);
        onTaskSaved();
      } catch (err) {
        console.error('[TaskModal] Failed to remove tag:', err);
      } finally {
        setIsSubmitting(false);
      }
    } else {
      setCurrentTags(prev => prev.filter(t => t !== tag));
    }
  };

  // Project handling
  const handleProjectSelect = (value: string) => {
    if (value === '__custom__') {
      setShowCustomProjectInput(true);
      setProject('');
    } else if (value === '__remove__') {
      setProject('');
    } else if (value === '__none__') {
      setProject('');
    } else {
      setProject(value);
    }
  };

  // Recurrence handling
  const handleRecurSelect = (value: string) => {
    if (value === '__custom__') {
      setShowCustomRecurInput(true);
      setRecurrence('');
    } else {
      setRecurrence(value);
      setShowCustomRecurInput(false);
    }
  };

  // Dependency handling (edit mode only)
  const handleAddDependency = async (depUuid: string) => {
    if (!task) return;
    setIsSubmitting(true);
    try {
      await taskService.addDependency(task.uuid, depUuid);
      setDependencySearch('');
      setShowDependencyPicker(false);
      onTaskSaved();
    } catch (err) {
      console.error('[TaskModal] Failed to add dependency:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveDependency = async (depUuid: string) => {
    if (!task) return;
    setIsSubmitting(true);
    try {
      await taskService.removeDependency(task.uuid, depUuid);
      onTaskSaved();
    } catch (err) {
      console.error('[TaskModal] Failed to remove dependency:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Annotation handling (edit mode only)
  const handleAddAnnotation = async () => {
    if (!task || !newAnnotation.trim()) return;
    setIsSubmitting(true);
    try {
      await taskService.addAnnotation(task.uuid, newAnnotation);
      setNewAnnotation('');
      onTaskSaved();
    } catch (err) {
      console.error('[TaskModal] Failed to add annotation:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const confirmRemoveAnnotation = async () => {
    if (!task || !deleteAnnotationDialog.text) return;
    setIsSubmitting(true);
    try {
      await taskService.removeAnnotation(task.uuid, deleteAnnotationDialog.text);
      onTaskSaved();
    } catch (err) {
      console.error('[TaskModal] Failed to remove annotation:', err);
    } finally {
      setIsSubmitting(false);
      setDeleteAnnotationDialog({ isOpen: false });
    }
  };

  // Delete task (edit mode only)
  const confirmDeleteTask = async () => {
    if (!task) return;
    setIsSubmitting(true);
    try {
      await taskService.deleteTask(task.uuid);
      onTaskSaved();
      onClose();
    } catch (err) {
      console.error('[TaskModal] Failed to delete task:', err);
    } finally {
      setIsSubmitting(false);
      setDeleteTaskDialog(false);
    }
  };

  // Submit handler
  const handleSubmit = useCallback(async (e?: React.FormEvent) => {
    e?.preventDefault();
    
    if (!description.trim()) {
      setError('Description is required');
      return;
    }
    
    setIsSubmitting(true);
    setError(null);
    
    try {
      if (isEditMode && task) {
        // Edit mode: update task
        // Description
        if (description !== task.description) {
          await taskService.modifyDescription(task.uuid, description);
        }
        
        // Project
        const currentProject = task.project || '';
        const newProject = project.replace(/\s+/g, '.'); // Convert spaces to dots
        if (newProject !== currentProject) {
          if (newProject) {
            await taskService.assignProject(task.uuid, newProject);
          } else {
            await taskService.removeProject(task.uuid);
          }
        }
        
        // Priority
        if (priority !== (task.priority || '')) {
          await taskService.setPriority(task.uuid, priority || undefined);
        }
        
        // Due date
        if (dueDate !== formatDateForInput(task.due)) {
          await taskService.setDueDate(task.uuid, dueDate || undefined);
        }
        
        // Scheduled date
        if (scheduledDate !== formatDateForInput(task.scheduled)) {
          await taskService.setScheduledDate(task.uuid, scheduledDate || undefined);
        }
        
        // Wait date
        if (waitDate !== formatDateForInput(task.wait)) {
          await taskService.setWaitDate(task.uuid, waitDate || undefined);
        }
        
        // Until date
        if (untilDate !== formatDateForInput(task.until)) {
          await taskService.setUntilDate(task.uuid, untilDate || undefined);
        }
        
        // Recurrence (only for non-child recurring tasks)
        if (!task.parent && recurrence !== (task.recur || '')) {
          await taskService.setRecurrence(task.uuid, recurrence || undefined);
        }
        
        // Add new tags
        const originalTags = task.tags || [];
        for (const tag of currentTags) {
          if (!originalTags.includes(tag)) {
            await taskService.assignTag(task.uuid, tag);
          }
        }
        
        onTaskSaved();
        onClose();
      } else {
        // Create mode
        // Note: wait and until can only be set after task creation via modify
        await taskService.createTask({
          description: description.trim(),
          project: project.replace(/\s+/g, '.') || undefined,
          tags: currentTags.length > 0 ? currentTags : undefined,
          priority: priority || undefined,
          due: dueDate || undefined,
          scheduled: scheduledDate || undefined,
          recur: recurrence || undefined,
        });
        
        onTaskSaved();
        onClose();
      }
    } catch (err: any) {
      console.error('[TaskModal] Failed to save task:', err);
      setError(err.message || 'Failed to save task');
    } finally {
      setIsSubmitting(false);
    }
  }, [
    isEditMode, task, description, project, priority, dueDate, scheduledDate, 
    waitDate, untilDate, recurrence, currentTags, onTaskSaved, onClose
  ]);

  // Handle Enter in description field
  const handleDescriptionKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey && !isEditMode) {
      e.preventDefault();
      handleSubmit();
    }
  };

  if (!isOpen) return null;

  return (
    <>
      {/* Backdrop */}
      <div 
        className="fixed inset-0 bg-background/80 backdrop-blur-sm z-[800]"
        onClick={onClose}
      />
      
      {/* Modal */}
      <div className="fixed inset-0 z-[850] flex items-start justify-center pt-[5vh] overflow-y-auto pb-10">
        <div className="bg-card border-2 border-border w-full max-w-2xl mx-4 shadow-2xl">
          {/* Header */}
          <div className="px-4 py-3 bg-card flex justify-between items-center border-b-2 border-border sticky top-0 z-10">
            <h2 className="text-lg font-bold text-accent uppercase tracking-wide flex items-center gap-2">
              {isEditMode ? <Edit3 size={20} /> : <Plus size={20} />}
              {isEditMode ? 'Edit Task' : 'New Task'}
            </h2>
            <button 
              onClick={onClose}
              className="text-destructive hover:text-destructive/80 transition-colors focus:outline-none border-2 border-destructive px-2 py-1 hover:bg-destructive/10"
              title="Close (Esc)"
            >
              <X size={16} />
            </button>
          </div>
          
          {/* Form */}
          <form onSubmit={handleSubmit} className="p-4 space-y-4">
            {error && (
              <div className="p-3 bg-destructive/10 text-destructive text-sm border-2 border-destructive">
                {error}
              </div>
            )}
            
            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="description" className="text-xs uppercase tracking-wide text-secondary">
                Description *
              </Label>
              <Input
                ref={inputRef}
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                onKeyDown={handleDescriptionKeyDown}
                placeholder="What needs to be done?"
                className="font-mono"
                disabled={isSubmitting}
                autoComplete="off"
              />
            </div>
            
            {/* Project and Priority row */}
            <div className="grid grid-cols-2 gap-4">
              {/* Project */}
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-wide text-secondary">
                  Project
                </Label>
                {!showCustomProjectInput ? (
                  <Select 
                    value={project || '__none__'} 
                    onValueChange={handleProjectSelect} 
                    disabled={isSubmitting}
                  >
                    <SelectTrigger className="font-mono">
                      <SelectValue placeholder="None" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__none__">None</SelectItem>
                      {project && !existingProjects.includes(project) && (
                        <SelectItem value={project}>{project}</SelectItem>
                      )}
                      {existingProjects.map(p => (
                        <SelectItem key={p} value={p}>{p}</SelectItem>
                      ))}
                      <div className="border-t border-border my-1" />
                      <SelectItem value="__custom__">
                        <span className="flex items-center gap-2">
                          <Plus size={14} />
                          New project...
                        </span>
                      </SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <div className="flex gap-1">
                    <Input
                      value={project}
                      onChange={(e) => setProject(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          setShowCustomProjectInput(false);
                        }
                        if (e.key === 'Escape') {
                          setShowCustomProjectInput(false);
                          setProject('');
                        }
                      }}
                      placeholder="Project name..."
                      className="font-mono text-sm flex-1"
                      disabled={isSubmitting}
                      autoFocus
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowCustomProjectInput(false)}
                    >
                      <Check size={14} />
                    </Button>
                  </div>
                )}
              </div>
              
              {/* Priority */}
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-wide text-secondary">
                  Priority
                </Label>
                <Select 
                  value={priority || '__none__'} 
                  onValueChange={(v) => setPriority(v === '__none__' ? '' : v as 'H' | 'M' | 'L')} 
                  disabled={isSubmitting}
                >
                  <SelectTrigger className="font-mono">
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    <SelectItem value="H">High (H)</SelectItem>
                    <SelectItem value="M">Medium (M)</SelectItem>
                    <SelectItem value="L">Low (L)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            
            {/* Tags */}
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-wide text-secondary">
                Tags
              </Label>
              
              {/* Current tags */}
              {currentTags.length > 0 && (
                <div className="flex flex-wrap gap-2 mb-2">
                  {currentTags.map(tag => (
                    <span 
                      key={tag} 
                      className="px-2 py-1 bg-surface text-accent text-sm group/tag relative hover:bg-highlight flex items-center gap-1"
                    >
                      +{tag}
                      <button
                        type="button"
                        onClick={() => handleRemoveTag(tag)}
                        className="text-secondary hover:text-sol-red"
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
                  value={tagsInput}
                  onChange={(e) => setTagsInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTag(tagsInput);
                    }
                  }}
                  placeholder="Add tag (Enter to add)"
                  className="font-mono flex-1"
                  disabled={isSubmitting}
                  list="tag-suggestions"
                />
                <datalist id="tag-suggestions">
                  {existingTags.filter(t => !currentTags.includes(t)).map(tag => (
                    <option key={tag} value={tag} />
                  ))}
                </datalist>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => handleAddTag(tagsInput)}
                  disabled={isSubmitting || !tagsInput.trim()}
                >
                  <Plus size={14} />
                </Button>
              </div>
              
              {/* Tag suggestions */}
              {existingTags.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {existingTags.filter(t => !currentTags.includes(t)).slice(0, 8).map(tag => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => handleAddTag(tag)}
                      className="text-xs px-2 py-0.5 border border-border text-muted-foreground hover:text-foreground hover:border-accent transition-colors"
                      disabled={isSubmitting}
                    >
                      +{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
            
            {/* Due Date and Recurrence row */}
            <div className="grid grid-cols-2 gap-4">
              {/* Due Date */}
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-wide text-secondary">
                  Due Date
                </Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full justify-start text-left font-mono"
                      disabled={isSubmitting}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {dueDate || 'No due date'}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className={tuiPopover} align="start">
                    <Calendar
                      mode="single"
                      selected={parseDateForCalendar(dueDate)}
                      onSelect={handleDateSelect(setDueDate)}
                      className={tuiCalendar}
                    />
                    {dueDate && (
                      <div className="p-2 border-t border-border">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => setDueDate('')}
                          className="w-full"
                        >
                          Clear date
                        </Button>
                      </div>
                    )}
                  </PopoverContent>
                </Popover>
              </div>
              
              {/* Recurrence */}
              <div className="space-y-2">
                <Label className="text-xs uppercase tracking-wide text-secondary flex items-center gap-1">
                  <Repeat size={12} />
                  Recurrence
                </Label>
                {task?.parent ? (
                  <span className="text-sm text-accent">{task.recur || '-'} (inherited)</span>
                ) : !showCustomRecurInput ? (
                  <Select 
                    value={recurrence || '__none__'} 
                    onValueChange={(v) => handleRecurSelect(v === '__none__' ? '' : v)} 
                    disabled={isSubmitting}
                  >
                    <SelectTrigger className="font-mono">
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
                      value={recurrence}
                      onChange={(e) => setRecurrence(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          setShowCustomRecurInput(false);
                        }
                        if (e.key === 'Escape') {
                          setShowCustomRecurInput(false);
                          setRecurrence(task?.recur || '');
                        }
                      }}
                      placeholder="e.g., 2weeks"
                      className="font-mono text-sm flex-1"
                      disabled={isSubmitting}
                      autoFocus
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowCustomRecurInput(false)}
                    >
                      <Check size={14} />
                    </Button>
                  </div>
                )}
                {recurrence && !dueDate && (
                  <p className="text-xs text-sol-yellow">
                    Recurring tasks require a due date
                  </p>
                )}
              </div>
            </div>
            
            {/* Advanced Section Toggle */}
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="flex items-center gap-2 text-xs text-secondary hover:text-primary w-full py-2 border-t border-border"
            >
              {showAdvanced ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
              Advanced Options
              {(scheduledDate || waitDate || untilDate || (isEditMode && currentDependencies.length > 0)) && (
                <span className="text-accent">*</span>
              )}
            </button>
            
            {showAdvanced && (
              <div className="space-y-4 pl-2 border-l-2 border-border">
                {/* Additional dates */}
                <div className="grid grid-cols-3 gap-4">
                  {/* Scheduled */}
                  <div className="space-y-2">
                    <Label className="text-xs uppercase tracking-wide text-secondary">
                      Scheduled
                    </Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full justify-start text-left font-mono text-xs h-8"
                          disabled={isSubmitting}
                        >
                          <CalendarIcon className="mr-1 h-3 w-3" />
                          {scheduledDate || '-'}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className={tuiPopover} align="start">
                        <Calendar
                          mode="single"
                          selected={parseDateForCalendar(scheduledDate)}
                          onSelect={handleDateSelect(setScheduledDate)}
                          className={tuiCalendar}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                  
                  {/* Wait */}
                  <div className="space-y-2">
                    <Label className="text-xs uppercase tracking-wide text-secondary">
                      Wait Until
                    </Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full justify-start text-left font-mono text-xs h-8"
                          disabled={isSubmitting}
                        >
                          <CalendarIcon className="mr-1 h-3 w-3" />
                          {waitDate || '-'}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className={tuiPopover} align="start">
                        <Calendar
                          mode="single"
                          selected={parseDateForCalendar(waitDate)}
                          onSelect={handleDateSelect(setWaitDate)}
                          className={tuiCalendar}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                  
                  {/* Until */}
                  <div className="space-y-2">
                    <Label className="text-xs uppercase tracking-wide text-secondary">
                      Until
                    </Label>
                    <Popover>
                      <PopoverTrigger asChild>
                        <Button
                          type="button"
                          variant="outline"
                          className="w-full justify-start text-left font-mono text-xs h-8"
                          disabled={isSubmitting}
                        >
                          <CalendarIcon className="mr-1 h-3 w-3" />
                          {untilDate || '-'}
                        </Button>
                      </PopoverTrigger>
                      <PopoverContent className={tuiPopover} align="start">
                        <Calendar
                          mode="single"
                          selected={parseDateForCalendar(untilDate)}
                          onSelect={handleDateSelect(setUntilDate)}
                          className={tuiCalendar}
                        />
                      </PopoverContent>
                    </Popover>
                  </div>
                </div>
                
                {/* Dependencies (edit mode only) */}
                {isEditMode && task && (
                  <div className="space-y-2">
                    <Label className="text-xs uppercase tracking-wide text-secondary flex items-center gap-1">
                      <Link size={12} />
                      Dependencies
                    </Label>
                    
                    {/* Current dependencies */}
                    {dependencyTasks.length > 0 ? (
                      <div className="space-y-1">
                        {dependencyTasks.map(depTask => (
                          <div 
                            key={depTask.uuid} 
                            className="flex items-center justify-between p-2 bg-surface border border-border text-sm group"
                          >
                            <div className="flex-1 min-w-0">
                              <span className="text-primary truncate block">{depTask.description}</span>
                              <span className="text-xs text-secondary font-mono">{depTask.uuid.slice(0, 8)}</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveDependency(depTask.uuid)}
                              className="ml-2 text-secondary hover:text-sol-red opacity-0 group-hover:opacity-100 transition-opacity p-1"
                              disabled={isSubmitting}
                            >
                              <Unlink size={14} />
                            </button>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-secondary italic">No dependencies</p>
                    )}
                    
                    {/* Add dependency picker */}
                    {!showDependencyPicker ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => setShowDependencyPicker(true)}
                        disabled={isSubmitting || availableForDependency.length === 0}
                        className="text-xs"
                      >
                        <Plus size={12} className="mr-1" />
                        Add Dependency
                      </Button>
                    ) : (
                      <div className="space-y-2 p-2 border border-border bg-card">
                        <div className="flex gap-2">
                          <Input
                            value={dependencySearch}
                            onChange={(e) => setDependencySearch(e.target.value)}
                            placeholder="Search tasks..."
                            className="flex-1 text-xs h-8"
                            autoFocus
                          />
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setShowDependencyPicker(false);
                              setDependencySearch('');
                            }}
                          >
                            <X size={12} />
                          </Button>
                        </div>
                        <div className="max-h-32 overflow-y-auto space-y-1">
                          {filteredDependencyTasks.map(t => (
                            <button
                              key={t.uuid}
                              type="button"
                              onClick={() => handleAddDependency(t.uuid)}
                              className="w-full text-left p-2 hover:bg-highlight text-xs border border-transparent hover:border-accent"
                              disabled={isSubmitting}
                            >
                              <span className="block truncate">{t.description}</span>
                              <span className="text-secondary font-mono">{t.uuid.slice(0, 8)}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                    
                    {/* Reverse dependencies */}
                    {reverseDependencies.length > 0 && (
                      <div className="mt-2">
                        <span className="text-xs text-secondary">
                          Blocked by this task ({reverseDependencies.length}):
                        </span>
                        <div className="mt-1 space-y-1">
                          {reverseDependencies.slice(0, 3).map(t => (
                            <div key={t.uuid} className="text-xs text-muted-foreground truncate">
                              {t.description}
                            </div>
                          ))}
                          {reverseDependencies.length > 3 && (
                            <div className="text-xs text-secondary">
                              +{reverseDependencies.length - 3} more
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
            
            {/* Annotations (edit mode only) */}
            {isEditMode && task && (
              <div className="space-y-2 pt-4 border-t border-border">
                <Label className="text-xs uppercase tracking-wide text-secondary">
                  Annotations
                </Label>
                
                {task.annotations && task.annotations.length > 0 ? (
                  <ul className="space-y-2">
                    {task.annotations.map((ann, idx) => (
                      <li key={idx} className="text-sm bg-surface border border-border p-2 relative group">
                        <span className="text-secondary text-xs block mb-1">
                          {formatDateForDisplay(ann.entry)}
                        </span>
                        <div className="pr-6 break-words text-xs">
                          <Linkify text={ann.description} />
                        </div>
                        <button
                          type="button"
                          onClick={() => setDeleteAnnotationDialog({ isOpen: true, text: ann.description })}
                          className="absolute top-2 right-2 text-secondary hover:text-sol-red opacity-0 group-hover:opacity-100 transition-opacity"
                          disabled={isSubmitting}
                        >
                          <Trash2 size={12} />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-secondary italic">No annotations</p>
                )}
                
                <div className="flex gap-2">
                  <Input
                    value={newAnnotation}
                    onChange={(e) => setNewAnnotation(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddAnnotation();
                      }
                    }}
                    placeholder="Add annotation..."
                    className="flex-1 text-sm"
                    disabled={isSubmitting}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddAnnotation}
                    disabled={isSubmitting || !newAnnotation.trim()}
                  >
                    <Plus size={14} />
                  </Button>
                </div>
              </div>
            )}
            
            {/* Metadata (edit mode only) */}
            {isEditMode && task && (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs pt-4 border-t border-border">
                <div>
                  <span className="text-secondary block">Urgency</span>
                  <span className="font-mono">{task.urgency?.toFixed(2) || '-'}</span>
                </div>
                <div>
                  <span className="text-secondary block">Created</span>
                  <span>{formatDateForDisplay(task.entry)}</span>
                </div>
                {task.modified && (
                  <div>
                    <span className="text-secondary block">Modified</span>
                    <span>{formatDateForDisplay(task.modified)}</span>
                  </div>
                )}
                {task.start && (
                  <div>
                    <span className="text-secondary block">Started</span>
                    <span className="text-accent">{formatDateForDisplay(task.start)}</span>
                  </div>
                )}
                <div className="col-span-2 md:col-span-4">
                  <span className="text-secondary block">UUID</span>
                  <span className="font-mono text-secondary select-all">{task.uuid}</span>
                </div>
              </div>
            )}
            
            {/* Actions */}
            <div className="flex gap-2 justify-between pt-4 border-t border-border">
              <div>
                {isEditMode && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => setDeleteTaskDialog(true)}
                    disabled={isSubmitting}
                    className="flex items-center gap-2"
                  >
                    <Trash2 size={14} />
                    Delete
                  </Button>
                )}
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={onClose}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmitting || !description.trim()}
                >
                  {isSubmitting ? 'Saving...' : isEditMode ? 'Save Changes' : 'Create Task'}
                </Button>
              </div>
            </div>
          </form>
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
