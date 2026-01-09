# Contributing to Taskwarrior for the Web

Thank you for your interest in contributing! This document provides guidelines and information for contributors.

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
├── web/                  # React web application
│   ├── src/
│   │   ├── components/  # React components
│   │   ├── services/    # WASM service layer
│   │   ├── types/       # TypeScript definitions
│   │   └── utils/       # Helper functions
│   └── public/          # Static assets (including WASM binaries)
├── flake.nix            # Nix build configuration
└── shell_wrapper.cpp    # WASM shell wrapper
```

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
- [ ] WASM module initializes (check console)
- [ ] Terminal accepts input
- [ ] Task operations work (add, list, done, etc.)
- [ ] Data persists after page refresh
- [ ] No console errors during normal operation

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
