import React, { useState, useMemo } from 'react';
import { Task } from '../../types/task';
import { Trash2, Plus, Edit2, Check, X, Play, Square, Calendar } from 'lucide-react';
import { taskService } from '../../services/taskwarrior';
import { Linkify } from '../../utils/text';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';

interface TaskDetailInlineProps {
  task: Task;
  tasks: Task[];
  onUpdate: () => void;
}

export const TaskDetailInline: React.FC<TaskDetailInlineProps> = ({ task, tasks, onUpdate }) => {
  const [newAnnotation, setNewAnnotation] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isEditingDescription, setIsEditingDescription] = useState(false);
  const [editedDescription, setEditedDescription] = useState(task.description);
  const [isEditingDue, setIsEditingDue] = useState(false);
  const [editedDue, setEditedDue] = useState('');
  const [isEditingScheduled, setIsEditingScheduled] = useState(false);
  const [editedScheduled, setEditedScheduled] = useState('');
  const [isEditingWait, setIsEditingWait] = useState(false);
  const [editedWait, setEditedWait] = useState('');
  const [newTag, setNewTag] = useState('');
  const [newProject, setNewProject] = useState('');
  const [showCustomProjectInput, setShowCustomProjectInput] = useState(false);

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

  const formatDateForInput = (dateStr?: string): string => {
    if (!dateStr) return '';
    try {
      // TaskWarrior format: 20260107T213000Z
      const formatted = dateStr.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, '$1-$2-$3');
      return formatted;
    } catch (e) {
      return '';
    }
  };

  const formatDateForDisplay = (dateStr?: string): string => {
    if (!dateStr) return '-';
    try {
      const date = new Date(dateStr.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, '$1-$2-$3T$4:$5:$6Z'));
      return date.toLocaleDateString();
    } catch (e) {
      return '-';
    }
  };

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
    if (!confirm('Are you sure you want to remove this annotation?')) return;
    
    setIsSubmitting(true);
    try {
      await taskService.removeAnnotation(task.uuid, text);
      onUpdate();
    } catch (error) {
      console.error('Failed to remove annotation:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveDescription = async () => {
    if (!editedDescription.trim()) return;
    
    setIsSubmitting(true);
    try {
      await taskService.modifyDescription(task.uuid, editedDescription);
      setIsEditingDescription(false);
      onUpdate();
    } catch (error) {
      console.error('Failed to modify description:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteTask = async () => {
    if (!confirm('Are you sure you want to delete this task? This action cannot be undone.')) return;
    
    setIsSubmitting(true);
    try {
      await taskService.deleteTask(task.uuid);
      onUpdate();
    } catch (error) {
      console.error('Failed to delete task:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStartTask = async () => {
    setIsSubmitting(true);
    try {
      await taskService.startTask(task.uuid);
      onUpdate();
    } catch (error) {
      console.error('Failed to start task:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleStopTask = async () => {
    setIsSubmitting(true);
    try {
      await taskService.stopTask(task.uuid);
      onUpdate();
    } catch (error) {
      console.error('Failed to stop task:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveDueDate = async () => {
    setIsSubmitting(true);
    try {
      await taskService.setDueDate(task.uuid, editedDue || undefined);
      setIsEditingDue(false);
      onUpdate();
    } catch (error) {
      console.error('Failed to set due date:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveScheduled = async () => {
    setIsSubmitting(true);
    try {
      await taskService.setScheduledDate(task.uuid, editedScheduled || undefined);
      setIsEditingScheduled(false);
      onUpdate();
    } catch (error) {
      console.error('Failed to set scheduled date:', error);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveWait = async () => {
    setIsSubmitting(true);
    try {
      await taskService.setWaitDate(task.uuid, editedWait || undefined);
      setIsEditingWait(false);
      onUpdate();
    } catch (error) {
      console.error('Failed to set wait date:', error);
    } finally {
      setIsSubmitting(false);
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

  return (
    <div className="p-6 bg-surface border-t border-border cursor-default" onClick={(e) => e.stopPropagation()}>
      <div className="space-y-6">
        {/* Description Editor */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-secondary text-sm">Description</span>
            {!isEditingDescription ? (
              <button
                onClick={() => {
                  setEditedDescription(task.description);
                  setIsEditingDescription(true);
                }}
                className="text-secondary hover:text-accent transition-colors p-1"
                title="Edit description"
              >
                <Edit2 size={14} />
              </button>
            ) : null}
          </div>
          {isEditingDescription ? (
            <div className="flex gap-2">
              <Input
                type="text"
                value={editedDescription}
                onChange={(e) => setEditedDescription(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveDescription();
                  if (e.key === 'Escape') setIsEditingDescription(false);
                }}
                disabled={isSubmitting}
                autoFocus
                className="flex-1"
              />
              <Button
                onClick={handleSaveDescription}
                disabled={isSubmitting}
                size="icon"
              >
                <Check size={18} />
              </Button>
              <Button
                onClick={() => setIsEditingDescription(false)}
                disabled={isSubmitting}
                variant="outline"
                size="icon"
              >
                <X size={18} />
              </Button>
            </div>
          ) : (
            <div className="text-primary font-medium"><Linkify text={task.description} /></div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex gap-2 flex-wrap">
          {!task.start ? (
            <Button
              onClick={handleStartTask}
              disabled={isSubmitting}
              className="flex items-center gap-2"
            >
              <Play size={16} />
              Start Task
            </Button>
          ) : (
            <Button
              onClick={handleStopTask}
              disabled={isSubmitting}
              variant="outline"
              className="flex items-center gap-2"
            >
              <Square size={16} />
              Stop Task
            </Button>
          )}
          <Button
            onClick={handleDeleteTask}
            disabled={isSubmitting}
            variant="destructive"
            className="flex items-center gap-2"
          >
            <Trash2 size={16} />
            Delete Task
          </Button>
        </div>

        {/* Project Section */}
        <div>
          <span className="text-secondary block text-sm mb-2">Project</span>
          
          {task.project && (
            <div className="flex items-center gap-2 mb-3">
              <span className="px-3 py-1 bg-surface text-accent text-sm border border-border">
                {task.project}
              </span>
              <Button
                onClick={handleRemoveProject}
                disabled={isSubmitting}
                variant="ghost"
                size="sm"
                className="h-7 px-2"
              >
                <X size={14} />
              </Button>
            </div>
          )}

          {!showCustomProjectInput ? (
            <Select onValueChange={handleProjectSelectChange} disabled={isSubmitting}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder={task.project ? "Change project..." : "Select a project..."} />
              </SelectTrigger>
              <SelectContent>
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
                    Other (enter custom)...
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
        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-8 gap-y-4 text-sm">
          <div>
            <span className="text-secondary block mb-1">Project</span>
            <span className="font-medium text-primary">{task.project || '-'}</span>
          </div>
          <div>
            <span className="text-secondary block mb-1">Status</span>
            <span className="font-medium text-primary capitalize">
              {task.status}
              {task.start && task.status === 'pending' && (
                <span className="ml-2 text-accent text-xs">(active)</span>
              )}
            </span>
          </div>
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
          
          {/* Due Date with Editor */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-secondary">Due</span>
              {!isEditingDue && (
                <button
                  onClick={() => {
                    setEditedDue(formatDateForInput(task.due));
                    setIsEditingDue(true);
                  }}
                  className="text-secondary hover:text-accent transition-colors"
                  title="Edit due date"
                >
                  <Calendar size={12} />
                </button>
              )}
            </div>
            {isEditingDue ? (
              <div className="flex gap-1">
                <input
                  type="date"
                  value={editedDue}
                  onChange={(e) => setEditedDue(e.target.value)}
                  className="w-full px-2 py-1 text-xs border border-border rounded focus:ring-1 focus:ring-accent bg-card text-primary"
                  disabled={isSubmitting}
                />
                <button onClick={handleSaveDueDate} className="text-accent hover:opacity-80" disabled={isSubmitting}>
                  <Check size={14} />
                </button>
                <button onClick={() => setIsEditingDue(false)} className="text-secondary hover:text-primary" disabled={isSubmitting}>
                  <X size={14} />
                </button>
              </div>
            ) : (
              <span className="font-medium text-primary">
                {formatDateForDisplay(task.due)}
              </span>
            )}
          </div>

          {/* Scheduled Date with Editor */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-secondary">Scheduled</span>
              {!isEditingScheduled && (
                <button
                  onClick={() => {
                    setEditedScheduled(formatDateForInput(task.scheduled));
                    setIsEditingScheduled(true);
                  }}
                  className="text-secondary hover:text-accent transition-colors"
                  title="Edit scheduled date"
                >
                  <Calendar size={12} />
                </button>
              )}
            </div>
            {isEditingScheduled ? (
              <div className="flex gap-1">
                <input
                  type="date"
                  value={editedScheduled}
                  onChange={(e) => setEditedScheduled(e.target.value)}
                  className="w-full px-2 py-1 text-xs border border-border rounded focus:ring-1 focus:ring-accent bg-card text-primary"
                  disabled={isSubmitting}
                />
                <button onClick={handleSaveScheduled} className="text-accent hover:opacity-80" disabled={isSubmitting}>
                  <Check size={14} />
                </button>
                <button onClick={() => setIsEditingScheduled(false)} className="text-secondary hover:text-primary" disabled={isSubmitting}>
                  <X size={14} />
                </button>
              </div>
            ) : (
              <span className="font-medium text-primary">
                {formatDateForDisplay(task.scheduled)}
              </span>
            )}
          </div>

          {/* Wait Date with Editor */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-secondary">Wait</span>
              {!isEditingWait && (
                <button
                  onClick={() => {
                    setEditedWait(formatDateForInput(task.wait));
                    setIsEditingWait(true);
                  }}
                  className="text-secondary hover:text-accent transition-colors"
                  title="Edit wait date"
                >
                  <Calendar size={12} />
                </button>
              )}
            </div>
            {isEditingWait ? (
              <div className="flex gap-1">
                <input
                  type="date"
                  value={editedWait}
                  onChange={(e) => setEditedWait(e.target.value)}
                  className="w-full px-2 py-1 text-xs border border-border rounded focus:ring-1 focus:ring-accent bg-card text-primary"
                  disabled={isSubmitting}
                />
                <button onClick={handleSaveWait} className="text-accent hover:opacity-80" disabled={isSubmitting}>
                  <Check size={14} />
                </button>
                <button onClick={() => setIsEditingWait(false)} className="text-secondary hover:text-primary" disabled={isSubmitting}>
                  <X size={14} />
                </button>
              </div>
            ) : (
              <span className="font-medium text-primary">
                {formatDateForDisplay(task.wait)}
              </span>
            )}
          </div>

          {task.start && (
            <div>
              <span className="text-secondary block mb-1">Started</span>
              <span className="font-medium text-accent">
                {formatDateForDisplay(task.start)}
              </span>
            </div>
          )}

          {task.depends && (
            <div className="col-span-2">
              <span className="text-secondary block mb-1">Depends On</span>
              <span className="font-mono text-xs text-accent break-all">
                {task.depends}
              </span>
            </div>
          )}

          <div className="col-span-2">
            <span className="text-secondary block mb-1">UUID</span>
            <span className="font-mono text-xs text-secondary break-all select-all">
              {task.uuid}
            </span>
          </div>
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
            />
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
                  <div className="pr-8"><Linkify text={ann.description} /></div>
                  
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
      </div>
    </div>
  );
};