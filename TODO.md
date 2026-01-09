# Taskwarrior for the Web - TODO

This document tracks planned improvements and features for the project.

## Refactoring & Tech Debt

- [x] **Unify Task Creation and Editing UI**
  - Convert QuickAddTask modal into a unified TaskModal component
  - Support both "create" and "edit" modes with same UI
  - Replace inline TaskDetailInline editing with modal-based editing
  - Click on task opens modal in edit mode
  - Keyboard shortcut `n` opens modal in create mode
  - Consolidate duplicate code (project picker, tags, priority, dates, recurrence)

- [x] **Remove unused components and dependencies**
  - Remove `ProjectPicker` component (`/web/src/components/ProjectPicker/`) - Sidebar handles project navigation
  - Remove `TagList` component (`/web/src/components/Tags/`) - Sidebar's tag cloud is used instead
  - Remove `cmdk` dependency and unused `command.tsx` component
  - Audit and remove any orphaned imports

- [x] **Split large components**
  - ~~`TaskDetailInline.tsx` (748 lines)~~ - Replaced by unified TaskModal
  - `SettingsModal.tsx` - Split into SettingsTab, TerminalTab, and DataTab components
  - `TaskModal.tsx` - Split into BasicFieldsSection, DatesSection, RecurrenceSection, DependenciesSection, and AnnotationsSection (1186 → 683 lines, 42% reduction)

- [x] **Add React error boundaries**
  - Wrap main components to prevent full app crashes
  - Add fallback UI for error states

## Features

### Quick Task Creation UI

- [x] **Add "New Task" button in header**
  - Position next to existing header controls
  - Opens inline form or modal for task creation

- [x] **Create QuickAddTask component**
  - Minimal form: description (required), project, tags, priority, due date
  - Support keyboard shortcut (`n` key) to open
  - Auto-focus description field
  - Submit on Enter, close on Escape

- [x] **Add `createTask()` method to TaskService**
  - Execute `task add` command with proper escaping
  - Return created task UUID for feedback

### Undo Support

- [x] **Add Undo button in header**
  - Position next to Sync button
  - Use `lucide-react` Undo2 icon
  - Always enabled (except when actively undoing)
  - Tooltip: "Undo Last Action" + "Ctrl+Z"

- [x] **Add `undo()` method to TaskService**
  - Execute `task undo rc.confirmation=off` command
  - Parse output to determine if undo was successful
  - Handle "No operations to undo" case with error detection
  - Improved pattern matching for success/failure cases

- [x] **Simplify undo availability logic**
  - Removed complex filesystem checks (TaskChampion SQLite backend makes checks unreliable)
  - Button always enabled - let Taskwarrior handle the error case gracefully
  - Error notification banner shows when undo fails
  - Matches CLI behavior

### Recurrence Editor

- [x] **Add recurrence fields to TaskDetailInline**
  - Dropdown for common patterns: daily, weekly, monthly, yearly
  - Custom input for complex recurrence (e.g., "every 2 weeks")
  - Display current recurrence value (read-only for existing recurring tasks)

