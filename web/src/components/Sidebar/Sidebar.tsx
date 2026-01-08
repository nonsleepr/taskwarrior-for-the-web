import React, { useMemo } from 'react';

import { Task } from '../../types/task';
import { Sheet, SheetContent } from '@/components/ui/sheet';
import { tuiSheet } from '@/lib/tui';
import clsx from 'clsx';

interface SidebarProps {
  tasks: Task[];
  currentProject: string;
  onSelectProject: (project: string) => void;
  isOpen: boolean;
  onClose: () => void;
  showCompleted: boolean;
}

interface ProjectNodeProps {
  child: any;
  depth: number;
  parentPath: boolean[];
  isLast: boolean;
  isSelected: boolean;
  onSelectProject: (project: string) => void;
  onClose: () => void;
  handleDragStart: (e: React.DragEvent, value: string) => void;
  renderProjectNode: (node: any, depth: number, parentPath: boolean[]) => React.ReactNode[];
}

const ProjectNode: React.FC<ProjectNodeProps> = ({
  child,
  depth,
  parentPath,
  isLast,
  isSelected,
  onSelectProject,
  onClose,
  handleDragStart,
  renderProjectNode
}) => {
  const hasChildren = child._children && Object.keys(child._children).length > 0;
  const paddingLeft = 8;

  // Build the tree prefix based on depth and parent structure
  const buildPrefix = () => {
    if (depth === 0) return '';
    
    const parts: string[] = [];
    // Add continuation lines for each parent level
    for (let i = 0; i < depth - 1; i++) {
      parts.push(parentPath[i] ? '│ ' : '  ');
    }
    // Add the branch for this level
    parts.push(isLast ? '└─' : '├─');
    return parts.join('');
  };

  const prefix = buildPrefix();
  const newParentPath = [...parentPath, !isLast];

  return (
    <div>
      <button
        className={clsx(
          "w-full text-left py-0.5 text-sm rounded hover:bg-surface text-primary transition-colors flex items-center gap-1 font-mono leading-relaxed",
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
        <span className="text-secondary select-none">{prefix}</span>
        {hasChildren && <span className="text-secondary select-none">▾</span>}
        <span className="flex-1">{child._name}</span>
      </button>
      
      {hasChildren && (
        <div>
          {renderProjectNode(child._children, depth + 1, newParentPath)}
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
  showCompleted
}) => {
  const projectTree = useMemo(() => {
    const projects = new Set<string>();
    tasks.forEach(task => {
      const isCompleted = task.status === 'completed' || task.status === 'deleted';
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

  const handleDragStart = (e: React.DragEvent, value: string) => {
    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'project', value }));
    e.dataTransfer.effectAllowed = 'copy';

    // Hide sidebar on mobile when dragging starts to allow dropping on tasks
    if (window.innerWidth < 768) {
      // Use a small timeout to allow the drag image to be generated from the visible element
      setTimeout(() => {
        onClose();
      }, 10);
    }
  };

  const renderProjectNode = (node: any, depth: number = 0, parentPath: boolean[] = []) => {
    const children = Object.values(node).filter((v: any) => typeof v === 'object' && v._name);
    children.sort((a: any, b: any) => a._name.localeCompare(b._name));

    return children.map((child: any, index: number) => {
      const isLast = index === children.length - 1;
      const isSelected = Boolean(currentProject === child._fullPath || (currentProject && currentProject.startsWith(child._fullPath + '.')));

      return (
        <ProjectNode
          key={child._fullPath}
          child={child}
          depth={depth}
          parentPath={parentPath}
          isLast={isLast}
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
    <>
      <div className="flex border-b border-border bg-card sticky top-0 z-10 px-4 py-3">
        <h2 className="text-sm font-medium text-secondary uppercase tracking-wider">Projects</h2>
      </div>

      <div className="p-4 flex-1 overflow-y-auto">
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
    </>
  );

  return (
    <>
      {/* Desktop Sidebar - always visible */}
      <aside className="hidden md:flex w-64 bg-background border-r border-border overflow-y-auto flex-col h-full">
        {renderSidebarContent()}
      </aside>

      {/* Mobile Sidebar - Sheet component */}
      <Sheet open={isOpen} onOpenChange={(open) => !open && onClose()}>
        <SheetContent side="left" className={`${tuiSheet} w-64 p-0`}>
          {renderSidebarContent()}
        </SheetContent>
      </Sheet>
    </>
  );
};