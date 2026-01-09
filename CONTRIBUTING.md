# Contributing to Taskwarrior for the Web

Thank you for your interest in contributing! This document provides guidelines and information for contributors.

## Architecture Overview

This project runs **the actual Taskwarrior CLI** in the browser via WebAssembly. The React UI is built around this terminal:

- **Core**: Taskwarrior C++ codebase + TaskChampion Rust library compiled to WASM
- **Terminal**: xterm.js running an interactive shell (`shell_wrapper.cpp`)
- **PTY Bridge**: Custom PTY emulation (`emscripten-pty.js`) connecting terminal to WASM
- **UI Layer**: React components that execute Taskwarrior commands via the service layer
- **Storage**: Emscripten's IDBFS syncing WASM filesystem to IndexedDB

When you click "Complete Task" in the UI, it runs `task <uuid> done` in the WASM terminal. This ensures perfect compatibility with Taskwarrior's behavior.

## Development Setup

### Prerequisites

- **Nix with flakes enabled** - For building the WASM binary
- **Node.js 18+** - For the web application
- **Git** - For version control

### Initial Setup

```bash
# Clone the repository
git clone https://github.com/nonsleepr/taskwarrior-for-the-web.git
cd taskwarrior-for-the-web

# Build WASM binary (takes 10-15 minutes on first build)
nix build .#wasm-binary

# Copy WASM artifacts to web dev environment
cp result/task.js result/task.wasm web/public/

# Install web dependencies
cd web
npm install

# Start development server
npm run dev
```

The application will be available at `http://localhost:5173`.

## Project Structure

```
taskwarrior-for-the-web/
├── patches/              # WASM compatibility patches for Taskwarrior
├── shell_wrapper.cpp     # C++ shell that runs Taskwarrior commands in a loop
├── web/                  # React web application
│   ├── src/
│   │   ├── components/  # React UI components
│   │   ├── services/    # taskwarrior.ts - Service layer wrapping WASM calls
│   │   ├── types/       # TypeScript definitions
│   │   └── utils/       # Helper functions
│   └── public/
│       ├── emscripten-pty.js  # PTY bridge between xterm.js and WASM
│       ├── task.js            # Emscripten-generated WASM glue code
│       └── task.wasm          # Compiled Taskwarrior + TaskChampion binary
├── flake.nix            # Nix build configuration (layered derivations)
└── taskchampion-cpp-cmakelists.txt  # CMake config for TaskChampion C++ bindings
```

### Key Files to Understand

**`shell_wrapper.cpp`** - Entry point for WASM. Provides an interactive shell loop that:
- Reads commands from PTY stdin
- Executes Taskwarrior via `Context::getInstance().initialize()` and `run()`
- Writes output to PTY stdout/stderr
- Syncs filesystem to IndexedDB after each command

**`web/src/services/taskwarrior.ts`** - Service layer that:
- Initializes WASM module and PTY
- Queues and executes Taskwarrior commands
- Parses JSON output from `task export`
- Wraps commands like `add`, `done`, `modify` for the UI

**`web/public/emscripten-pty.js`** - PTY emulation:
- Captures xterm.js terminal I/O
- Routes to WASM stdin/stdout via Emscripten's TTY system
- Handles terminal resize, signals (Ctrl+C), and file descriptors

## Project Structure

## Development Workflow

### Working on the Web UI

The web UI uses Vite for hot module reloading. Changes to React components will auto-reload instantly:

```bash
cd web
npm run dev
# Edit files in web/src/ - changes reload automatically
```

### Working on WASM/C++ Code

When modifying the Taskwarrior WASM binary or patches:

```bash
# 1. Make changes to patches/ or shell_wrapper.cpp

# 2. Rebuild WASM layer (10-15 minutes)
nix build .#wasm-binary

# 3. Copy to dev environment
cp result/task.js result/task.wasm web/public/

# 4. Browser will auto-reload with new WASM
```

### Type Checking

We use TypeScript in strict mode. Always run type checking before submitting:

```bash
cd web
npx tsc --noEmit
```

**Note**: This project does not currently have unit tests. Type checking is the primary validation method.

## Code Style Guidelines

Please follow the coding guidelines documented in [AGENTS.md](AGENTS.md). Key points:

### Import Order

