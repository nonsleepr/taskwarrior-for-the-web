import React, { useMemo, useState } from 'react';

import { ChevronRight } from 'lucide-react';
import clsx from 'clsx';

import { Sheet, SheetContent } from '@/components/ui/sheet';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';

import { Task } from '../../types/task';
import { tuiSheet } from '@/lib/tui';
import { TASK_STATUS, TIMING, FILTER_PREFIXES } from '../../constants';

interface SidebarProps {
  tasks: Task[];
  currentProject: string;
  onSelectProject: (project: string) => void;
  isOpen: boolean;
  onClose: () => void;
  showCompleted: boolean;
  onTagClick?: (tag: string) => void;
}

interface ProjectNodeProps {
  child: any;
  depth: number;
  isSelected: boolean;
  onSelectProject: (project: string) => void;
  onClose: () => void;
  handleDragStart: (e: React.DragEvent, value: string) => void;
  renderProjectNode: (node: any, depth: number) => React.ReactNode[];
}

const ProjectNode: React.FC<ProjectNodeProps> = ({
  child,
  depth,
  isSelected,
  onSelectProject,
  onClose,
  handleDragStart,
  renderProjectNode
}) => {
  const hasChildren = child._children && Object.keys(child._children).length > 0;
  const paddingLeft = 8 + (depth * 16); // 16px per level

  return (
    <div>
      <button
        className={clsx(
          "w-full text-left py-0.5 text-sm rounded hover:bg-surface text-primary transition-colors leading-relaxed normal-case",
          isSelected && "bg-surface font-medium"
        )}
        style={{ paddingLeft: `${paddingLeft}px` }}
        draggable={true}
        onDragStart={(e) => handleDragStart(e, child._fullPath)}
        onClick={() => {
          onSelectProject(child._fullPath);
          if (window.innerWidth < 768) onClose();
        }}
      >
        {child._name}
      </button>
      
      {hasChildren && (
        <div>
          {renderProjectNode(child._children, depth + 1)}
        </div>
      )}
    </div>
  );
};

