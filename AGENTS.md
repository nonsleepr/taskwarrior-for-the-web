# Agent Guidelines for Taskwarrior Web

This document provides coding guidelines for AI agents working on this codebase.

## Project Overview

Taskwarrior for the Web is a React + TypeScript application that runs Taskwarrior (compiled to WebAssembly) entirely in the browser. The UI follows a terminal/TUI aesthetic using Solarized color scheme.

**Tech Stack:**
- React 18 + TypeScript
- Vite (build tool)
- Tailwind CSS + shadcn/ui components
- xterm.js for terminal emulation
- Taskwarrior WASM binary
- WASM-PTY for pseudo-terminal

## Build, Lint, and Test Commands

### Development
```bash
cd web
npm install                    # Install dependencies
npm run dev                    # Start dev server (binds to 0.0.0.0:5173)
```

### Production Build
```bash
cd web
npm run build                  # TypeScript check + Vite build
npm run preview                # Preview production build
```

### Type Checking
```bash
cd web
npx tsc --noEmit              # Check TypeScript errors (no test runner available)
```

**Note:** This project does not currently have unit tests. Type checking via `tsc` is the primary validation method.

## Code Style Guidelines

### Import Organization

Follow this import order (separated by blank lines):

1. React imports
2. Third-party library imports (alphabetical)
3. UI component imports from `@/components/ui`
4. Local component imports (relative paths)
5. Type imports
6. Service/utility imports
7. CSS imports

**Example:**
```typescript
import React, { useState, useEffect, useRef } from 'react';
import { Terminal as XTerm } from 'xterm';
import { FitAddon } from 'xterm-addon-fit';

import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';

import { TaskList } from '../TaskList/TaskList';
import { SettingsModal } from '../Modals/SettingsModal';

import { Task } from '../../types/task';
import { taskService } from '../../services/taskwarrior';

import 'xterm/css/xterm.css';
```

### TypeScript & Types

- **Strict mode enabled**: Use proper types, avoid `any` when possible
- Use `@ts-ignore` sparingly and only for WASM/external library interop
- Define interfaces for all data structures
- Use type aliases for union types: `type TaskStatus = 'pending' | 'completed' | 'deleted'`
- Path alias `@/*` maps to `./src/*` for imports

**Type Definition Example:**
```typescript
export interface Task {
  id: number;
  uuid: string;
  description: string;
  status: TaskStatus;
  // ... other fields
}
```

### Naming Conventions

- **Components**: PascalCase (`TaskList`, `SettingsModal`)
- **Files**: Match component name (`TaskList.tsx`, `SettingsModal.tsx`)
- **Functions/Variables**: camelCase (`handleClick`, `isLoading`)
- **Constants**: UPPER_SNAKE_CASE or camelCase for objects
- **Interfaces**: PascalCase, no `I` prefix (`Task`, not `ITask`)
- **Types**: PascalCase (`TaskStatus`, `TaskFilter`)

### Component Structure

```typescript
import statements...

interface ComponentNameProps {
  prop1: type;
  prop2?: type; // optional props with ?
}

export const ComponentName: React.FC<ComponentNameProps> = ({ 
  prop1, 
  prop2 
}) => {
  // 1. State declarations
  const [state, setState] = useState<Type>(initialValue);
  
  // 2. Refs
  const ref = useRef<Type>(null);
  
  // 3. Callbacks and handlers
  const handleAction = useCallback(() => {
    // implementation
  }, [dependencies]);
  
  // 4. Effects
  useEffect(() => {
    // effect logic
    return () => {
      // cleanup
    };
  }, [dependencies]);
  
  // 5. Render helpers (if needed)
  const renderSection = () => { ... };
  
  // 6. JSX return
  return (
    <div>
      {/* content */}
    </div>
  );
};
```

### Styling & UI

- **Tailwind CSS**: Use utility classes, avoid inline styles except for dynamic positioning
- **Solarized theme**: Use CSS custom properties (`hsl(var(--background))`) or Tailwind theme colors
- **No border radius**: Design is intentionally sharp/terminal-like (`borderRadius: 0` in config)
- **Monospace fonts**: Entire app uses Courier/monospace for TUI aesthetic
- **shadcn/ui components**: Import from `@/components/ui/*`, styled with Tailwind
- Use `clsx` or `cn` utility for conditional classes

**Example:**
```tsx
<div className={`flex-1 p-4 ${isActive ? 'bg-accent text-accent-foreground' : 'bg-muted'}`}>
  <Button variant="outline" disabled={isLoading}>
    Save
  </Button>
</div>
```

### Working with shadcn/ui Components

This project uses shadcn/ui components extensively. shadcn/ui is particularly well-suited for AI coding agents because components live directly in the codebase, making them transparent and easy to understand, modify, and generate.

**Best Practices:**

1. **Use the ShadCN MCP Server**: This project has the ShadCN MCP server configured in `opencode.json`, giving AI agents live access to current component definitions, props, and usage patterns from registries.

2. **Prioritize blocks over individual components**: When building new features, prefer using pre-built shadcn/ui blocks first. Blocks are larger composition patterns (like login forms, dashboards, calendars) that provide more complete functionality than individual components.

3. **Query before implementing**: Before creating UI components, use the ShadCN MCP tools to:
   - Search for existing blocks that match your needs
   - Check component APIs and props
   - Review demo code for proper usage patterns

4. **Leverage component transparency**: Since shadcn components live in `src/components/ui/`, you can:
   - Read and understand component source directly
   - Modify components to fit project needs
   - Extend components while maintaining consistency

