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
