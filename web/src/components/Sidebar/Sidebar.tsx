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

  const renderProjectNode = (node: any, depth: number = 0) => {
    const children = Object.values(node).filter((v: any) => typeof v === 'object' && v._name);
    children.sort((a: any, b: any) => a._name.localeCompare(b._name));

    return children.map((child: any) => {
      const isSelected = currentProject === child._fullPath || (currentProject && currentProject.startsWith(child._fullPath + '.'));
      const paddingLeft = depth * 12 + 8;

      return (
        <div key={child._fullPath}>
          <button
            className={clsx(
              "w-full text-left py-1.5 text-sm rounded hover:bg-surface text-primary transition-colors",
              isSelected && "bg-surface font-medium"
            )}
            style={{ paddingLeft: `${paddingLeft}px` }}
            draggable
            onDragStart={(e) => handleDragStart(e, child._fullPath)}
            onClick={() => {
              onSelectProject(child._fullPath);
              if (window.innerWidth < 768) onClose();
            }}
          >
            {child._name}
          </button>
          {child._children && renderProjectNode(child._children, depth + 1)}
        </div>
      );
    });
  };

  const renderSidebarContent = () => (
    <>
      <div className="flex border-b border-border bg-card sticky top-0 z-10 px-4 py-3">
        <h2 className="text-sm font-medium text-secondary uppercase tracking-wider">Projects</h2>
      </div>

      <div className="p-4 flex-1 overflow-y-auto">
        <div className="space-y-1">
          <button
            className={clsx(
              "w-full text-left px-2 py-1.5 text-sm rounded hover:bg-surface text-primary font-medium transition-colors",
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