import React from 'react';

import { Link, Unlink, Plus, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

import { Task } from '../../types/task';
import { UI_SIZES } from '../../constants';

interface DependenciesSectionProps {
  // Dependencies data
  dependencyTasks: Task[];
  reverseDependencies: Task[];
  
  // Dependency picker
  showDependencyPicker: boolean;
  setShowDependencyPicker: (value: boolean) => void;
  dependencySearch: string;
  setDependencySearch: (value: string) => void;
  filteredDependencyTasks: Task[];
  availableForDependency: Task[];
  
  // Actions
  handleAddDependency: (uuid: string) => void;
  handleRemoveDependency: (uuid: string) => void;
  
  // UI state
  isSubmitting: boolean;
}

export const DependenciesSection: React.FC<DependenciesSectionProps> = ({
  dependencyTasks,
  reverseDependencies,
  showDependencyPicker,
  setShowDependencyPicker,
  dependencySearch,
  setDependencySearch,
  filteredDependencyTasks,
  availableForDependency,
  handleAddDependency,
  handleRemoveDependency,
  isSubmitting,
}) => {
  return (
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
              <X size={UI_SIZES.MIN_TOUCH_TARGET} />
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
  );
};
