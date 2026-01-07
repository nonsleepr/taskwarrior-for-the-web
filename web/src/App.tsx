import { useState, useCallback, useRef } from 'react';
import { Terminal } from './components/Terminal/Terminal';
import { TaskDashboard } from './components/TaskDashboard/TaskDashboard';
import { Terminal as XTerm } from 'xterm';
import { TaskwarriorModule } from './services/taskwarrior';

// Expose Terminal globally for xterm-pty (unpkg version)
// @ts-ignore
window.Terminal = XTerm;

// Shell State
const shellState = {
  prompt: '\x1b[32m$\x1b[0m ',
  isRunningCommand: false
};

function App() {
  const [isTerminalOpen, setIsTerminalOpen] = useState(false);
  const [isWasmLoaded, setIsWasmLoaded] = useState(false);
  const isInitializedRef = useRef(false);

  const handleTerminalInit = useCallback(async (term: XTerm) => {
    if (isInitializedRef.current) return;
    isInitializedRef.current = true;

    try {
      // @ts-ignore
      const xtermPtyModule = await import('https://unpkg.com/xterm-pty@0.11.1/index.mjs');
      const { openpty } = xtermPtyModule;
      const { master, slave } = openpty();
      
      term.loadAddon(master);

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
                // Use executeCommand directly (not ForOutput) to allow interactive I/O through PTY
                if (window.Module && window.Module.executeCommand) {
                  await window.Module.executeCommand(cmd);
                  
                  // Refresh UI after any task command
                  window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
                }
              } catch (e: any) {
                console.error(e);
                // Don't write error to term as task likely wrote to stderr already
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

      // Check if WASM is already loaded or loading
      if (document.querySelector('script[src="/task.js"]')) {
        console.log('Taskwarrior WASM already loaded, reconnecting...');
        
        // Reconnect PTY
        if (window.Module) {
          window.Module.pty = slave;
          if (window.Module.pty && (window.Module.pty as any).resize) {
            (window.Module.pty as any).resize(term.cols, term.rows);
          }
        }

        // Wait for runtime to be ready
        const checkLoaded = () => {
          // @ts-ignore
          if (window.Module && window.Module.FS && window.Module.calledRun) {
            setIsWasmLoaded(true);
            term.write('\x1b[1;32mTaskwarrior Interactive Shell (WASM) Reconnected\x1b[0m\r\n');
            term.write(shellState.prompt);
            window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
          } else {
            setTimeout(checkLoaded, 100);
          }
        };
        checkLoaded();
        return;
      }

      // Configure Emscripten Module
      window.Module = {
        pty: slave,
        // Set environment variables
        ENV: {
          HOME: '/home/web_user'
        },
        
        onAbort: (what: any) => {
          console.log('WASM abort:', what);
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
          // @ts-ignore - 'this' is bound to the Module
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
                console.error('Error syncing filesystem:', err);
              } else {
                setIsWasmLoaded(true);
                
                // Resize PTY to match terminal
                if (slave && (slave as any).resize) {
                  (slave as any).resize(term.cols, term.rows);
                }
                
                term.write('\x1b[1;32mTaskwarrior Interactive Shell (WASM)\x1b[0m\r\n');
                term.write('Welcome to Taskwarrior! Type \x1b[1;33mtask\x1b[0m to see tasks.\r\n');
                term.write(shellState.prompt);
                
                // Initial task load only if config exists
                try {
                  FS.stat('/home/web_user/.taskrc');
                  window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
                } catch (e) {
                  // No config, no refresh
                }
              }
            });
          } catch (e) {
            console.error('Failed to initialize filesystem:', e);
          }
        }
      } as unknown as TaskwarriorModule;

      // Load task.js manually
      const script = document.createElement('script');
      script.src = '/task.js';
      script.async = true;
      document.body.appendChild(script);

    } catch (error) {
      console.error('Failed to initialize terminal/PTY:', error);
    }
  }, []);

  return (
    <div className="h-screen w-full overflow-hidden">
      {!isWasmLoaded && (
        <div className="fixed inset-0 bg-[#1e1e2e] flex flex-col items-center justify-center text-[#00ff88] z-[2000]">
          <div className="w-12 h-12 border-4 border-[#00ff88]/10 border-t-[#00ff88] rounded-full animate-spin mb-4" />
          <p>Loading Taskwarrior WASM module...</p>
        </div>
      )}

      <TaskDashboard onOpenTerminal={() => setIsTerminalOpen(true)} />
      
      <Terminal
        isOpen={isTerminalOpen || !isWasmLoaded}
        onClose={() => {
          setIsTerminalOpen(false);
          window.dispatchEvent(new CustomEvent('taskwarrior-refresh'));
        }}
        onInit={handleTerminalInit}
      />
    </div>
  );
}

export default App;