import React, { useState, useEffect, useRef, useCallback } from 'react';
import { format } from 'date-fns';
import { CalendarIcon, Plus, X, Repeat } from 'lucide-react';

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

import { taskService } from '../../services/taskwarrior';
import { Task } from '../../types/task';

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

interface QuickAddTaskProps {
  isOpen: boolean;
  onClose: () => void;
  onTaskCreated: () => void;
  existingTasks?: Task[];
}

export const QuickAddTask: React.FC<QuickAddTaskProps> = ({
  isOpen,
  onClose,
  onTaskCreated,
  existingTasks = [],
}) => {
  const [description, setDescription] = useState('');
  const [project, setProject] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [priority, setPriority] = useState<'H' | 'M' | 'L' | ''>('');
  const [dueDate, setDueDate] = useState<Date | undefined>(undefined);
  const [recurrence, setRecurrence] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  const inputRef = useRef<HTMLInputElement>(null);

  // Extract unique projects and tags from existing tasks
  const existingProjects = React.useMemo(() => {
    const projects = new Set<string>();
    existingTasks.forEach(task => {
      if (task.project) projects.add(task.project);
    });
    return Array.from(projects).sort();
  }, [existingTasks]);

  const existingTags = React.useMemo(() => {
    const tags = new Set<string>();
    existingTasks.forEach(task => {
      if (task.tags) {
        task.tags.forEach(tag => tags.add(tag));
      }
    });
    return Array.from(tags).sort();
  }, [existingTasks]);

  // Focus input when opening
  useEffect(() => {
    if (isOpen && inputRef.current) {
      // Small delay to ensure the element is visible
      setTimeout(() => {
        inputRef.current?.focus();
      }, 50);
    }
  }, [isOpen]);

  // Reset form when closing
  useEffect(() => {
    if (!isOpen) {
      setDescription('');
      setProject('');
      setTagsInput('');
      setPriority('');
      setDueDate(undefined);
      setRecurrence('');
      setError(null);
    }
  }, [isOpen]);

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

  const handleSubmit = useCallback(async (e?: React.FormEvent) => {
    e?.preventDefault();
    
    if (!description.trim()) {
      setError('Description is required');
      return;
    }
    
    setIsSubmitting(true);
    setError(null);
    
    try {
      // Parse tags from input (comma or space separated)
      const tags = tagsInput
        .split(/[,\s]+/)
        .map(t => t.trim().replace(/^\+/, '')) // Remove leading + if present
        .filter(t => t.length > 0);
      
      await taskService.createTask({
        description: description.trim(),
        project: project || undefined,
        tags: tags.length > 0 ? tags : undefined,
        priority: priority || undefined,
        due: dueDate ? format(dueDate, 'yyyy-MM-dd') : undefined,
        recur: recurrence || undefined,
      });
      
      onTaskCreated();
      onClose();
    } catch (err: any) {
      console.error('[QuickAddTask] Failed to create task:', err);
      setError(err.message || 'Failed to create task');
    } finally {
      setIsSubmitting(false);
    }
  }, [description, project, tagsInput, priority, dueDate, recurrence, onTaskCreated, onClose]);

  // Handle Enter key in description field
  const handleDescriptionKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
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
      <div className="fixed inset-0 z-[850] flex items-start justify-center pt-[10vh]">
        <div className="bg-card border-2 border-border w-full max-w-lg mx-4 shadow-2xl">
          {/* Header */}
          <div className="px-4 py-3 bg-card flex justify-between items-center border-b-2 border-border">
            <h2 className="text-lg font-bold text-accent uppercase tracking-wide flex items-center gap-2">
              <Plus size={20} />
              New Task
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
            
            {/* Description (required) */}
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
                <Label htmlFor="project" className="text-xs uppercase tracking-wide text-secondary">
                  Project
                </Label>
                <Select 
                  value={project || '__none__'} 
                  onValueChange={(v) => setProject(v === '__none__' ? '' : v)} 
                  disabled={isSubmitting}
                >
                  <SelectTrigger className="font-mono">
                    <SelectValue placeholder="None" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none__">None</SelectItem>
                    {existingProjects.map(p => (
                      <SelectItem key={p} value={p}>{p}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {/* Allow typing custom project */}
                <Input
                  value={project}
                  onChange={(e) => setProject(e.target.value)}
                  placeholder="Or type new project..."
                  className="font-mono text-xs"
                  disabled={isSubmitting}
                />
              </div>
              
              {/* Priority */}
              <div className="space-y-2">
                <Label htmlFor="priority" className="text-xs uppercase tracking-wide text-secondary">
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
              <Label htmlFor="tags" className="text-xs uppercase tracking-wide text-secondary">
                Tags
              </Label>
              <Input
                id="tags"
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="tag1, tag2, tag3 (comma or space separated)"
                className="font-mono"
                disabled={isSubmitting}
              />
              {existingTags.length > 0 && (
                <div className="flex flex-wrap gap-1 mt-1">
                  {existingTags.slice(0, 10).map(tag => (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => {
                        const currentTags = tagsInput.split(/[,\s]+/).filter(t => t.trim());
                        if (!currentTags.includes(tag)) {
                          setTagsInput(prev => prev ? `${prev}, ${tag}` : tag);
                        }
                      }}
                      className="text-xs px-2 py-0.5 border border-border text-muted-foreground hover:text-foreground hover:border-accent transition-colors"
                      disabled={isSubmitting}
                    >
                      +{tag}
                    </button>
                  ))}
                </div>
              )}
            </div>
            
            {/* Due Date */}
            <div className="space-y-2">
              <Label className="text-xs uppercase tracking-wide text-secondary">
                Due Date
              </Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    className="w-full justify-start text-left font-mono"
                    disabled={isSubmitting}
                  >
                    <CalendarIcon className="mr-2 h-4 w-4" />
                    {dueDate ? format(dueDate, 'PPP') : 'No due date'}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={dueDate}
                    onSelect={setDueDate}
                    initialFocus
                  />
                  {dueDate && (
                    <div className="p-2 border-t border-border">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDueDate(undefined)}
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
              <Select 
                value={recurrence || '__none__'} 
                onValueChange={(v) => setRecurrence(v === '__none__' ? '' : v)} 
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
                </SelectContent>
              </Select>
              {recurrence && !dueDate && (
                <p className="text-xs text-sol-yellow">
                  Note: Recurring tasks require a due date
                </p>
              )}
            </div>
            
            {/* Actions */}
            <div className="flex gap-2 justify-end pt-2 border-t border-border">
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
                {isSubmitting ? 'Creating...' : 'Create Task'}
              </Button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
};
