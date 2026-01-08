import React from 'react';
import { CalendarIcon } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { tuiCalendar, tuiPopover } from '@/lib/tui';

interface DatesSectionProps {
  // Due date
  dueDate: string;
  setDueDate: (value: string) => void;
  
  // Advanced dates (optional - shown in advanced section)
  scheduledDate?: string;
  setScheduledDate?: (value: string) => void;
  waitDate?: string;
  setWaitDate?: (value: string) => void;
  untilDate?: string;
  setUntilDate?: (value: string) => void;
  
  // UI state
  isSubmitting: boolean;
  
  // Mode: 'simple' (just due date) or 'advanced' (all dates)
  mode?: 'simple' | 'advanced';
}

export const DatesSection: React.FC<DatesSectionProps> = ({
  dueDate,
  setDueDate,
  scheduledDate,
  setScheduledDate,
  waitDate,
  setWaitDate,
  untilDate,
  setUntilDate,
  isSubmitting,
  mode = 'simple',
}) => {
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

  if (mode === 'simple') {
    return (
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
          <PopoverContent className={`${tuiPopover} z-[900]`} align="start">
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
    );
  }

  // Advanced mode with all date fields
  return (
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
          <PopoverContent className={`${tuiPopover} z-[900]`} align="start">
            <Calendar
              mode="single"
              selected={parseDateForCalendar(scheduledDate || '')}
              onSelect={handleDateSelect(setScheduledDate!)}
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
          <PopoverContent className={`${tuiPopover} z-[900]`} align="start">
            <Calendar
              mode="single"
              selected={parseDateForCalendar(waitDate || '')}
              onSelect={handleDateSelect(setWaitDate!)}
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
          <PopoverContent className={`${tuiPopover} z-[900]`} align="start">
            <Calendar
              mode="single"
              selected={parseDateForCalendar(untilDate || '')}
              onSelect={handleDateSelect(setUntilDate!)}
              className={tuiCalendar}
            />
          </PopoverContent>
        </Popover>
      </div>
    </div>
  );
};
