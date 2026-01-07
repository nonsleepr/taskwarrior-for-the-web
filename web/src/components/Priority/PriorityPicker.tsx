import React from 'react';
import clsx from 'clsx';

interface PriorityPickerProps {
  priority?: string;
  onChange: (priority: string | undefined) => void;
  className?: string;
}

export const PriorityPicker: React.FC<PriorityPickerProps> = ({ priority, onChange, className }) => {
  const priorities = [
    { value: 'H', label: 'H', activeColor: 'bg-red-500', inactiveColor: 'bg-red-500/20' },
    { value: 'M', label: 'M', activeColor: 'bg-yellow-500', inactiveColor: 'bg-yellow-500/20' },
    { value: 'L', label: 'L', activeColor: 'bg-green-500', inactiveColor: 'bg-green-500/20' },
  ];

  return (
    <div
      className={clsx("flex flex-col mr-3 select-none w-3 rounded-sm overflow-hidden", className)}
      title={`Current Priority: ${priority || 'None'}`}
    >
      {priorities.map((p) => (
        <div
          key={p.value}
          className={clsx(
            "flex-1 cursor-pointer transition-all duration-200 w-full",
            priority === p.value ? p.activeColor : p.inactiveColor
          )}
          onClick={(e) => {
            e.stopPropagation();
            onChange(priority === p.value ? undefined : p.value);
          }}
        />
      ))}
    </div>
  );
};