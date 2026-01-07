# Taskwarrior for the Web - Optimized Build Structure

This is a refactored version of taskwarrior-wasm with **layered derivations** for faster incremental builds.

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

### Build Everything
```bash
nix build
# or
nix build .#web-app
```

### Build Specific Layers
```bash
# Just compile WASM (skip web build)
nix build .#wasm-binary

# Just prepare patched source (skip compilation)
nix build .#patched-source
```

### Run the App
```bash
nix run
# Opens web server on http://localhost:8080
```

### Development
```bash
nix develop

# Then manually build layers as needed
cd dev-worktree
./configure.sh
make -C build
```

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

## Comparison to Original

| Original `taskwarrior-wasm` | This Refactor |
|-----------------------------|---------------|
| Single derivation | 4 layered derivations |
| Rebuilds everything | Only rebuilds changed layers |
| No incremental builds | Nix-native caching per layer |
| 20min for any change | 2-20min depending on layer |
| Manual dev-worktree | Automatic layer isolation |

## Future Optimizations

1. **Layer 3 split**: Separate Rust compilation from C++ compilation
2. **Cargo vendor**: Pre-fetch Rust crates as separate derivation
3. **Emscripten cache**: Mount persistent EM_CACHE between builds
4. **Binary cache**: Share pre-built layers across machines

## Migration from Original

To migrate from `taskwarrior-wasm`:

1. This project uses the same patches and build process
2. All source files are identical
3. Only the Nix derivation structure changed
4. You can `cp -r` your web customizations to `web/`
