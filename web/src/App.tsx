import { useState, useCallback, useRef, useEffect } from 'react';
import { TaskDashboard } from './components/TaskDashboard/TaskDashboard';
import { TerminalLoader } from './components/Loader/TerminalLoader';
import { Terminal as XTerm } from 'xterm';
import { TaskwarriorModule, taskService } from './services/taskwarrior';

// Expose Terminal globally for xterm-pty (unpkg version)
// @ts-ignore
window.Terminal = XTerm;

// Shell State
const shellState = {
  prompt: '\x1b[32m$\x1b[0m ',
  isRunningCommand: false
};

function App() {
  const [isWasmLoaded, setIsWasmLoaded] = useState(false);
  const [isPtyReady, setIsPtyReady] = useState(false);
  const isInitializedRef = useRef(false);

  const handleTerminalInit = useCallback(async (term: XTerm) => {
    console.log('[handleTerminalInit] Terminal ready, setting up PTY');
    
    try {
      // @ts-ignore
      const xtermPtyModule = await import('https://unpkg.com/xterm-pty@0.11.1/index.mjs');
      const { openpty } = xtermPtyModule;
      const { master, slave } = openpty();
      
      term.loadAddon(master);

      // Set PTY on Module immediately (before WASM loads)
      if (!window.Module) {
        window.Module = {} as any;
      }
      window.Module.pty = slave;
      console.log('[handleTerminalInit] PTY connected to Module, ready for WASM');
      
      // Signal that PTY is ready so WASM can load
      setIsPtyReady(true);
      
      // Resize PTY to match terminal
      if ((slave as any).resize) {
        (slave as any).resize(term.cols, term.rows);
      }

      // Wait for WASM to fully initialize
      const waitForWasm = () => {
        return new Promise<void>((resolve) => {
          const check = () => {
            if (window.Module && window.Module.FS && window.Module.calledRun) {
              resolve();
            } else {
              setTimeout(check, 50);
            }
          };
          check();
        });
      };

      await waitForWasm();
      console.log('[handleTerminalInit] WASM fully initialized')

      // Intercept Enter key to capture command
      term.onData(async (data) => {
        if (shellState.isRunningCommand) return;
        
        // Check for Enter (CR)
        if (data === '\r') {
          // Wait a bit to allow PTY to process the CR and flush the line to slave
          await new Promise(resolve => setTimeout(resolve, 10));
          
          // Read the line from the slave
          let cmd = '';
          try {
            while (true) {
              let chunk = slave.read(4096);
              if (!chunk || chunk.length === 0) break;
              
              if (typeof chunk === 'string') {
                cmd += chunk;
              } else {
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
              term.clear();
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

      // Handle resize
      term.onResize(({ cols, rows }) => {
        if (window.Module && window.Module.pty && window.Module.pty.resize) {
          window.Module.pty.resize(cols, rows);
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
    if (document.querySelector('script[src="/task.js"]')) {
      console.log('[App] task.js already loaded, checking if WASM is ready...');
      const checkLoaded = () => {
        // @ts-ignore
        if (window.Module && window.Module.FS && window.Module.calledRun) {
          console.log('[App] WASM already initialized!');
          setIsWasmLoaded(true);
          window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
        } else {
          setTimeout(checkLoaded, 100);
        }
      };
      checkLoaded();
      return;
    }

    console.log('[App] Configuring Emscripten Module...');
    // Configure Emscripten Module for immediate init
    // Preserve PTY if it was already set up by handleTerminalInit
    const existingPty = window.Module?.pty;
    window.Module = {
      pty: existingPty, // Preserve PTY from handleTerminalInit
      ENV: {
        HOME: '/home/web_user'
      },
      
      onAbort: (what: any) => {
        console.error('[App] WASM abort:', what);
      },
      
      preRun: [function() {
        // @ts-ignore
        const Module = window.Module;

        const originalExit = Module.exit || function() {};
        Module.exit = function(status: number) {
          if (status === 130) {
            throw { name: 'ExitStatus', message: 'Program terminated with exit(130)', status: 130 };
          }
          // @ts-ignore
          originalExit.call(this, status);
        };
      }],
      
      onRuntimeInitialized: function() {
        console.log('[App] onRuntimeInitialized called!');
        // @ts-ignore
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
          FS.mkdirTree('/home/web_user');
          FS.mount(IDBFS, {}, '/home/web_user');
          
          FS.syncfs(true, (err: any) => {
            if (err) {
              console.error('[App] Error syncing filesystem:', err);
            } else {
              console.log('[App] Filesystem synced, WASM fully initialized!');
              setIsWasmLoaded(true);
              
              // Initial task load if config exists
              try {
                FS.stat('/home/web_user/.taskrc');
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
    script.src = '/task.js';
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
    <div className="h-screen w-full overflow-hidden">
      {!isWasmLoaded && <TerminalLoader />}

      <TaskDashboard onTerminalInit={handleTerminalInit} />
    </div>
  );
}

export default App;