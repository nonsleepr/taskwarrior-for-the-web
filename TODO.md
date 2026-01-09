# Taskwarrior for the Web - Roadmap

This document tracks planned improvements and features for the project.

## Refactoring & Tech Debt

- [ ] **Refactor TaskModal component**
  - Extract form state management to useTaskForm hook
  - Split into CreateTaskForm and EditTaskForm components
  - Reduce from 684 lines to smaller focused components

## UI/UX Improvements

- [ ] **Unify loading states**
  - Create consistent loading component
  - Add visual feedback for all async operations
  - Standardize skeleton loaders

- [ ] **Improve mobile responsiveness**
  - Consistent breakpoint usage across components
  - Fix tooltip truncation on mobile
  - Improve sidebar drag behavior on mobile

- [ ] **Improve error message display**
  - Unified error/notification system
  - Consistent auto-dismiss behavior
  - Better error message styling

## Bug Fixes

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

## Code Quality

- [ ] **Reduce TypeScript any usage**
  - Create proper type definitions
  - Remove unnecessary @ts-ignore comments
  - Add explanatory comments for necessary type overrides

- [ ] **Standardize import organization**
  - Follow import order guide consistently
  - Fix mixed imports in TaskList.tsx and other files

## Enhancements

- [ ] **Add task templates**
  - Common task patterns users can reuse

- [ ] **Add bulk operations**
  - Multi-select for batch actions

- [ ] **Add undo history visualization**
  - Show what can be undone (not just "no operations")

- [ ] **Add task statistics dashboard**
  - Completion rates, overdue tasks widget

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
  - TaskModal interactions
  - SearchBar tokenization
  - Priority picker

- [ ] **Add service layer tests**
  - Mock WASM module for testing
  - Test command generation
  - Test error handling

- [ ] **Add E2E test setup**
  - Playwright or Cypress configuration
  - Basic smoke tests for critical paths

## Future Considerations

- [ ] Calendar/timeline view for tasks
- [ ] Statistics and productivity charts
- [ ] Theme customization beyond Solarized
- [ ] Taskwarrior context support
- [ ] Keyboard shortcut customization

## Performance

- [ ] **Investigate memory leaks**
  - Profile browser memory usage over time
  - Check for WASM memory accumulation
  - Investigate xterm.js terminal memory usage
  - Look for React component cleanup issues
