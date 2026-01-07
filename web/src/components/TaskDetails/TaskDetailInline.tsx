import React, { useState } from 'react';
import { Task } from '../../types/task';
import { Trash2, Plus } from 'lucide-react';
import { taskService } from '../../services/taskwarrior';
import { Linkify } from '../../utils/text';

interface TaskDetailInlineProps {
  task: Task;
  onUpdate: () => void;
}

export const TaskDetailInline: React.FC<TaskDetailInlineProps> = ({ task, onUpdate }) => {
  const [newAnnotation, setNewAnnotation] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  return (
    <div className="p-6 bg-surface border-t border-border cursor-default" onClick={(e) => e.stopPropagation()}>
      <div className="space-y-6">
        {/* Meta Info Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-x-8 gap-y-4 text-sm">
          <div>
            <span className="text-secondary block mb-1">Project</span>
            <span className="font-medium text-primary">{task.project || '-'}</span>
          </div>
          <div>
            <span className="text-secondary block mb-1">Status</span>
            <span className="font-medium text-primary capitalize">{task.status}</span>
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
              {task.entry ? new Date(task.entry.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, '$1-$2-$3T$4:$5:$6Z')).toLocaleDateString() : '-'}
            </span>
          </div>
          <div>
            <span className="text-secondary block mb-1">Due</span>
            <span className="font-medium text-primary">
              {task.due ? new Date(task.due.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, '$1-$2-$3T$4:$5:$6Z')).toLocaleDateString() : '-'}
            </span>
          </div>
          <div className="col-span-2">
            <span className="text-secondary block mb-1">UUID</span>
            <span className="font-mono text-xs text-secondary break-all select-all">
              {task.uuid}
            </span>
          </div>
        </div>

        {/* Tags */}
        {task.tags && task.tags.length > 0 && (
          <div>
            <span className="text-secondary block text-sm mb-2">Tags</span>
            <div className="flex flex-wrap gap-2">
              {task.tags.map(tag => (
                <span key={tag} className="px-2 py-1 bg-surface text-accent text-sm rounded-md">
                  {tag}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Annotations */}
        <div>
          <span className="text-secondary block text-sm mb-2">Annotations</span>
          
          {task.annotations && task.annotations.length > 0 ? (
            <ul className="space-y-2 mb-4">
              {task.annotations.map((ann, idx) => (
                <li key={idx} className="text-sm text-primary bg-card border border-border p-3 rounded relative group">
                  <span className="text-secondary text-xs block mb-1">
                    {new Date(ann.entry.replace(/(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z/, '$1-$2-$3T$4:$5:$6Z')).toLocaleDateString()}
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
            <input
              type="text"
              value={newAnnotation}
              onChange={(e) => setNewAnnotation(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleAddAnnotation()}
              placeholder="Add an annotation..."
              className="flex-1 px-3 py-2 text-sm border border-border rounded-md focus:ring-2 focus:ring-accent focus:border-transparent bg-card text-primary placeholder-secondary"
              disabled={isSubmitting}
            />
            <button
              onClick={handleAddAnnotation}
              disabled={!newAnnotation.trim() || isSubmitting}
              className="px-3 py-2 bg-card border border-border text-primary rounded-md hover:bg-surface transition-colors disabled:opacity-50"
            >
              <Plus size={18} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};