{
  description = "Taskwarrior for the Web - Optimized Build";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
    rust-overlay.url = "github:oxalica/rust-overlay";
    
    taskwarrior-src = {
      url = "github:GothenburgBitFactory/taskwarrior/3419d5ba1e6a780fbbb0a8d68d8fd31e675c1bf8";
      flake = false;
    };
  };

  outputs = { self, nixpkgs, flake-utils, rust-overlay, taskwarrior-src }:
    flake-utils.lib.eachDefaultSystem (system:
      let
        overlays = [ (import rust-overlay) ];
        pkgs = import nixpkgs {
          inherit system overlays;
        };

        rustToolchain = pkgs.rust-bin.stable.latest.default.override {
          targets = ["wasm32-unknown-emscripten"];
        };
        
        emscriptenPkgs = pkgs.buildPackages.emscripten;

        # ============================================================
        # LAYER 1: Stable Dependencies (cached, rarely rebuilt)
        # ============================================================
        
        corrosion = pkgs.fetchFromGitHub {
          owner = "corrosion-rs";
          repo = "corrosion";
          rev = "c4786e7ae2d5ade784aca29448df362c874ed04e";
          sha256 = "115qdgq6pd5rb4mdv133jlx36y2whsrn2dxfmpivgn5p7ybswcqb";
        };

        libshared = pkgs.fetchFromGitHub {
          owner = "GothenburgBitFactory";
          repo = "libshared";
          rev = "86935551e0faa56ed14c52802a23280a593df338";
          sha256 = "08h6blv9pzakvrihng72xcqwdj1sriixlnw3z6yq31jkcar00s1l";
        };

        ringSrc = pkgs.fetchCrate {
          pname = "ring";
          version = "0.17.14";
          sha256 = "0g04szpc64ky72vw1kxbnh5qk4fz2sis0ali2835p1is7pnnxsvy";
        };

        taskchampionSrc = pkgs.fetchCrate {
          pname = "taskchampion";
          version = "3.1.0";
          sha256 = "sha256-rsege90CpwXMBWzYadQVUp+KqU+C8cdJW30v6a7akwA=";
        };

        # Patched dependencies (cached separately)
        ringPatched = pkgs.applyPatches {
          name = "ring-patched";
          src = ringSrc;
          patches = [ ./patches/ring-emscripten.patch ];
        };

        taskchampionPatched = pkgs.applyPatches {
          name = "taskchampion-patched";
          src = taskchampionSrc;
          # taskchampion-0001-emscripten-fetch.patch (which replaced taskchampion's old
          # ureq-based HTTP sync client with a hand-rolled emscripten_fetch binding) is
          # retired: we no longer request taskchampion's `server-sync`/`http` features at
          # all for this build (see the feature list on the `taskchampion-cpp` dependency
          # in 0004-taskchampion-cargo.patch), so `reqwest` never enters the dependency
          # graph. Standalone PoCs (see wiki notes) confirmed this is clean -- no reqwest
          # patch needed. Remote sync is out of scope for this version bump; restoring it
          # later needs a from-scratch `Server` trait impl backed by raw
          # `emscripten_fetch` (prototyped in the PoCs), not a reqwest patch.
          #
          # taskchampion-0003-emscripten-storage-wrapper.patch fixes a *separate*,
          # mandatory blocker: taskchampion's `storage-sqlite` backend (on-disk task
          # database, unrelated to sync) routes every operation through an actor
          # (`send_wrapper::Wrapper`) that calls `wasm_bindgen_futures::spawn_local` on
          # any `wasm32` target -- this breaks the final Emscripten link even with sync
          # fully disabled, since `wasm32-unknown-emscripten`'s `target_arch` is also
          # `wasm32`. The patch adds an Emscripten-specific `Wrapper` that runs storage
          # operations directly in place (sound because this target has no pthreads, so
          # there is never more than one real OS thread), validated both for linking
          # (zero wasm-bindgen symbols) and runtime correctness (multi-open/multi-
          # transaction SQLite persistence test) in a standalone PoC before being applied
          # here.
          patches = [
            ./patches/taskchampion-0002-rlib-only.patch
            ./patches/taskchampion-0003-emscripten-storage-wrapper.patch
          ];
        };

        cxxbridge-cmd = pkgs.rustPlatform.buildRustPackage rec {
          pname = "cxxbridge-cmd";
          # Must match the cxx/cxx-build version resolved in Cargo.lock: cxx embeds its own
          # version into the generated cxxbridge glue's mangled symbol names (e.g.
          # tc$cxxbridge1$<ver>$...), so a mismatched cxxbridge binary here silently
          # generates incompatible symbols and the final emcc/wasm-ld link fails with
          # "undefined symbol: tc$cxxbridge1$<other-ver>$...".
          version = "1.0.205";
          src = pkgs.fetchCrate {
            inherit pname version;
            sha256 = "sha256-FoJLgJM+rBwOZasK5XdwTERE94Amm6wXQgCaa4+kTZ0=";
          };
          cargoHash = "sha256-EivjOBEm3C46dv5uxRul6QbHKKfH9zNvlNN+wOIVFRo=";
          doCheck = false;
        };

        # ============================================================
        # LAYER 2: Patched Taskwarrior Source (cached)
        # ============================================================
        
        taskwarriorPatches = [
          ./patches/0001-wasm-build-config.patch
          ./patches/0003-taskchampion-wasm-compat.patch
          ./patches/0004-taskchampion-cargo.patch
          ./patches/0005-taskchampion-lib.patch
          # Taskwarrior 3.5.0 moved hardcoded default colors out of the generated
          # .taskrc into a separate, installed `default.theme` file (upstream #4124),
          # referenced via a relative `include default.theme` resolved against
          # TASK_RCDIR (an install-time path that doesn't exist in our WASM build,
          # since there's no `cmake --install` step). This breaks every command once
          # a default .taskrc has been auto-generated (which happens immediately,
          # since the app always passes rc.confirmation=off). Fixed by defining
          # TASK_TEST_RCDIR (an existing upstream escape hatch, normally Debug-build
          # only) to an absolute path baked into the generated config at compile
          # time; the corresponding file is written into that path by the web app's
          # own `preRun` hook (see web/src/App.tsx) before any command can run.
          #
          # 0006 alone is NOT sufficient: TASK_TEST_RCDIR only affects the
          # hardcoded `configurationDefaults` baseline string, not the separate
          # Context::createDefaultConfig() function that actually writes a new
          # .taskrc to disk on first run (the code path this app always exercises,
          # since it sets rc.confirmation=off) -- that function hardcodes the
          # literal "include default.theme\n" with no #ifdef at all. 0007 patches
          # that function too, reusing the same TASK_TEST_RCDIR define.
          ./patches/0006-wasm-default-theme-rcdir.patch
          ./patches/0007-wasm-default-config-theme-path.patch
          # Restores remote TaskChampion sync support (the app's "Sync" button / `task
          # sync` / sync.server.* config), dropped earlier in this upgrade because
          # taskchampion's own reqwest-based sync client cannot link for
          # wasm32-unknown-emscripten. Replaces the `sync_to_remote` stub with a real
          # implementation backed by a from-scratch `Server` trait impl
          # (sync_server.rs/sync_fetch.rs/sync_crypto.rs, copied into the source tree
          # below) using raw `emscripten_fetch` + a reimplemented crypto envelope --
          # validated end-to-end against a real `taskchampion-sync-server` instance
          # (bidirectional two-replica sync, wrong-secret rejection) before being
          # applied here. See ~/wiki/taskwarrior-wasm-v350-upgrade.md, "Remote sync,
          # round 2" section, for the full investigation and verification record.
          ./patches/0008-taskchampion-remote-sync.patch
        ];

        patchedTaskwarriorSrc = pkgs.stdenv.mkDerivation {
          name = "taskwarrior-patched-source";
          src = taskwarrior-src;
          
          nativeBuildInputs = [ pkgs.git ];
          
          phases = [ "unpackPhase" "patchPhase" "installPhase" ];
          
          patches = taskwarriorPatches;
          
          installPhase = ''
            mkdir -p $out
            cp -r . $out/
            
            # Setup dependencies in the source tree
            rm -rf $out/src/taskchampion-cpp/corrosion
            cp -r ${corrosion} $out/src/taskchampion-cpp/corrosion
            chmod -R u+w $out/src/taskchampion-cpp/corrosion
            
            rm -rf $out/src/libshared
            cp -r ${libshared} $out/src/libshared
            chmod -R u+w $out/src/libshared
            
            rm -rf $out/src/ring
            cp -r ${ringPatched} $out/src/ring
            chmod -R u+w $out/src/ring
            
            rm -rf $out/src/taskchampion
            cp -r ${taskchampionPatched} $out/src/taskchampion
            chmod -R u+w $out/src/taskchampion
            
            # Copy our custom files
            cp ${./taskchampion-cpp-cmakelists.txt} $out/src/taskchampion-cpp/CMakeLists.txt
            cp ${./shell_wrapper.cpp} $out/src/shell_wrapper.cpp
            cp ${./Cargo.lock} $out/Cargo.lock

            # Remote-sync Server implementation modules, referenced by `mod sync_fetch;
            # mod sync_crypto; mod sync_server;` added to lib.rs by
            # 0008-taskchampion-remote-sync.patch.
            cp ${./taskchampion-cpp-sync-src/sync_fetch.rs} $out/src/taskchampion-cpp/src/sync_fetch.rs
            cp ${./taskchampion-cpp-sync-src/sync_crypto.rs} $out/src/taskchampion-cpp/src/sync_crypto.rs
            cp ${./taskchampion-cpp-sync-src/sync_server.rs} $out/src/taskchampion-cpp/src/sync_server.rs
          '';
        };

        # ============================================================
        # LAYER 3: WASM Binary Build (rebuilds when C++/Rust changes)
        # ============================================================
        
        taskwarriorWasmBinary = pkgs.stdenv.mkDerivation {
          name = "taskwarrior-wasm-binary";
          version = "3.4.2";
          
          src = patchedTaskwarriorSrc;
          
          cargoDeps = pkgs.rustPlatform.importCargoLock {
            lockFile = ./Cargo.lock;
          };
          
          nativeBuildInputs = with pkgs; [
            cmake
            emscriptenPkgs
            python3
            git
            which
            rustToolchain
            pkgs.rustPlatform.cargoSetupHook
            cxxbridge-cmd
          ];
          
          buildInputs = with pkgs; [ libuuid ];
          
          configurePhase = ''
            export CARGO_NET_OFFLINE=true
            export EM_CACHE=$(mktemp -d)
            export CXXBRIDGE_CMD=${cxxbridge-cmd}/bin/cxxbridge
            
            mkdir -p web
            cp ${./web/public/emscripten-pty.js} web/emscripten-pty.js
            
            emcmake cmake -S . -B build \
              -DCMAKE_CXX_FLAGS="-O2 -std=c++17 -fexceptions" \
              -DCMAKE_EXE_LINKER_FLAGS="-fexceptions -s DISABLE_EXCEPTION_CATCHING=0 -s WASM=1 -s NO_EXIT_RUNTIME=1 -s INVOKE_RUN=0 -s ALLOW_MEMORY_GROWTH=1 -s INITIAL_MEMORY=67108864 -s FORCE_FILESYSTEM=1 -s ASYNCIFY=1 -s ASYNCIFY_IMPORTS=['emscripten_sleep','emscripten_fetch','emscripten_fetch_close'] -s ASYNCIFY_STACK_SIZE=32768 -s ASYNCIFY_IGNORE_INDIRECT=0 -s FETCH=1 -lidbfs.js -s EXPORTED_RUNTIME_METHODS=['wasmMemory','FS','callMain'] -s EXPORTED_FUNCTIONS=['_main','_malloc','_free'] --js-library=$(pwd)/web/emscripten-pty.js --bind" \
              -DCMAKE_BUILD_TYPE=Release \
              -DCMAKE_CXX_STANDARD=17 \
              -D_HAS_CXX17=ON \
              -DENABLE_WASM=ON \
              -DENABLE_SYNC=ON \
              -DTASK_USE_CORROSION_SUBMODULE=ON \
              -DRust_CARGO_TARGET=wasm32-unknown-emscripten
          '';
          
          doCheck = false;
          enableParallelBuilding = false;
          
          buildPhase = ''
            make -C build -j$NIX_BUILD_CORES
          '';
          
          installPhase = ''
            mkdir -p $out
            cp build/src/task.js $out/
            cp build/src/task.wasm $out/
          '';
        };

        # ============================================================
        # LAYER 4: Web Application (rebuilds when UI changes)
        # ============================================================
        
        taskwarriorWebApp = pkgs.stdenv.mkDerivation {
          name = "taskwarrior-web-app";
          version = "1.0.0";
          
          src = ./web;
          
          buildInputs = [ taskwarriorWasmBinary ];
          nativeBuildInputs = with pkgs; [ nodejs_22 ];
          
          buildPhase = ''
            # Copy WASM artifacts
            mkdir -p public
            cp ${taskwarriorWasmBinary}/task.js public/
            cp ${taskwarriorWasmBinary}/task.wasm public/
            
            # Install npm dependencies
            npm ci --prefer-offline --no-audit
            
            # Build the web app
            npm run build
          '';
          
          installPhase = ''
            mkdir -p $out
            cp -r dist/* $out/
            
            # Ensure WASM files are in the right place
            cp ${taskwarriorWasmBinary}/task.js $out/
            cp ${taskwarriorWasmBinary}/task.wasm $out/
          '';
        };

      in {
        packages = {
          # Individual layers can be built separately
          patched-source = patchedTaskwarriorSrc;
          wasm-binary = taskwarriorWasmBinary;
          web-app = taskwarriorWebApp;
          
          # Default: full application
          default = taskwarriorWebApp;
        };

        # Development shell with incremental build support
        devShells.default = pkgs.mkShell {
          buildInputs = with pkgs; [
            cmake
            emscriptenPkgs
            python3
            git
            which
            rustToolchain
            cxxbridge-cmd
            nodejs_22
            http-server
          ];
          
          shellHook = ''
            echo "Taskwarrior for the Web - Development Environment"
            echo "=================================================="
            echo ""
            echo "Build layers separately for faster iteration:"
            echo "  nix build .#patched-source  # Layer 1+2: Dependencies + patches"
            echo "  nix build .#wasm-binary     # Layer 3: WASM compilation"
            echo "  nix build .#web-app         # Layer 4: Web UI"
            echo ""
            echo "Or build everything:"
            echo "  nix build"
            echo ""
            echo "For local development:"
            echo "  cd dev && ./configure.sh && make -C build"
            echo ""
            export EM_CACHE=${"\${HOME}"}/.emscripten_cache
            export CXXBRIDGE_CMD=${cxxbridge-cmd}/bin/cxxbridge
          '';
        };

        apps.default = {
          type = "app";
          program = "${pkgs.writeShellScript "serve-taskwarrior" ''
            cd ${taskwarriorWebApp}
            ${pkgs.python3}/bin/python3 -m http.server 8080
          ''}";
        };
      }
    );
}
