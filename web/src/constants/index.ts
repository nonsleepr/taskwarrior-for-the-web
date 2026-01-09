/**
 * Application-wide constants
 */

// Terminal/Shell
export const SHELL_PROMPT = '\x1b[32m$\x1b[0m ';
export const SHELL_PROMPT_CRLF = '\r\n\x1b[32m$\x1b[0m ';

// File paths
export const TASKRC_PATH = '/home/web_user/.taskrc';
export const HOME_PATH = '/home/web_user';
export const TASK_DATA_DIR = '/home/web_user/.task';

// Exit codes
export const SIGINT_EXIT_CODE = 130;

// Date formats
export const TASKWARRIOR_DATE_REGEX = /^\d{8}T\d{6}Z$/;
export const TASKWARRIOR_DATE_FORMAT_REGEX = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/;

/**
 * Task status values
 */
export const TASK_STATUS = {
  PENDING: 'pending',
  COMPLETED: 'completed',
  DELETED: 'deleted',
  WAITING: 'waiting',
  RECURRING: 'recurring',
} as const;

export type TaskStatus = typeof TASK_STATUS[keyof typeof TASK_STATUS];

/**
 * Task priority values
 */
export const TASK_PRIORITY = {
  HIGH: 'H',
  MEDIUM: 'M',
  LOW: 'L',
} as const;

export type TaskPriority = typeof TASK_PRIORITY[keyof typeof TASK_PRIORITY];

/**
 * Keyboard shortcuts used throughout the application
 */
export const KEYBOARD_SHORTCUTS = {
  // Modal/View shortcuts (with modifiers)
  OPEN_SETTINGS: 'Ctrl+,',
  OPEN_TERMINAL: 'Ctrl+K',
  REFRESH_TASKS: 'Ctrl+R',
  UNDO: 'Ctrl+Z',
  
  // Action shortcuts (single keys)
  NEW_TASK: 'n',
  TOGGLE_COMPLETED: 'c',
  FOCUS_SEARCH: '/',
  CLOSE_MODAL: 'Escape',
  HELP_CHEATSHEET: '?',
  
  // Navigation shortcuts (Vim-style)
  NEXT_TASK: 'j',
  PREV_TASK: 'k',
} as const;

/**
 * Keyboard shortcut keys (for detecting key press events)
 */
export const KEYS = {
  ESCAPE: 'Escape',
  ENTER: 'Enter',
  COMMA: ',',
  K_LOWER: 'k',
  K_UPPER: 'K',
  R_LOWER: 'r',
  R_UPPER: 'R',
  Z_LOWER: 'z',
  Z_UPPER: 'Z',
  N_LOWER: 'n',
  N_UPPER: 'N',
  C_LOWER: 'c',
  C_UPPER: 'C',
  SLASH: '/',
  QUESTION: '?',
  J_LOWER: 'j',
  J_UPPER: 'J',
} as const;

/**
 * Timing constants (in milliseconds)
 */
export const TIMING = {
  // PTY processing delay - allows PTY to process CR and flush to slave
  PTY_PROCESSING_DELAY: 10,
  
  // WASM initialization check interval
  WASM_CHECK_INTERVAL: 50,
  
  // Script loading check interval
  SCRIPT_CHECK_INTERVAL: 100,
  
  // Error message auto-dismiss timeout
  ERROR_DISMISS_TIMEOUT: 3000,
  
  // Component focus delay - allows DOM to update before focusing
  FOCUS_DELAY: 50,
  
  // Drag start delay on mobile - allows drag image to be generated
  MOBILE_DRAG_DELAY: 10,
} as const;

/**
 * UI element size constraints (in pixels)
 */
export const UI_SIZES = {
  // Minimum touch target size for mobile accessibility
  MIN_TOUCH_TARGET: 16,
  
  // Icon sizes
  ICON_SMALL: 8,
  ICON_MEDIUM: 16,
  ICON_LARGE: 20,
} as const;

/**
 * Filter token prefixes used in search
 */
export const FILTER_PREFIXES = {
  PROJECT: 'project:',
  TAG: '+',
  NEGATIVE_TAG: '-',
  STATUS: 'status:',
} as const;

/**
 * Modal/Settings tab identifiers
 */
export const SETTINGS_TABS = {
  SETTINGS: 'settings',
  TERMINAL: 'terminal',
  DATA: 'data',
} as const;

export type SettingsTab = typeof SETTINGS_TABS[keyof typeof SETTINGS_TABS];

/**
 * Recurrence pattern presets
 */
export const RECURRENCE_PRESETS = {
  DAILY: 'daily',
  WEEKLY: 'weekly',
  BIWEEKLY: '2weeks',
  MONTHLY: 'monthly',
  QUARTERLY: '3months',
  YEARLY: 'yearly',
} as const;
