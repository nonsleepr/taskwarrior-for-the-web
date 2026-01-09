import React, { RefObject } from 'react';

import { Plus, X, Check } from 'lucide-react';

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

import { UI_SIZES } from '../../constants';

interface BasicFieldsSectionProps {
  // Description
  description: string;
  setDescription: (value: string) => void;
  handleDescriptionKeyDown: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  inputRef: RefObject<HTMLInputElement>;
  
  // Project
  project: string;
  setProject: (value: string) => void;
  showCustomProjectInput: boolean;
  setShowCustomProjectInput: (value: boolean) => void;
  existingProjects: string[];
  handleProjectSelect: (value: string) => void;
  
  // Priority
  priority: 'H' | 'M' | 'L' | '';
  setPriority: (value: 'H' | 'M' | 'L' | '') => void;
  
  // Tags
  currentTags: string[];
  tagsInput: string;
  setTagsInput: (value: string) => void;
  handleAddTag: (tag: string) => void;
  handleRemoveTag: (tag: string) => void;
  existingTags: string[];
  
  // UI state
  isSubmitting: boolean;
}

export const BasicFieldsSection: React.FC<BasicFieldsSectionProps> = ({
  description,
  setDescription,
  handleDescriptionKeyDown,
  inputRef,
  project,
  setProject,
  showCustomProjectInput,
  setShowCustomProjectInput,
  existingProjects,
  handleProjectSelect,
  priority,
  setPriority,
  currentTags,
  tagsInput,
  setTagsInput,
  handleAddTag,
  handleRemoveTag,
  existingTags,
  isSubmitting,
}) => {
  return (
    <>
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
              <SelectContent className="z-[900]">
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
            <SelectContent className="z-[900]">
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
                  <X size={UI_SIZES.MIN_TOUCH_TARGET} />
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
    </>
  );
};