export const Sidebar: React.FC<SidebarProps> = ({
  tasks,
  currentProject,
  onSelectProject,
  isOpen,
  onClose,
  showCompleted,
  onTagClick
}) => {
  const [projectsOpen, setProjectsOpen] = useState(true);
  const [tagsOpen, setTagsOpen] = useState(true);
  const projectTree = useMemo(() => {
    const projects = new Set<string>();
    tasks.forEach(task => {
      const isCompleted = task.status === TASK_STATUS.COMPLETED || task.status === TASK_STATUS.DELETED;
      if (task.project && (showCompleted || !isCompleted)) {
        projects.add(task.project);
      }
    });

    const tree: Record<string, any> = {};
    Array.from(projects).sort().forEach(project => {
      const parts = project.split('.');
      let current = tree;
      parts.forEach((part, index) => {
        if (!current[part]) {
          current[part] = {
            _name: part,
            _fullPath: parts.slice(0, index + 1).join('.'),
            _children: {}
          };
        }
        current = current[part]._children;
      });
    });
    return tree;
  }, [tasks, showCompleted]);

  const tagCloud = useMemo(() => {
    const tagCounts = new Map<string, number>();
    tasks.forEach(task => {
      const isCompleted = task.status === TASK_STATUS.COMPLETED || task.status === TASK_STATUS.DELETED;
      if (task.tags && (showCompleted || !isCompleted)) {
        task.tags.forEach(tag => {
          tagCounts.set(tag, (tagCounts.get(tag) || 0) + 1);
        });
      }
    });

    // Sort by count descending, then alphabetically
    return Array.from(tagCounts.entries())
      .sort((a, b) => {
        if (b[1] !== a[1]) {
          return b[1] - a[1]; // Sort by count descending
        }
        return a[0].localeCompare(b[0]); // Then alphabetically
      });
  }, [tasks, showCompleted]);

  const handleDragStart = (e: React.DragEvent, value: string) => {
    e.dataTransfer.setData('text/plain', JSON.stringify({ type: FILTER_PREFIXES.PROJECT.replace(':', ''), value }));
    e.dataTransfer.effectAllowed = 'copy';

    // Hide sidebar on mobile when dragging starts to allow dropping on tasks
    if (window.innerWidth < 768) {
      // Use a small timeout to allow the drag image to be generated from the visible element
      setTimeout(() => {
        onClose();
      }, TIMING.MOBILE_DRAG_DELAY);
    }
  };

  const renderProjectNode = (node: any, depth: number = 0) => {
    const children = Object.values(node).filter((v: any) => typeof v === 'object' && v._name);
    children.sort((a: any, b: any) => a._name.localeCompare(b._name));

    return children.map((child: any) => {
      const isSelected = Boolean(currentProject === child._fullPath || (currentProject && currentProject.startsWith(child._fullPath + '.')));

      return (
        <ProjectNode
          key={child._fullPath}
          child={child}
          depth={depth}
          isSelected={isSelected}
          onSelectProject={onSelectProject}
          onClose={onClose}
          handleDragStart={handleDragStart}
          renderProjectNode={renderProjectNode}
        />
      );
    });
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Projects Section */}
      <Collapsible open={projectsOpen} onOpenChange={setProjectsOpen}>
        <CollapsibleTrigger className="flex items-center gap-2 border-b border-border bg-card px-4 py-3 w-full hover:bg-surface transition-colors">
          <ChevronRight className={clsx("h-4 w-4 text-secondary transition-transform", projectsOpen && "rotate-90")} />
          <h2 className="text-sm font-medium text-secondary uppercase tracking-wider">Projects</h2>
        </CollapsibleTrigger>
        <CollapsibleContent className="overflow-y-auto">
          <div className="p-4">
            <div className="space-y-0">
              <button
                className={clsx(
                  "w-full text-left px-2 py-0.5 text-sm rounded hover:bg-surface text-primary font-medium transition-colors leading-relaxed",
                  !currentProject && "bg-surface"
                )}
                onClick={() => {
                  onSelectProject('');
                  if (window.innerWidth < 768) onClose();
                }}
              >
                All Tasks
              </button>
              {renderProjectNode(projectTree)}
            </div>
          </div>
        </CollapsibleContent>
      </Collapsible>

      {/* Tags Section */}
      {onTagClick && tagCloud.length > 0 && (
        <Collapsible open={tagsOpen} onOpenChange={setTagsOpen}>
          <CollapsibleTrigger className="flex items-center gap-2 border-b border-border bg-card px-4 py-3 w-full hover:bg-surface transition-colors">
            <ChevronRight className={clsx("h-4 w-4 text-secondary transition-transform", tagsOpen && "rotate-90")} />
            <h2 className="text-sm font-medium text-secondary uppercase tracking-wider">Tags</h2>
          </CollapsibleTrigger>
          <CollapsibleContent className="overflow-y-auto">
            <div className="p-4">
              <div className="flex flex-wrap gap-1">
                {tagCloud.map(([tag, count]) => (
                  <button
                    key={tag}
                    className="px-2 py-0.5 text-xs rounded bg-surface hover:bg-accent hover:text-accent-foreground text-primary transition-colors normal-case"
                    onClick={() => {
                      onTagClick(tag);
                      if (window.innerWidth < 768) onClose();
                    }}
                  >
                    {tag} <span className="text-secondary">({count})</span>
                  </button>
                ))}
              </div>
            </div>
          </CollapsibleContent>
        </Collapsible>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar - always visible */}
      <aside className="hidden md:flex w-64 bg-background border-r border-border flex-col h-full">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar - Sheet component */}
      <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <SheetContent side="left" className={`${tuiSheet} w-64 p-0 flex flex-col`}>
          {renderSidebarContent()}
        </SheetContent>
      </Sheet>
    </>
  );
};