1. React imports
2. Third-party library imports (alphabetical)
3. UI component imports from `@/components/ui`
4. Local component imports (relative paths)
5. Type imports
6. Service/utility imports
7. CSS imports

### Naming Conventions

- **Components**: PascalCase (`TaskList`, `SettingsModal`)
- **Files**: Match component name (`TaskList.tsx`)
- **Functions/Variables**: camelCase (`handleClick`, `isLoading`)
- **Constants**: UPPER_SNAKE_CASE or camelCase for objects
- **Types/Interfaces**: PascalCase, no `I` prefix

### Styling

- Use Tailwind CSS utility classes
- Use CSS custom properties for Solarized theme colors
- No border radius (sharp/terminal aesthetic)
- Monospace fonts throughout

## Testing

Before submitting a pull request:

1. **Run type checking**: `cd web && npx tsc --noEmit`
2. **Test in browser**: Start dev server and verify functionality
3. **Check console**: Ensure no errors or warnings in browser console
4. **Test WASM operations**: Verify task commands work correctly

### Testing Checklist

- [ ] Application loads without errors
- [ ] WASM module initializes (check console logs: `[App]`, `[handleTerminalInit]`)
- [ ] **Terminal accepts input** (Ctrl/Cmd+K to open, type commands)
- [ ] **CLI commands work**: `task add test`, `task list`, `task 1 done`
- [ ] **UI operations work**: Click task, edit fields, save changes
- [ ] **Data persists**: Refresh page, tasks still visible
- [ ] **Config editor works**: Settings → Config, edit `.taskrc`, save
- [ ] No console errors during normal operation
- [ ] Terminal output shows all command results correctly

### Critical Testing: Terminal/WASM Integration

The terminal MUST be initialized **before** WASM loads. Test the initialization sequence:

1. Open DevTools Console
2. Refresh the page
3. Look for this log sequence:
   ```
   [App] Starting application initialization
   [handleTerminalInit] Terminal initialized, PTY ready
   [App] Loading WASM module...
   [App] WASM module loaded successfully
   [App] Taskwarrior service initialized
   ```
4. Any errors about "Module.pty is undefined" means PTY init failed
5. Test terminal: Type `task list` and press Enter - should see output

## Submitting Changes

### Pull Request Process

1. **Fork the repository** and create a new branch:
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Make your changes** following the code style guidelines

3. **Test thoroughly** using the checklist above

4. **Commit with clear messages**:
   ```bash
   git commit -m "feat: add task template feature"
   git commit -m "fix: resolve memory leak in terminal"
   git commit -m "docs: update installation instructions"
   ```

   Use conventional commit prefixes:
   - `feat:` - New feature
   - `fix:` - Bug fix
   - `docs:` - Documentation changes
   - `refactor:` - Code refactoring
   - `style:` - Code style changes (formatting)
   - `test:` - Adding or updating tests
   - `chore:` - Maintenance tasks

5. **Push to your fork**:
   ```bash
   git push origin feature/your-feature-name
   ```

6. **Open a Pull Request** on GitHub with:
   - Clear description of changes
   - Motivation for the change
   - Screenshots/GIFs for UI changes
   - Reference to related issues

### PR Review Process

- Maintainers will review your PR and may request changes
- Address feedback and push updates to your branch
- Once approved, your PR will be merged

## Areas for Contribution

See [TODO.md](TODO.md) for planned features and improvements. Good first contributions:

- **UI/UX improvements** - Enhance mobile responsiveness, add loading states
- **Bug fixes** - Check GitHub issues for open bugs
- **Documentation** - Improve README, add examples, create tutorials
- **Testing** - Help set up test infrastructure (Vitest, Playwright)
- **Performance** - Profile and optimize memory usage
- **Accessibility** - Improve keyboard navigation, ARIA labels

## Getting Help

- **Documentation**: Start with [README.md](README.md) and [AGENTS.md](AGENTS.md)
- **Issues**: Check [GitHub Issues](https://github.com/nonsleepr/taskwarrior-for-the-web/issues)
- **Discussions**: Open a discussion for questions or ideas

## Code of Conduct

- Be respectful and constructive
- Focus on the code, not the person
- Welcome newcomers and help them learn
- Keep discussions on-topic

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
