{
  description = "Taskwarrior for the Web - Optimized Build";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
    rust-overlay.url = "github:oxalica/rust-overlay";
    
    taskwarrior-src = {
      url = "github:GothenburgBitFactory/taskwarrior/9a122d4c0814dcc27e7d7f0827b784d95551887a";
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
          rev = "v0.5.2";
          sha256 = "sha256-sO2U0llrDOWYYjnfoRZE+/ofg3kb+ajFmqvaweRvT7c=";
        };

        libshared = pkgs.fetchFromGitHub {
          owner = "GothenburgBitFactory";
          repo = "libshared";
          rev = "15cb6f90f25758612d79f788095a4c3a9c090b89";
          sha256 = "sha256-i+usegqng8WSdPU/lmQ+/P2xxVxSiGQWeZxWeNtlNFY=";
        };

        ringSrc = pkgs.fetchCrate {
          pname = "ring";
          version = "0.17.14";
          sha256 = "0g04szpc64ky72vw1kxbnh5qk4fz2sis0ali2835p1is7pnnxsvy";
        };

        taskchampionSrc = pkgs.fetchCrate {
          pname = "taskchampion";
          version = "2.0.2";
          sha256 = "1kgzcb0xlmk3nvixd6nnsmj6z18dv6m2lx2xb4n51gdbfg3xn6bi";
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
          patches = [ ./patches/taskchampion-0001-emscripten-fetch.patch ];
        };

        cxxbridge-cmd = pkgs.rustPlatform.buildRustPackage rec {
          pname = "cxxbridge-cmd";
          version = "1.0.189";
          src = pkgs.fetchCrate {
            inherit pname version;
            sha256 = "002pv1gabh3gk079c4lj9z1a4nsskdvpcs3jd53n69dc8p7pgws8";
          };
          cargoHash = "sha256-eUiZxXM/LyhN8hZCHKGGSslzmrJFQJMTQ8JvrdOjnfs=";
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
