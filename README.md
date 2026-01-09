# Taskwarrior for the Web

Run the full [Taskwarrior](https://taskwarrior.org/) command-line application entirely in your browser with zero server dependencies. This project compiles Taskwarrior to WebAssembly and wraps it with a modern React UI, keeping the powerful CLI at the heart of the experience.

## Key Features

**🖥️ True Taskwarrior CLI in Browser:**
- Complete xterm.js terminal running actual Taskwarrior commands
- Every `task` command works exactly as in the native CLI
- Full command history, tab completion, and shell interaction
- The entire app is built around this terminal - it's not a simulation

**💾 Zero Server Dependencies:**
- Runs 100% in your browser using WebAssembly
- Data persists locally in IndexedDB
- No backend, no database, no sync server required (unless you configure one)

**🎨 Modern UI + Classic CLI:**
- React-based task management interface with Solarized theme
- Point-and-click task editing, filtering, and organization
- Keyboard shortcuts (vim-style navigation: `j/k`, `/` for search)
- Everything the UI does ultimately calls Taskwarrior CLI commands

**⚙️ Full Taskwarrior Configuration:**
- Edit `.taskrc` configuration file directly in the UI
- Configure TaskChampion sync servers for multi-device support
- All standard Taskwarrior features: recurrence, dependencies, contexts, reports

## Architecture

This project uses **layered Nix derivations** for efficient incremental builds, separating dependencies, source patching, WASM compilation, and web bundling into independent cached layers.

The UI is a React application, but **all task operations go through the actual Taskwarrior CLI** running in WebAssembly. When you click "complete task" in the UI, it executes `task <uuid> done` in the terminal. This ensures 100% compatibility with standard Taskwarrior behavior.

## Configuration & Sync

### Editing .taskrc

Open **Settings → Config** to edit your `.taskrc` file with syntax highlighting. You can configure:

- Default reports and filters
- Custom UDA (User Defined Attributes)
- Color schemes (though the UI uses Solarized)
- TaskChampion sync settings
- Aliases and custom commands

Changes are saved to the WASM filesystem (IndexedDB) and apply immediately.

### Setting Up Sync (Optional)

Taskwarrior supports syncing via TaskChampion servers. To enable:

1. Open **Settings → Config**
2. Add your sync server configuration:
   ```ini
   # TaskChampion sync (for multi-device)
   tc.server=https://your-sync-server.example.com
   tc.encryption_secret=your-secret-key
   ```
3. Click **Save**
4. Use the **Sync** button in the header or run `task sync` in the terminal

**Note:** You'll need access to a TaskChampion-compatible sync server. See [TaskChampion documentation](https://github.com/GothenburgBitFactory/taskchampion) for server setup.

### Data Storage

All task data and configuration is stored locally in your browser's IndexedDB:
- Task database: SQLite via TaskChampion
- Configuration: `/home/web_user/.taskrc`
- Sync state: Managed by TaskChampion

Data persists between sessions and survives page refreshes. Export your data via **Settings → Data → Export** for backups.

## Quick Start

```bash
# 1. Build WASM (one-time, 15 minutes)
nix build .#wasm-binary

# 2. Copy to web dev environment
cp result/task.{js,wasm} web/public/

# 3. Start dev server
cd web && npm install && npm run dev

# 4. Open browser
# Navigate to http://localhost:5173
```

### Using the Application

**Terminal Interface** (Press `Ctrl/Cmd + K` or click Terminal tab):
```bash
# Add tasks using full Taskwarrior CLI
task add Buy groceries due:tomorrow +shopping
task add Write documentation project:docs priority:H
task add Call dentist +phone

# List and filter tasks
task list
task project:docs list
task +shopping list

# Modify and complete tasks
task 1 done
task 2 modify priority:M
task 3 start

# Use any Taskwarrior command
task burndown.daily
task summary
task export
```

**Graphical Interface:**
- Browse and filter tasks in the main view
- Click any task to edit details in a modal
- Use search bar with filters: `project:docs status:pending +bug`
- Keyboard shortcuts: `n` (new task), `?` (shortcuts help), `j/k` (navigate), `c` (toggle completed)

All UI actions execute actual Taskwarrior commands under the hood - you can verify this by watching the terminal output!

## Why This Structure?

The original `taskwarrior-wasm` project uses a single monolithic derivation that rebuilds everything when anything changes. This takes 15-20 minutes for a full build.

This refactored structure separates concerns into **4 layers**:

### Layer 1: Stable Dependencies (Cached)
- `corrosion`, `libshared`, `ring`, `taskchampion` sources
- `cxxbridge-cmd` binary
- **Rebuilds**: Almost never (only when dependency versions change)

### Layer 2: Patched Source (Cached Separately)
- Applies patches to upstream Taskwarrior
- Copies patched dependencies into source tree
- **Rebuilds**: Only when patches or upstream version changes
- **Build command**: `nix build .#patched-source`

### Layer 3: WASM Binary (Incremental)
- Compiles C++ and Rust to WebAssembly
- **Rebuilds**: When C++/Rust code changes
- **Build command**: `nix build .#wasm-binary`
- **Outputs**: `task.js` and `task.wasm`

### Layer 4: Web Application (Fast)
- Builds React UI
- Bundles WASM with web assets
- **Rebuilds**: Only when web UI changes (fastest layer)
- **Build command**: `nix build .#web-app`

## Performance Benefits

| Scenario | Old Structure | New Structure |
|----------|--------------|---------------|
| Full clean build | 20 minutes | 20 minutes |
| Change web UI | 20 minutes | 2-3 minutes |
| Change C++ code | 20 minutes | 10-12 minutes |
| Change patch | 20 minutes | 15-18 minutes |

## Usage

### Production Build

Build the complete application ready for deployment:

```bash
nix build
# or explicitly
nix build .#web-app
```

This produces `result/` containing:
- `index.html` - Main entry point
- `assets/` - Bundled React app with hashed filenames
- `task.js` and `task.wasm` - Compiled Taskwarrior

**Serve the production build**:
```bash
# Simple HTTP server
python3 -m http.server 8080 --directory result

# Or use any static file server
cd result && npx serve
```

Then open http://localhost:8080 in your browser.

### Development Build (Faster Iteration)

Use this for rapid UI development:

```bash
cd web
npm install
npm run dev
```

Opens http://localhost:5173 with hot-reload enabled.

**When you change WASM code** (C++/Rust):
```bash
# 1. Rebuild WASM layer (10-15 min)
nix build .#wasm-binary

# 2. Copy to web dev server
cp result/task.js result/task.wasm web/public/

# 3. Refresh browser - dev server auto-reloads
```

**When you change React code**:
- Just save the file
- Vite auto-reloads instantly (< 1 second)

### Build Specific Layers

For debugging or partial builds:

```bash
# Layer 2: Just prepare patched source (4 seconds)
nix build .#patched-source
ls result/  # Contains patched taskwarrior source tree

# Layer 3: Compile WASM only (10-15 minutes)
nix build .#wasm-binary
ls result/  # Contains task.js and task.wasm

# Layer 4: Build web app (2-3 minutes, requires Layer 3)
nix build .#web-app
ls result/  # Complete deployable application
```

## Complete Development Workflow

### Initial Setup

```bash
# Clone and enter directory
cd taskwarrior-for-the-web

# Build WASM layer once
nix build .#wasm-binary  # Takes 10-15 minutes

# Copy WASM to web dev environment
cp result/task.js result/task.wasm web/public/

# Install npm dependencies
cd web
npm install

# Start dev server
npm run dev  # Opens http://localhost:5173
```

### Iterating on React UI

```bash
# Edit files in web/src/
# Changes auto-reload in browser (< 1 second)
# No rebuild needed
```

### Iterating on C++/Rust WASM Code

```bash
# 1. Make changes to C++ or Rust
# (Edit files in patches/ or upstream source)

# 2. Rebuild WASM layer
nix build .#wasm-binary  # 10-15 min (or faster if Layer 2 cached)

# 3. Update dev server
cp result/task.js result/task.wasm web/public/

# 4. Browser auto-refreshes
```

### Testing Changes

```bash
# In browser at http://localhost:5173
task add Test my changes
task list
task 1 done

# Or use Chrome DevTools API (see Testing section below)
```

### Creating Production Build

```bash
# Build complete application
nix build .#web-app  # Uses cached Layer 3, only builds Layer 4

# Test production build
python3 -m http.server 8080 --directory result

# Deploy result/ to your hosting provider
```

### Performance Tips

- **Layer 3 is cached**: If you only change React code, `nix build .#web-app` reuses cached WASM (2-3 min total)
- **Layer 2 is cached**: If you only change C++/Rust, patches don't re-apply (10-12 min total)
- **Use dev server**: Avoid full rebuilds during UI development
- **Parallel builds**: You can run `npm run dev` while `nix build` is running

## How It Works

### Nix Caching
Each layer is a separate derivation with its own hash. Nix caches each layer independently:

1. **Layer 1-2** cached in `/nix/store/xxx-taskwarrior-patched-source/`
2. **Layer 3** cached in `/nix/store/yyy-taskwarrior-wasm-binary/`
3. **Layer 4** cached in `/nix/store/zzz-taskwarrior-web-app/`

When you change web code, only Layer 4 rebuilds (using cached Layer 3 artifacts).

### Derivation Chain
```
Layer 1 (deps) → Layer 2 (patched src) → Layer 3 (WASM) → Layer 4 (web app)
     ↓                   ↓                     ↓                 ↓
   Cached            Cached              Rebuilds          Rebuilds
```

## Architecture

```
taskwarrior-for-the-web/
├── flake.nix                    # Layered derivation definitions
├── patches/                     # WASM compatibility patches
├── shell_wrapper.cpp            # WASM entry point
├── taskchampion-cpp-cmakelists.txt  # CMake config
├── Cargo.lock                   # Locked Rust dependencies
└── web/                         # React UI
    ├── src/
    ├── public/
    │   └── emscripten-pty.js   # PTY emulation
    ├── package.json
    └── vite.config.ts
```

## Testing in Chrome

### Quick Start Testing

1. **Start the dev server**:
   ```bash
   cd web
   npm install
   npm run dev
   ```

2. **Open Chrome**: Navigate to http://localhost:5173

3. **Verify WASM loads**: Open DevTools (F12) → Console tab
   - Should see: `WASM module loaded successfully` (or similar)
   - No red errors about WASM loading failures

4. **Create a test task**: In the terminal interface, type:
   ```
   task add Test my first WASM task
   ```

5. **Verify task appears**: The task should display in the UI with urgency score

6. **Test persistence**: Refresh the page (F5)
   - Task should still be visible after reload
   - Data is stored in IndexedDB

### Using Chrome DevTools for Testing

The following OpenCode tool calls can be used to automate Chrome testing:

#### 1. Launch Chrome and navigate
```
chrome-devtools_list_pages              # List open pages
chrome-devtools_new_page                # Open new tab
  url: "http://localhost:5173"
chrome-devtools_take_snapshot           # Capture page structure
```

#### 2. Verify WASM initialization
```
chrome-devtools_list_console_messages   # Check for errors
  types: ["error", "warn", "log"]
chrome-devtools_get_console_message     # Get specific message details
  msgid: <id>
```

#### 3. Interact with the terminal
```
chrome-devtools_take_snapshot           # Find terminal input element
chrome-devtools_click                   # Click on terminal
  uid: "<terminal-uid>"
chrome-devtools_fill                    # Type command
  uid: "<input-uid>"
  value: "task add Test WASM task"
chrome-devtools_press_key               # Submit command
  key: "Enter"
```

#### 4. Verify task appears in UI
```
chrome-devtools_wait_for                # Wait for text to appear
  text: "Test WASM task"
  timeout: 5000
chrome-devtools_take_screenshot         # Capture UI state
  filePath: "/tmp/taskwarrior-test.png"
```

#### 5. Check IndexedDB persistence
```
chrome-devtools_evaluate_script         # Query IndexedDB
  function: |
    async () => {
      const dbs = await indexedDB.databases();
      return dbs.map(db => db.name);
    }
```

#### 6. Test navigation and interactions
```
chrome-devtools_click                   # Click task checkbox
  uid: "<checkbox-uid>"
chrome-devtools_hover                   # Hover over elements
  uid: "<element-uid>"
chrome-devtools_take_snapshot           # Verify state changed
```

#### 7. Monitor network requests (if sync enabled)
```
chrome-devtools_list_network_requests   # List all requests
  resourceTypes: ["fetch", "xhr"]
chrome-devtools_get_network_request     # Get request details
  reqid: <id>
```

### Test Checklist

- [ ] Application loads without errors
- [ ] WASM module initializes (check console)
- [ ] Terminal accepts input
- [ ] `task add` creates tasks visible in UI
- [ ] Tasks show urgency scores
- [ ] `task list` displays tasks
- [ ] `task <id> done` completes tasks
- [ ] Data persists after page refresh
- [ ] Config file appears in IndexedDB (`/home/web_user/.taskrc`)
- [ ] No console errors during normal operation

### Common Issues

**WASM fails to load**:
- Check `web/public/task.wasm` exists
- Verify MIME types: DevTools → Network → task.wasm → Headers
- Should be `application/wasm`

**Terminal doesn't respond**:
- Check xterm.js loaded: DevTools → Sources → `node_modules/xterm`
- Verify PTY bridge: Console should show PTY initialization

**Tasks don't persist**:
- Check IndexedDB: DevTools → Application → Storage → IndexedDB
- Should see database with `/home/web_user/` paths
- Verify `FS.syncfs()` is called after commands

**Build artifacts not found**:
- Run `nix build .#wasm-binary` first
- Check `result/task.js` and `result/task.wasm` exist
- Copy to `web/public/` if using dev server

**Layer 4 build taking too long**:
- Should only take 2-3 minutes if Layer 3 is cached
- If taking 15+ minutes, Layer 3 might be rebuilding
- Check: `nix-store -q --references result` to see what's cached
- Verify git tree is clean or use `--impure` flag

**npm run dev fails**:
- Ensure `web/public/task.js` and `task.wasm` exist
- Run `nix build .#wasm-binary` first if missing
- Check node version: `node --version` (should be 18+)
- Clear cache: `rm -rf web/node_modules web/.vite` and reinstall

## Future Optimizations

- **Layer 3 split**: Separate Rust compilation from C++ compilation
- **Cargo vendor**: Pre-fetch Rust crates as separate derivation
- **Emscripten cache**: Mount persistent EM_CACHE between builds
- **Binary cache**: Share pre-built layers across machines

## License

MIT License - see [LICENSE](LICENSE) file for details.

## Contributing

Contributions are welcome! Please see [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## Resources

- [Taskwarrior Documentation](https://taskwarrior.org/docs/)
- [xterm.js Documentation](https://xtermjs.org/)
- [shadcn/ui Components](https://ui.shadcn.com/)
- [Tailwind CSS](https://tailwindcss.com/docs)
