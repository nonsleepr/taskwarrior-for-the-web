import React from 'react';
import { Repeat, Plus, Check } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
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

interface RecurrenceSectionProps {
  recurrence: string;
  setRecurrence: (value: string) => void;
  showCustomRecurInput: boolean;
  setShowCustomRecurInput: (value: boolean) => void;
  handleRecurSelect: (value: string) => void;
  dueDate: string;
  task?: Task;
  isSubmitting: boolean;
}

export const RecurrenceSection: React.FC<RecurrenceSectionProps> = ({
  recurrence,
  setRecurrence,
  showCustomRecurInput,
  setShowCustomRecurInput,
  handleRecurSelect,
  dueDate,
  task,
  isSubmitting,
}) => {
  return (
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
          <SelectContent className="z-[900]">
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
  );
};
