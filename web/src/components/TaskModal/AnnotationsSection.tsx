import React from 'react';
import { Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Task } from '../../types/task';
import { Linkify } from '../../utils/text';
import { formatDateForDisplay } from '../../utils/format';

interface AnnotationsSectionProps {
  task: Task;
  newAnnotation: string;
  setNewAnnotation: (value: string) => void;
  handleAddAnnotation: () => void;
  setDeleteAnnotationDialog: (value: { isOpen: boolean; text?: string }) => void;
  isSubmitting: boolean;
}

export const AnnotationsSection: React.FC<AnnotationsSectionProps> = ({
  task,
  newAnnotation,
  setNewAnnotation,
  handleAddAnnotation,
  setDeleteAnnotationDialog,
  isSubmitting,
}) => {
  return (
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
  );
};
