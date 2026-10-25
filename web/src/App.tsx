import { useState, useCallback, useRef, useEffect } from 'react';
import type { WTerm } from '@wterm/dom';
import { TaskDashboard } from './components/TaskDashboard/TaskDashboard';
import { TerminalLoader } from './components/Loader/TerminalLoader';
import { ErrorBoundary } from './components/ErrorBoundary/ErrorBoundary';
import type { TerminalPtyBridge } from './lib/terminalPty';
import { TaskwarriorModule, taskService } from './services/taskwarrior';
import { 
  SHELL_PROMPT, 
  HOME_PATH, 
  SIGINT_EXIT_CODE, 
  TASKRC_PATH,
  TIMING 
} from './constants';
import { WASM_RC_DIR, DEFAULT_THEME_PATH, DEFAULT_THEME_CONTENT } from './constants/defaultTheme';

// Clear screen + scrollback, cursor home - used to implement the `clear` builtin
const CLEAR_SCREEN = '\x1b[2J\x1b[3J\x1b[H';

// Shell State
const shellState = {
  prompt: SHELL_PROMPT,
  isRunningCommand: false
};

function App() {
  const [isWasmLoaded, setIsWasmLoaded] = useState(false);
  const [isPtyReady, setIsPtyReady] = useState(false);
  const isInitializedRef = useRef(false);

  const handleTerminalInit = useCallback(async (term: WTerm, pty: TerminalPtyBridge) => {
    console.log('[handleTerminalInit] Terminal ready, setting up PTY');

    try {
      // Set PTY on Module immediately (before WASM loads)
      if (!window.Module) {
        window.Module = {} as any;
      }
      window.Module.pty = pty.slave;
      console.log('[handleTerminalInit] PTY connected to Module, ready for WASM');

      // Signal that PTY is ready so WASM can load
      setIsPtyReady(true);

      // Wait for WASM to fully initialize
      const waitForWasm = () => {
        return new Promise<void>((resolve) => {
          const check = () => {
            if (window.Module && window.Module.FS && window.Module.calledRun) {
              resolve();
            } else {
              setTimeout(check, TIMING.WASM_CHECK_INTERVAL);
            }
          };
          check();
        });
      };

      await waitForWasm();
      console.log('[handleTerminalInit] WASM fully initialized')

      // Intercept Enter key to capture command
      pty.onKeystroke(async (data) => {
        if (shellState.isRunningCommand) return;

        // Check for Enter (CR)
        if (data === '\r') {
          // Wait to allow PTY to process the CR and flush the line to slave
          await new Promise(resolve => setTimeout(resolve, TIMING.PTY_PROCESSING_DELAY));

          // Read the line from the slave
          let cmd = '';
          try {
            while (true) {
              let chunk = pty.slave.read(4096);
              if (!chunk || chunk.length === 0) break;

              if (typeof chunk === 'string') {
                cmd += chunk;
              } else {
                // @ts-ignore - PTY read() returns multiple formats (Uint8Array, ArrayBuffer, or array-like) depending on implementation
                if (!(chunk instanceof Uint8Array) && !(chunk instanceof ArrayBuffer)) {
                  // @ts-ignore
                  chunk = new Uint8Array(chunk as any);
                }
                cmd += new TextDecoder().decode(chunk as any);
              }

              if (chunk.length < 4096) break;
            }
          } catch (e) {
            console.error('Error reading from PTY slave:', e);
          }

          cmd = cmd.trim();

          if (cmd) {
            shellState.isRunningCommand = true;
            const parts = cmd.trim().split(/\s+/);
            const firstWord = parts[0];

            if (cmd === 'clear') {
              term.write(CLEAR_SCREEN);
              term.write(shellState.prompt);
              shellState.isRunningCommand = false;
              return;
            } else if (firstWord === 'task') {
              try {
                await taskService.executeTerminalCommand(cmd);
                window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
              } catch (e: any) {
                console.error(e);
                if (e.name !== 'ExitStatus') {
                    term.write(`\r\nError: ${e.message}\r\n`);
                }
              }
            } else {
              term.write(`\r\n${firstWord}: command not found\r\n`);
              term.write('Type \x1b[1;33mtask\x1b[0m followed by commands.\r\n');
            }

            shellState.isRunningCommand = false;
            term.write(shellState.prompt);
          } else {
            term.write(shellState.prompt);
          }
        }
      });

      term.write('\x1b[1;32mTaskwarrior Interactive Shell (WASM)\x1b[0m\r\n');
      term.write('Welcome to Taskwarrior! Type \x1b[1;33mtask\x1b[0m to see tasks.\r\n');
      term.write(shellState.prompt);

    } catch (error) {
      console.error('[handleTerminalInit] Failed to initialize terminal/PTY:', error);
    }
  }, []);

  // Initialize WASM only after PTY is ready
  useEffect(() => {
    if (!isPtyReady) {
      console.log('[App] Waiting for PTY to be ready before loading WASM...');
      return;
    }
    
    console.log('[App] PTY ready, now initializing WASM. isInitialized:', isInitializedRef.current);
    if (isInitializedRef.current) return;
    
    // Check if script already loaded
    const taskJsUrl = `${import.meta.env.BASE_URL}task.js`;
    if (document.querySelector(`script[src="${taskJsUrl}"]`)) {
      console.log('[App] task.js already loaded, checking if WASM is ready...');
      const checkLoaded = () => {
        // @ts-ignore - Emscripten Module global may not be fully typed
        if (window.Module && window.Module.FS && window.Module.calledRun) {
          console.log('[App] WASM already initialized!');
          setIsWasmLoaded(true);
          window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
        } else {
          setTimeout(checkLoaded, TIMING.SCRIPT_CHECK_INTERVAL);
        }
      };
      checkLoaded();
      return;
    }

    console.log('[App] Configuring Emscripten Module...');
    // Configure Emscripten Module for immediate init
    // Preserve PTY if it was already set up by handleTerminalInit
    const existingPty = window.Module?.pty;
    
    // Create a filtered PTY write function to suppress unwanted stderr messages
    const createFilteredPty = (pty: any) => {
      if (!pty || !pty.write) return pty;
      
      const originalWrite = pty.write.bind(pty);
      
      // Create a proxy that intercepts write but passes through all other methods
      return new Proxy(pty, {
        get(target, prop) {
          if (prop === 'write') {
            return (data: any) => {
              // Convert data to string if needed
              let text: string;
              if (typeof data === 'string') {
                text = data;
              } else if (data instanceof Uint8Array) {
                text = new TextDecoder().decode(data);
              } else if (data instanceof ArrayBuffer) {
                text = new TextDecoder().decode(new Uint8Array(data));
              } else {
                // If it's an array-like object, try to convert it
                try {
                  const uint8Array = new Uint8Array(data);
                  text = new TextDecoder().decode(uint8Array);
                } catch (e) {
                  // If conversion fails, just pass through
                  originalWrite(data);
                  return;
                }
              }
              
              // Filter out Taskwarrior configuration override messages
              const linesToFilter = [
                /Configuration override rc\.color=off/,
                /Configuration override rc\.confirmation=off?/,
              ];
              
              // Check if text contains any lines to filter
              const hasStderrLines = linesToFilter.some(pattern => pattern.test(text));
              
              if (!hasStderrLines) {
                // No stderr to filter, pass through unchanged
                originalWrite(data);
                return;
              }
              
              // Filter out stderr lines but preserve structure
              const lines = text.split('\n');
              const filteredLines = lines.map(line => {
                // If line matches stderr pattern, replace with empty string
                const matchesStderr = linesToFilter.some(pattern => pattern.test(line));
                return matchesStderr ? '' : line;
              });
              
              // Reconstruct text
              const filteredData = filteredLines.join('\n');
              
              // Only write if there's any non-empty content
              // (but preserve empty lines that are part of formatting)
              if (filteredData.trim().length > 0 || filteredData.includes('\n')) {
                originalWrite(filteredData);
              }
            };
          }
          // Pass through all other methods/properties
          const value = target[prop];
          return typeof value === 'function' ? value.bind(target) : value;
        }
      });
    };
    
    window.Module = {
      pty: createFilteredPty(existingPty), // Wrap PTY with filter
      ENV: {
        HOME: HOME_PATH
      },
      
      onAbort: (what: any) => {
        console.error('[App] WASM abort:', what);
      },
      
      preRun: [function() {
        // @ts-ignore - Emscripten Module context typing
        const Module = window.Module;

        const originalExit = Module.exit || function() {};
        Module.exit = function(status: number) {
          if (status === SIGINT_EXIT_CODE) {
            throw { name: 'ExitStatus', message: 'Program terminated with exit(130)', status: SIGINT_EXIT_CODE };
          }
          // @ts-ignore - Dynamic context binding
          originalExit.call(this, status);
        };

        // Taskwarrior's auto-generated default .taskrc (written as soon as the
        // first command runs with no .taskrc present, which happens immediately
        // since every command includes rc.confirmation=off) references
        // "include default.theme". This build defines TASK_TEST_RCDIR=/wasm-rc
        // at compile time so that resolves to /wasm-rc/default.theme instead of
        // an install-time path that doesn't exist in this filesystem - write
        // that file into plain MEMFS (not the IDBFS-mounted home directory;
        // this is static, bundled content, not user data) before any
        // Taskwarrior command can run.
        // @ts-ignore - Emscripten Module context typing
        Module.FS.mkdirTree(WASM_RC_DIR);
        // @ts-ignore - Emscripten Module context typing
        Module.FS.writeFile(DEFAULT_THEME_PATH, DEFAULT_THEME_CONTENT);
      }],
      
      onRuntimeInitialized: function() {
        console.log('[App] onRuntimeInitialized called!');
        // @ts-ignore - Emscripten Module context
        const Module = this as any;
        const FS = Module.FS;
        const IDBFS = FS.filesystems.IDBFS;
        
        // Monkey-patch syncfs to prevent concurrent operations
        const originalSyncfs = FS.syncfs;
        let syncfsInProgress = false;
        const syncfsQueue: Array<{populate: boolean, callback: (err: any) => void}> = [];
        
        FS.syncfs = function(populate: boolean, callback: (err: any) => void) {
          if (syncfsInProgress) {
            syncfsQueue.push({populate, callback});
            return;
          }
          
          syncfsInProgress = true;
          originalSyncfs(populate, (err: any) => {
            syncfsInProgress = false;
            callback(err);
            
            // Process next in queue
            if (syncfsQueue.length > 0) {
              const next = syncfsQueue.shift();
              if (next) {
                FS.syncfs(next.populate, next.callback);
              }
            }
          });
        };

        try {
          FS.mkdirTree(HOME_PATH);
          FS.mount(IDBFS, {}, HOME_PATH);
          
          FS.syncfs(true, (err: any) => {
            if (err) {
              console.error('[App] Error syncing filesystem:', err);
            } else {
              console.log('[App] Filesystem synced, WASM fully initialized!');
              setIsWasmLoaded(true);
              
              // Initial task load if config exists
              try {
                FS.stat(TASKRC_PATH);
                console.log('[App] .taskrc found, dispatching refresh event');
                window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
              } catch (e) {
                console.log('[App] No .taskrc found yet');
              }
            }
          });
        } catch (e) {
          console.error('[App] Failed to initialize filesystem:', e);
        }
      }
    } as unknown as TaskwarriorModule;

    // Load task.js
    console.log('[App] Loading task.js...');
    const script = document.createElement('script');
    script.src = taskJsUrl;
    script.async = true;
    script.onload = () => {
      console.log('[App] task.js loaded successfully');
    };
    script.onerror = () => {
      console.error('[App] Failed to load task.js');
    };
    document.body.appendChild(script);
  }, [isPtyReady]);

  return (
    <ErrorBoundary name="App">
      <div className="h-screen w-full overflow-hidden">
        {!isWasmLoaded && <TerminalLoader />}

        <TaskDashboard onTerminalInit={handleTerminalInit} />
      </div>
    </ErrorBoundary>
  );
}

export default App;