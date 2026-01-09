import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';

import { Edit3, ChevronDown, ChevronUp, Plus, X, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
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

import { BasicFieldsSection } from './BasicFieldsSection';
import { DatesSection } from './DatesSection';
import { RecurrenceSection } from './RecurrenceSection';
import { DependenciesSection } from './DependenciesSection';
import { AnnotationsSection } from './AnnotationsSection';

import { taskService } from '../../services/taskwarrior';
import { Task } from '../../types/task';
import { formatDateForInput, formatDateForDisplay } from '../../utils/format';
import { tuiAlertDialog, tuiAlertDialogTitle, tuiAlertDialogDescription } from '@/lib/tui';
import { TIMING, KEYS } from '../../constants';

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
    if (!task?.depends || typeof task.depends !== 'string') return [];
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
      if (!t.depends || typeof t.depends !== 'string') return false;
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
      }, TIMING.FOCUS_DELAY);
    }
  }, [isOpen, task]);

  // Handle escape key
  useEffect(() => {
    if (!isOpen) return;
    
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === KEYS.ESCAPE) {
        e.preventDefault();
        onClose();
      }
    };
    
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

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
            
            {/* Basic Fields */}
            <BasicFieldsSection
              description={description}
              setDescription={setDescription}
              handleDescriptionKeyDown={handleDescriptionKeyDown}
              inputRef={inputRef}
              project={project}
              setProject={setProject}
              showCustomProjectInput={showCustomProjectInput}
              setShowCustomProjectInput={setShowCustomProjectInput}
              existingProjects={existingProjects}
              handleProjectSelect={handleProjectSelect}
              priority={priority}
              setPriority={setPriority}
              currentTags={currentTags}
              tagsInput={tagsInput}
              setTagsInput={setTagsInput}
              handleAddTag={handleAddTag}
              handleRemoveTag={handleRemoveTag}
              existingTags={existingTags}
              isSubmitting={isSubmitting}
            />
            
            {/* Due Date and Recurrence row */}
            <div className="grid grid-cols-2 gap-4">
              <DatesSection
                dueDate={dueDate}
                setDueDate={setDueDate}
                isSubmitting={isSubmitting}
                mode="simple"
              />
              
              <RecurrenceSection
                recurrence={recurrence}
                setRecurrence={setRecurrence}
                showCustomRecurInput={showCustomRecurInput}
                setShowCustomRecurInput={setShowCustomRecurInput}
                handleRecurSelect={handleRecurSelect}
                dueDate={dueDate}
                task={task}
                isSubmitting={isSubmitting}
              />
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
                <DatesSection
                  dueDate={dueDate}
                  setDueDate={setDueDate}
                  scheduledDate={scheduledDate}
                  setScheduledDate={setScheduledDate}
                  waitDate={waitDate}
                  setWaitDate={setWaitDate}
                  untilDate={untilDate}
                  setUntilDate={setUntilDate}
                  isSubmitting={isSubmitting}
                  mode="advanced"
                />
                
                {/* Dependencies (edit mode only) */}
                {isEditMode && task && (
                  <DependenciesSection
                    dependencyTasks={dependencyTasks}
                    reverseDependencies={reverseDependencies}
                    showDependencyPicker={showDependencyPicker}
                    setShowDependencyPicker={setShowDependencyPicker}
                    dependencySearch={dependencySearch}
                    setDependencySearch={setDependencySearch}
                    filteredDependencyTasks={filteredDependencyTasks}
                    availableForDependency={availableForDependency}
                    handleAddDependency={handleAddDependency}
                    handleRemoveDependency={handleRemoveDependency}
                    isSubmitting={isSubmitting}
                  />
                )}
              </div>
            )}
            
            {/* Annotations (edit mode only) */}
            {isEditMode && task && (
              <AnnotationsSection
                task={task}
                newAnnotation={newAnnotation}
                setNewAnnotation={setNewAnnotation}
                handleAddAnnotation={handleAddAnnotation}
                setDeleteAnnotationDialog={setDeleteAnnotationDialog}
                isSubmitting={isSubmitting}
              />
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