5. **Use natural language for component discovery**: You can query the MCP server with prompts like:
   - "Show me available dashboard blocks"
   - "Find components for form inputs"
   - "Get demo code for the dialog component"

6. **Maintain design consistency**: All shadcn components in this project should:
   - Use the Solarized color scheme
   - Have zero border radius (terminal aesthetic)
   - Use monospace fonts where appropriate
   - Follow Tailwind utility-first styling

**Example workflow:**
```typescript
// 1. Query MCP for available blocks
// "Search for login form blocks"

// 2. Install if needed via MCP or manually
// Components go in src/components/ui/

// 3. Import and use with project styling
import { LoginForm } from '@/components/ui/login-form';

// 4. Customize with Tailwind classes for Solarized theme
<LoginForm className="bg-background text-foreground" />
```

### Error Handling

- Use try-catch blocks for async operations
- Log errors to console with descriptive prefixes: `console.error('[ComponentName]', error)`
- Display user-facing errors in UI with destructive styling
- WASM operations should catch `ExitStatus` errors specially

**Example:**
```typescript
try {
  await taskService.executeCommand(cmd);
  window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
} catch (e: any) {
  console.error('[TaskDashboard] Command failed:', e);
  if (e.name !== 'ExitStatus') {
    setError(`Failed: ${e.message}`);
  }
}
```

### State Management

- Use React hooks (`useState`, `useCallback`, `useRef`, `useEffect`)
- No external state management library (no Redux/Zustand)
- Use refs for non-render values (e.g., `isInitializedRef` to prevent double initialization)
- Event-driven updates via `CustomEvent` for WASM→React communication

### WASM Integration

- **Module interface**: Defined in `services/taskwarrior.ts`
- **PTY timing critical**: PTY must be initialized BEFORE WASM loads
- **Singleton pattern**: `taskService` uses singleton via `getInstance()`
- **Operation queue**: WASM calls are serialized to prevent concurrent access
- **File system**: Uses Emscripten's IDBFS for persistent storage

## Critical Implementation Details

### Terminal/PTY Initialization

The terminal MUST be initialized before WASM loads. Current implementation:

1. SettingsModal renders terminal div off-screen when closed
2. Terminal initializes on component mount (even when modal closed)
3. PTY is set up and assigned to `window.Module.pty`
4. `isPtyReady` state triggers WASM loading
5. WASM expects `Module.pty` to exist during initialization

**Never** create multiple terminal divs with the same ref. Keep one div and show/hide with CSS.

### Keyboard Shortcuts

Implemented in TaskDashboard:
- `Ctrl/Cmd + ,`: Open Settings tab
- `Ctrl/Cmd + K`: Open Terminal tab  
- `Ctrl/Cmd + R`: Refresh tasks
- `C`: Toggle show completed
- `/`: Focus search
- `Escape`: Clear selection
- `J/K`: Navigate tasks (vim-style)

### Component Communication

- `window.dispatchEvent(new CustomEvent('taskwarrior-refresh'))`: Trigger task list refresh
- Parent→child via props
- No prop drilling beyond 2 levels (use context if needed)

## File Structure

```
web/src/
├── components/        # React components
│   ├── ui/           # shadcn/ui base components
│   ├── TaskDashboard/ # Main app container
│   ├── TaskList/     # Task display
│   ├── Modals/       # Settings modal with terminal
│   └── ...
├── services/         # WASM service layer
├── types/            # TypeScript interfaces
├── utils/            # Helper functions
├── App.tsx           # Root component (WASM init)
└── index.css         # Solarized theme variables
```

## Common Patterns

### Async Operations with Task Service

```typescript
const handleAction = async () => {
  setIsLoading(true);
  setError(null);
  try {
    await taskService.executeCommand('task add New task');
    window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
  } catch (err) {
    console.error('[Component]', err);
    setError('Operation failed');
  } finally {
    setIsLoading(false);
  }
};
```

### Conditional Rendering

```tsx
{isLoading && <LoadingSpinner />}
{error && <ErrorMessage message={error} />}
{data && <DataDisplay data={data} />}
```

## Best Practices

1. **Always read files before editing** - Use Read tool before Write/Edit
2. **Preserve exact indentation** - Critical for Edit tool success
3. **Type everything** - Even if verbose, explicit types prevent bugs
4. **Console logging** - Use descriptive prefixes for debugging WASM interactions
5. **Testing changes** - Run `npx tsc --noEmit` after changes
6. **ALWAYS check browser console for errors** - After making changes, ALWAYS test in Chrome and check console for runtime errors, warnings, and exceptions. TypeScript compilation passing does NOT guarantee runtime correctness.
7. **WASM timing** - Be extremely careful with initialization order
8. **Performance** - Use `useCallback` for event handlers, `useMemo` for expensive computations
9. **Accessibility** - Include keyboard shortcuts and focus management

## Debugging

- Dev server runs on `http://localhost:5173` (or `http://0.0.0.0:5173`)
- Check browser console for WASM errors (look for `[App]`, `[handleTerminalInit]` logs)
- TypeScript errors: Run `npx tsc --noEmit` in `web/` directory
- Hot reload: Vite HMR should work automatically

## Resources

- Taskwarrior docs: https://taskwarrior.org/docs/
- xterm.js docs: https://xtermjs.org/
- shadcn/ui: https://ui.shadcn.com/
- Tailwind CSS: https://tailwindcss.com/docs