- [x] **Add recurrence methods to TaskService**
  - `setRecurrence(uuid, recur)` - set recurrence pattern
  - Handle recurring task constraints (can't modify parent directly)

- [x] **Support recurrence in QuickAddTask**
  - Optional recurrence selector in new task form

### Dependency Editing

- [x] **Add `removeDependency()` method to TaskService**
  - Execute `task <uuid> modify depends:-<dep_uuid>`

- [x] **Add dependency UI to TaskDetailInline**
  - List current dependencies with remove (X) button
  - Add dependency picker (search/select existing tasks)
  - Show tasks that depend on this task (reverse dependencies)

- [x] **Visual dependency indicators in TaskList**
  - Icon or badge showing task has dependencies
  - Tooltip showing dependency count/details

### Config Syntax Highlighting

- [x] **Integrate syntax highlighting for .taskrc editor**
  - Evaluate options:
    - `react-simple-code-editor` + `prism-react-renderer` (lightweight)
    - `@monaco-editor/react` (full-featured, heavier)
    - `codemirror` (moderate weight, good features)
  - Implement INI/taskrc syntax highlighting rules
  - Maintain current save/reload functionality

- [x] **Add basic validation indicators**
  - Highlight invalid lines
  - Show line numbers
  - Basic autocomplete for common settings (optional)

## Code Review Improvements (2026-01-09)

### Critical Issues

- [x] **Fix missing type declarations for react-simple-code-editor**
  - Added custom TypeScript declarations in web/src/types/react-simple-code-editor.d.ts
  - Fixed compilation error in ConfigEditor.tsx

### Refactoring

- [x] **Centralize constants**
  - Created comprehensive constants file with TASK_STATUS, KEYBOARD_SHORTCUTS, KEYS, TIMING, UI_SIZES, FILTER_PREFIXES
  - Replaced magic strings and numbers throughout codebase
  - Added explanatory comments for all timing constants
  - Made codebase more maintainable and type-safe

- [x] **Unify error handling**
  - Created handleTaskError utility function in web/src/utils/errors.ts
  - Standardized ExitStatus error handling
  - Consistent error message display patterns
  - Added comprehensive error types and logging utilities

- [x] **Extract custom hooks for shared logic**
  - Create useTaskSorting hook (from TaskList.tsx)
  - Create useProjectTree hook (from Sidebar.tsx)
  - Create useTagCloud hook (from Sidebar.tsx)

- [ ] **Refactor TaskModal component**
  - Extract form state management to useTaskForm hook
  - Split into CreateTaskForm and EditTaskForm components
  - Reduce from 684 lines to smaller focused components

- [x] **Refactor TaskService date methods**
  - Create generic setDateField method
  - Remove duplicate code in setDueDate, setScheduledDate, setWaitDate, setUntilDate

### UI/UX Improvements

- [x] **Fix due date styling to use theme colors**
  - Replaced Tailwind color classes with CSS custom properties
  - Colors now adapt to Solarized theme properly
  - Used destructive, sol-orange, and accent colors

- [x] **Increase touch target sizes**
  - Increased X button sizes from 8px to 16px (UI_SIZES.MIN_TOUCH_TARGET)
  - Better mobile accessibility

- [ ] **Unify loading states**
  - Create consistent loading component
  - Add visual feedback for all async operations
  - Standardize skeleton loaders

- [x] **Add keyboard shortcut cheatsheet**
  - Create modal showing all shortcuts (triggered by '?' key)
  - Consistent modifier key usage
  - Better input field detection for shortcut blocking

- [ ] **Improve mobile responsiveness**
  - Consistent breakpoint usage across components
  - Fix tooltip truncation on mobile
  - Improve sidebar drag behavior on mobile

- [ ] **Improve error message display**
  - Unified error/notification system
  - Consistent auto-dismiss behavior
  - Better error message styling

- [x] **Add empty state guidance**
  - Provide actionable guidance in empty task list
  - Add "Create your first task" button
  - Improve onboarding experience

### Bug Fixes

- [ ] **Fix race condition in terminal init**
  - Improve script loading state detection in App.tsx
  - Ensure WASM is ready before checkLoaded() runs

- [ ] **Fix dependency state mutation risk**
  - Ensure task objects are replaced, not mutated
  - Review useMemo dependencies in TaskModal.tsx

- [ ] **Improve file system sync error recovery**
  - Add error recovery for failed sync operations
  - Prevent data loss on browser crash

- [ ] **Fix memory leak in event listeners**
  - Review TaskDashboard event listener dependencies
  - Prevent stale closures

### Code Quality

- [ ] **Reduce TypeScript any usage**
  - Create proper type definitions
  - Remove unnecessary @ts-ignore comments
  - Add explanatory comments for necessary type overrides

- [ ] **Add named constants for magic numbers**
  - Document timeout durations (10ms, 3000ms)
  - Add explanatory comments

- [ ] **Standardize import organization**
  - Follow import order guide consistently
  - Fix mixed imports in TaskList.tsx and other files

### Enhancements

- [ ] **Add task templates**
  - Common task patterns users can reuse

- [ ] **Add bulk operations**
  - Multi-select for batch actions

- [ ] **Add undo history visualization**
  - Show what can be undone (not just "no operations")

- [ ] **Add task statistics dashboard**
  - Completion rates, overdue tasks widget

- [ ] **Implement J/K keyboard navigation**
  - Vim-style task list navigation

- [ ] **Add export/import progress indicators**
  - Progress bars for large datasets

- [ ] **Add search syntax help**
  - Tooltip showing Taskwarrior filter syntax

- [ ] **Add auto-save for config editor**
  - Prevent losing changes

- [ ] **Add task preview on hover**
  - Show full task details without opening modal

- [ ] **Add recurrence visualization**
  - Show recurring task chain/timeline

## Testing

- [ ] **Set up unit testing framework**
  - Add Vitest (Vite-native testing)
  - Configure with React Testing Library

- [ ] **Add component tests**
  - TaskList rendering
  - TaskDetailInline interactions
  - SearchBar tokenization
  - Priority picker

- [ ] **Add service layer tests**
  - Mock WASM module for testing
  - Test command generation
  - Test error handling

- [ ] **Add E2E test setup**
  - Playwright or Cypress configuration
  - Basic smoke tests for critical paths

## Future Considerations (Lower Priority)

- [ ] Calendar/timeline view for tasks
- [ ] Statistics and productivity charts
- [ ] Theme customization beyond Solarized
- [ ] Taskwarrior context support
- [ ] Bulk operations (multi-select)
- [ ] Keyboard shortcut customization

## Performance & Debugging

- [ ] **Investigate memory leaks**
  - Profile browser memory usage over time
  - Check for WASM memory accumulation
  - Investigate xterm.js terminal memory usage
  - Look for React component cleanup issues (useEffect cleanup)
  - Consider adding memory profiling tools/instrumentation

## Known Implementation Details

- **SettingsModal rendering strategy**: The modal component is always rendered in the DOM but positioned off-screen (`top: -9999px, left: -9999px`) when closed. This prevents the terminal PTY from being destroyed and recreated on every open/close, which would break WASM interop. The modal is only moved on-screen when `isOpen === true`. Accessibility snapshot tools may show the off-screen modal content, but it's not visible to users.
