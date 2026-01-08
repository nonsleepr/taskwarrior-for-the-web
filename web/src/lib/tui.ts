/**
 * TUI (Terminal User Interface) styling utilities
 * 
 * Provides utility functions to apply consistent TUI styling to ShadCN components.
 * The TUI aesthetic features:
 * - Zero border radius (enforced globally)
 * - Monospace fonts (Courier New)
 * - 2px borders for major containers, 1px for nested elements
 * - Uppercase text for buttons/headers
 * - Solarized color scheme
 * - No shadows or blur effects
 */

import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/**
 * Merge class names with tailwind-merge to handle conflicts
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Base TUI styles for all components
 */
export const tuiBase = cn(
  'font-mono',
  'tracking-wide',
  '[&>*]:rounded-none',
  'rounded-none'
);

/**
 * TUI styles for major containers (2px border)
 */
export const tuiContainer = cn(
  tuiBase,
  'border-2',
  'border-border',
  'shadow-none'
);

/**
 * TUI styles for nested elements (1px border)
 */
export const tuiNested = cn(
  tuiBase,
  'border',
  'border-border',
  'shadow-none'
);

/**
 * TUI styles for buttons
 */
export const tuiButton = cn(
  tuiBase,
  'font-bold',
  'uppercase',
  'tracking-wider',
  'border',
  'border-border',
  'shadow-none',
  'hover:shadow-none'
);

/**
 * TUI styles for inputs
 */
export const tuiInput = cn(
  tuiBase,
  'border',
  'border-border',
  'bg-input',
  'shadow-none',
  'focus:shadow-none',
  'focus-visible:shadow-none'
);

/**
 * TUI styles for dialogs/modals
 */
export const tuiDialog = cn(
  tuiContainer,
  'backdrop-blur-none'
);

/**
 * TUI styles for popovers
 */
export const tuiPopover = cn(
  tuiNested,
  'bg-popover',
  'text-popover-foreground'
);

/**
 * TUI styles for tabs
 */
export const tuiTabs = cn(
  tuiBase
);

export const tuiTabsList = cn(
  tuiNested,
  'bg-muted'
);

export const tuiTabsTrigger = cn(
  tuiBase,
  'font-bold',
  'uppercase',
  'tracking-wider',
  'data-[state=active]:bg-background',
  'data-[state=active]:border-b-2',
  'data-[state=active]:border-accent'
);

/**
 * TUI styles for cards
 */
export const tuiCard = cn(
  tuiContainer,
  'bg-card',
  'text-card-foreground'
);

/**
 * TUI styles for tooltips
 */
export const tuiTooltip = cn(
  tuiNested,
  'bg-popover',
  'text-popover-foreground',
  'text-xs'
);

/**
 * TUI styles for skeleton loading states
 */
export const tuiSkeleton = cn(
  tuiBase,
  'bg-muted',
  'animate-pulse'
);

/**
 * TUI styles for command palette
 */
export const tuiCommand = cn(
  tuiDialog,
  'overflow-hidden'
);

export const tuiCommandInput = cn(
  tuiInput,
  'border-0',
  'border-b',
  'focus:ring-0'
);

/**
 * TUI styles for sheets (mobile sidebars)
 */
export const tuiSheet = cn(
  tuiContainer,
  'bg-background'
);

/**
 * TUI styles for breadcrumbs
 */
export const tuiBreadcrumb = cn(
  tuiBase,
  'text-sm'
);

/**
 * TUI styles for toggle groups
 */
export const tuiToggleGroup = cn(
  tuiNested,
  'bg-muted'
);

export const tuiToggle = cn(
  tuiButton,
  'data-[state=on]:bg-accent',
  'data-[state=on]:text-accent-foreground'
);

/**
 * TUI styles for calendar
 */
export const tuiCalendar = cn(
  tuiNested,
  'bg-popover',
  'text-popover-foreground'
);

/**
 * TUI styles for progress bars
 */
export const tuiProgress = cn(
  tuiNested,
  'bg-muted',
  'h-2'
);

/**
 * TUI styles for scroll areas
 */
export const tuiScrollArea = cn(
  tuiBase,
  'overflow-auto'
);

/**
 * TUI styles for collapsible sections
 */
export const tuiCollapsible = cn(
  tuiBase
);

/**
 * TUI styles for kbd (keyboard shortcuts)
 */
export const tuiKbd = cn(
  tuiNested,
  'bg-muted',
  'text-muted-foreground',
  'text-xs',
  'px-1.5',
  'py-0.5',
  'font-bold'
);

/**
 * TUI styles for alert dialogs
 */
export const tuiAlertDialog = cn(
  tuiDialog
);

export const tuiAlertDialogTitle = cn(
  tuiBase,
  'font-bold',
  'uppercase',
  'tracking-wider'
);

export const tuiAlertDialogDescription = cn(
  tuiBase,
  'text-sm'
);
