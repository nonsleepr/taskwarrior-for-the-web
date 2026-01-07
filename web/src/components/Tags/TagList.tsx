import React, { useMemo, useState, useRef, useEffect } from 'react';
import { Task } from '../../types/task';
import clsx from 'clsx';
import { Tag, ChevronDown, ChevronUp } from 'lucide-react';

interface TagListProps {
  tasks: Task[];
  currentTag: string;
  onSelectTag: (tag: string) => void;
  showCompleted: boolean;
}

export const TagList: React.FC<TagListProps> = ({
  tasks,
  currentTag,
  onSelectTag,
  showCompleted
}) => {
  const [isExpanded, setIsExpanded] = useState(false);
  const [showExpandButton, setShowExpandButton] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const tags = useMemo(() => {
    const uniqueTags = new Set<string>();
    tasks.forEach(task => {
      const isCompleted = task.status === 'completed' || task.status === 'deleted';
      if (task.tags && Array.isArray(task.tags) && (showCompleted || !isCompleted)) {
        task.tags.forEach(tag => uniqueTags.add(tag));
      }
    });
    return Array.from(uniqueTags).sort();
  }, [tasks, showCompleted]);

  useEffect(() => {
    const checkOverflow = () => {
      if (containerRef.current) {
        const { scrollHeight } = containerRef.current;
        // If scrollHeight is significantly larger than clientHeight (allowing for some tolerance)
        // We check if it's larger than a single line height (approx 32-36px)
        setShowExpandButton(scrollHeight > 40);
      }
    };

    // Check initially and on window resize
    checkOverflow();
    window.addEventListener('resize', checkOverflow);
    return () => window.removeEventListener('resize', checkOverflow);
  }, [tags]);

  const handleDragStart = (e: React.DragEvent, tag: string) => {
    e.dataTransfer.setData('text/plain', JSON.stringify({ type: 'tag', value: tag }));
    e.dataTransfer.effectAllowed = 'copy';
  };

  const handleTagClick = (tag: string) => {
    if (currentTag === tag) {
      onSelectTag(''); // Remove filter
    } else {
      onSelectTag(tag);
    }
  };

  if (tags.length === 0) {
    return null;
  }

  return (
    <div className="flex items-start gap-2 mb-4 pr-2">
      <div className="flex items-center text-secondary mt-1.5 shrink-0">
        <Tag size={16} />
      </div>
      
      <div 
        ref={containerRef}
        className={clsx(
          "flex flex-wrap gap-2 flex-1 transition-all duration-200 ease-in-out",
          !isExpanded && "max-h-[34px] overflow-hidden"
        )}
      >
        {tags.map(tag => (
          <button
            key={tag}
            className={clsx(
              "px-3 py-1 text-sm rounded-full border transition-colors whitespace-nowrap shrink-0",
              currentTag === tag
                ? "bg-accent text-inverted border-accent"
                : "bg-card text-secondary border-border hover:border-accent hover:text-primary"
            )}
            draggable
            onDragStart={(e) => handleDragStart(e, tag)}
            onClick={() => handleTagClick(tag)}
          >
            {tag}
          </button>
        ))}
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
  );
};