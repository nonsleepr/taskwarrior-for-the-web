import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Task } from '../../types/task';
import clsx from 'clsx';
import { ChevronRight, Folder, ChevronDown, ChevronUp } from 'lucide-react';

interface ProjectPickerProps {
  tasks: Task[];
  currentProject: string;
  onSelectProject: (project: string) => void;
  showCompleted: boolean;
}

interface ProjectNode {
  _name: string;
  _fullPath: string;
  _children: Record<string, ProjectNode>;
  _taskCount: number;
  _completedCount: number;
}

export const ProjectPicker: React.FC<ProjectPickerProps> = ({
  tasks,
  currentProject,
  onSelectProject,
  showCompleted
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showExpandButton, setShowExpandButton] = useState(false);
  const [viewPath, setViewPath] = useState(() => {
    if (!currentProject) return '';
    const parts = currentProject.split('.');
    parts.pop();
    return parts.join('.');
  });
  const containerRef = useRef<HTMLDivElement>(null);

  // Sync viewPath when currentProject changes significantly (e.g. external filter change)
  // We only update if the current project is NOT a direct child of the current view path
  useEffect(() => {
    if (!currentProject) {
      setViewPath('');
      return;
    }

    // If we are viewing the project itself, don't jump up
    if (viewPath === currentProject) return;

    // If currentProject is a descendant of viewPath (or we are at root), stay here for inline expansion
    if (viewPath === '') return;
    if (currentProject.startsWith(viewPath + '.')) return;

    // Otherwise, jump to parent
    const parts = currentProject.split('.');
    parts.pop();
    setViewPath(parts.join('.'));
  }, [currentProject]);

  // Build the project tree with stats
  const { tree } = useMemo(() => {
    const tree: Record<string, ProjectNode> = {};
    
    // Helper to get or create node
    const getNode = (path: string[], root: Record<string, ProjectNode>): ProjectNode => {
      let current = root;
      let node: ProjectNode | null = null;
      
      path.forEach((part, index) => {
        if (!current[part]) {
          current[part] = {
            _name: part,
            _fullPath: path.slice(0, index + 1).join('.'),
            _children: {},
            _taskCount: 0,
            _completedCount: 0
          };
        }
        node = current[part];
        current = current[part]._children;
      });
      
      return node!;
    };

    tasks.forEach(task => {
      if (!task.project) return;
      
      const isCompleted = task.status === 'completed' || task.status === 'deleted';
      if (!showCompleted && isCompleted) return;

      const parts = task.project.split('.');
      
      // Update counts for all parent nodes
      for (let i = 1; i <= parts.length; i++) {
        const subPath = parts.slice(0, i);
        const node = getNode(subPath, tree);
        node._taskCount++;
        if (isCompleted) {
          node._completedCount++;
        }
      }
    });

    return { tree };
  }, [tasks, showCompleted]);

  // Calculate breadcrumbs based on viewPath
  const breadcrumbs = useMemo(() => {
    if (!viewPath) return [];
    const parts = viewPath.split('.');
    return parts.map((part, index) => ({
      name: part,
      path: parts.slice(0, index + 1).join('.')
    }));
  }, [viewPath]);

  // Get current level children based on viewPath
  const currentChildren = useMemo(() => {
    let currentLevel = tree;
    
    if (viewPath) {
      const parts = viewPath.split('.');
      for (const part of parts) {
        if (currentLevel[part]) {
          currentLevel = currentLevel[part]._children;
        } else {
          return [];
        }
      }
    }

    const siblings = Object.values(currentLevel);
    let allItems = [...siblings];

    // Recursively append children for the active path to support inline expansion
    if (currentProject && (viewPath === '' || currentProject.startsWith(viewPath + '.'))) {
      let relativePath = currentProject;
      if (viewPath) {
        relativePath = currentProject.slice(viewPath.length + 1);
      }
      
      const parts = relativePath.split('.');
      let walker = currentLevel;
      
      for (const part of parts) {
        if (walker[part]) {
          const node = walker[part];
          if (node._children) {
            const children = Object.values(node._children);
            allItems.push(...children);
          }
          walker = node._children;
        } else {
          break;
        }
      }
    }

    return allItems.sort((a: any, b: any) => a._fullPath.localeCompare(b._fullPath));
  }, [tree, viewPath, currentProject]);

  useEffect(() => {
    const checkOverflow = () => {
      if (containerRef.current) {
        const { scrollHeight } = containerRef.current;
        // Adjusted threshold for taller cards (approx 70-80px height)
        setShowExpandButton(scrollHeight > 90);
      }
    };

    checkOverflow();
    window.addEventListener('resize', checkOverflow);
    return () => window.removeEventListener('resize', checkOverflow);
  }, [currentChildren]);

  const handleDragStart = (e: React.DragEvent, value: string) => {
    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'project', value }));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleBreadcrumbClick = (path: string) => {
    setViewPath(path);
    onSelectProject(path);
  };

  const handleRootClick = () => {
    setViewPath('');
    onSelectProject('');
  };

  const handleDrillDown = (e: React.MouseEvent, path: string) => {
    e.stopPropagation();
    onSelectProject(path);
  };

  if (!currentProject && currentChildren.length === 0) {
    return null;
  }

  return (
    <div className="mb-6 flex flex-wrap items-start gap-4">
      {/* Breadcrumbs */}
      <div className="flex items-center flex-wrap gap-2 text-sm py-3">
        <button
          onClick={handleRootClick}
          className={clsx(
            "p-1.5 rounded-full border transition-all flex items-center justify-center",
            !viewPath
              ? "bg-accent text-inverted border-accent"
              : "bg-card text-secondary border-border hover:border-accent hover:text-primary"
          )}
          title="All Projects"
        >
          <Folder size={14} />
        </button>

        {breadcrumbs.map((crumb, index) => {
          const isSelected = crumb.path === currentProject;

          return (
            <React.Fragment key={crumb.path}>
              <ChevronRight size={14} className="text-border" />
              <button
                onClick={() => handleBreadcrumbClick(crumb.path)}
                className={clsx(
                  "px-3 py-1 text-sm rounded-full border transition-all",
                  isSelected
                    ? "bg-accent text-inverted border-accent shadow-[0_0_12px_var(--accent-primary)]"
                    : "bg-card text-secondary border-border hover:border-accent hover:text-primary"
                )}
              >
                {crumb.name}
              </button>
            </React.Fragment>
          );
        })}
      </div>

      {/* Sub-projects / Sibling projects */}
      {currentChildren.length > 0 && (
        <div className="flex items-start gap-2 pr-2 flex-1">
          <div
            ref={containerRef}
            className={clsx(
              "flex flex-wrap gap-2 flex-1 transition-all duration-200 ease-in-out pl-1",
              !isExpanded && "max-h-[84px] overflow-hidden"
            )}
          >
            {currentChildren.map((child: any) => {
              const hasChildren = Object.keys(child._children).length > 0;
              const percentage = child._taskCount > 0
                ? Math.round((child._completedCount / child._taskCount) * 100)
                : 0;
              const isSelected = child._fullPath === currentProject || (currentProject.startsWith(child._fullPath) && currentProject[child._fullPath.length] === '.');
              
              let progressColor = "bg-secondary";
              let textColor = "text-secondary";
              
              if (percentage === 100) {
                progressColor = "bg-green-500";
                textColor = "text-green-500";
              } else if (percentage >= 60) {
                progressColor = "bg-yellow-400";
                textColor = "text-yellow-400";
              } else if (percentage >= 30) {
                progressColor = "bg-orange-400";
                textColor = "text-orange-400";
              } else {
                progressColor = "bg-red-400";
                textColor = "text-red-400";
              }

              return (
                <button
                  key={child._fullPath}
                  onClick={() => {
                    if (currentProject === child._fullPath) {
                      const parts = child._fullPath.split('.');
                      parts.pop();
                      onSelectProject(parts.join('.'));
                    } else {
                      onSelectProject(child._fullPath);
                    }
                  }}
                  draggable
                  onDragStart={(e) => handleDragStart(e, child._fullPath)}
                  className={clsx(
                    "px-4 py-3 rounded-xl transition-all border shrink-0 flex items-center justify-between gap-6 min-w-[200px] group relative",
                    isSelected
                      ? "!bg-accent !text-inverted !border-accent shadow-sm"
                      : "bg-card border-border hover:bg-surface hover:border-accent/30 hover:shadow-sm"
                  )}
                >
                  <div className="flex flex-col items-start gap-0.5">
                    <div className="flex items-center gap-1.5">
                      <Folder size={14} className={clsx(
                        "transition-colors",
                        isSelected ? "!text-inverted" : "text-secondary/50 group-hover:text-accent"
                      )} />
                      <span className={clsx(
                        "text-sm font-medium transition-colors truncate max-w-[140px]",
                        isSelected ? "!text-inverted" : "text-primary group-hover:text-accent"
                      )} title={child._name}>
                        {child._name}
                      </span>
                    </div>
                    <div className={clsx(
                      "text-xs font-medium pl-5",
                      isSelected ? "!text-inverted/80" : "text-secondary/60"
                    )}>
                      {child._taskCount} task{child._taskCount !== 1 ? 's' : ''}
                    </div>
                  </div>

                  <div className="flex flex-col items-center gap-1.5">
                    <div className={clsx("text-xs font-bold tabular-nums", isSelected ? "!text-inverted" : textColor)}>
                      {percentage}%
                    </div>
                    <div className={clsx(
                      "w-16 h-1.5 rounded-full overflow-hidden",
                      isSelected ? "bg-inverted/20" : "bg-surface-hover"
                    )}>
                      <div
                        className={clsx("h-full rounded-full transition-all duration-500 ease-out", progressColor)}
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>

                  {hasChildren && (
                    <div
                      className={clsx(
                        "pl-2 cursor-pointer rounded-r-sm transition-colors",
                        isSelected ? "hover:bg-inverted/10" : "hover:bg-surface-hover"
                      )}
                      onClick={(e) => handleDrillDown(e, child._fullPath)}
                      title="View subprojects"
                    >
                      <ChevronRight size={16} className={clsx(
                        "transition-colors",
                        isSelected ? "text-inverted/60 group-hover:text-inverted" : "text-secondary/40 group-hover:text-accent"
                      )} />
                    </div>
                  )}
                </button>
              );
            })}
          </div>

          {showExpandButton && (
            <button
              onClick={() => setIsExpanded(!isExpanded)}
              className="mt-1.5 p-1 rounded hover:bg-surface text-secondary transition-colors shrink-0"
              title={isExpanded ? "Show less" : "Show more"}
            >
              {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
            </button>
          )}
        </div>
      )}
    </div>
  );
};