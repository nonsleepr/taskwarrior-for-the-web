import { Task } from '../types/task';

// Define the Module interface based on Emscripten's output
export interface TaskwarriorModule {
  executeCommand: (cmd: string) => Promise<number>;
  executeCommandForOutput: (cmd: string) => Promise<string>;
  callMain: (args: string[]) => void;
  FS: {
    writeFile: (path: string, data: string | Uint8Array) => void;
    readFile: (path: string, opts?: { encoding: string }) => string | Uint8Array;
    analyzePath: (path: string) => { exists: boolean };
    syncfs: (populate: boolean, callback: (err: any) => void) => void;
    mkdirTree: (path: string) => void;
    mount: (type: any, opts: any, mountpoint: string) => void;
    filesystems: {
      IDBFS: any;
    };
    stat: (path: string) => any;
  };
  pty?: {
    resize: (cols: number, rows: number) => void;
    write: (data: string) => void;
  };
  exit?: (status: number) => void;
  ENV?: { [key: string]: string };
  onAbort?: (what: any) => void;
  preRun?: Array<() => void>;
  onRuntimeInitialized?: () => void;
  calledRun?: boolean;
}

declare global {
  interface Window {
    Module: TaskwarriorModule;
  }
}

class TaskService {
  private static instance: TaskService;
  private isInitialized = false;
  private operationQueue: Promise<any> = Promise.resolve();

  private constructor() {}

  public static getInstance(): TaskService {
    if (!TaskService.instance) {
      TaskService.instance = new TaskService();
    }
    return TaskService.instance;
  }

  private async enqueue<T>(operation: () => Promise<T>): Promise<T> {
    // Chain operations to ensure they run sequentially
    // We catch errors in the chain so that one failure doesn't block future operations
    const nextPromise = this.operationQueue
      .catch(() => {}) // Ignore previous errors in the chain
      .then(() => operation());
    
    this.operationQueue = nextPromise;
    return nextPromise;
  }

  private printToTerminal(text: string) {
    if (window.Module && window.Module.pty && window.Module.pty.write) {
      window.Module.pty.write(text);
    }
  }

  public async waitForInitialization(): Promise<void> {
    if (this.isInitialized) return;

    return new Promise<void>((resolve) => {
      const check = () => {
        if (window.Module && typeof window.Module.executeCommandForOutput === 'function') {
          this.isInitialized = true;
          resolve();
        } else {
          setTimeout(check, 100);
        }
      };
      check();
    });
  }

  public async executeCommand(command: string): Promise<string> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      return window.Module.executeCommandForOutput(command);
    });
  }

  /**
   * Execute a command through the PTY for interactive terminal use.
   * This still goes through the operation queue to prevent database locks,
   * but uses executeCommand (PTY) instead of executeCommandForOutput.
   */
  public async executeTerminalCommand(command: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      await window.Module.executeCommand(command);
    });
  }

  public async getTasks(filter: string = ''): Promise<Task[]> {
    return this.enqueue(async () => {
      try {
        await this.waitForInitialization();
        
        // Check if .taskrc exists before running export
        try {
          const { exists } = window.Module.FS.analyzePath('/home/web_user/.taskrc');
          if (!exists) return [];
        } catch (e) {
          return [];
        }

        // We use executeCommandForOutput directly here to avoid double queuing if we called this.executeCommand
        const cmd = filter ? `task ${filter} export` : 'task export';
        const output = await window.Module.executeCommandForOutput(cmd);
        
        // Find the JSON array in the output
        const firstBracket = output.indexOf('[');
        const lastBracket = output.lastIndexOf(']');
        
        if (firstBracket !== -1 && lastBracket !== -1) {
          const jsonStr = output.substring(firstBracket, lastBracket + 1);
          return JSON.parse(jsonStr);
        }
        
        return [];
      } catch (error) {
        console.error('Failed to fetch tasks:', error);
        return [];
      }
    });
  }

  public async saveConfig(content: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      window.Module.FS.writeFile('/home/web_user/.taskrc', content);
      
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async getConfig(): Promise<string> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      try {
        if (window.Module.FS.analyzePath('/home/web_user/.taskrc').exists) {
          return window.Module.FS.readFile('/home/web_user/.taskrc', { encoding: 'utf8' }) as string;
        }
      } catch (e) {
        console.warn('Could not read .taskrc', e);
      }
      return '# .taskrc configuration\n';
    });
  }

  public async toggleTaskStatus(uuid: string, status: 'pending' | 'completed'): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      
      let cmd = '';
      if (status === 'completed') {
        cmd = `task ${uuid} done`;
      } else {
        // To un-complete, we modify the status back to pending
          cmd = `task ${uuid} modify status:pending`;
        }
        
        this.printToTerminal(`${cmd}\r\n`);
        await window.Module.executeCommand(cmd);
        this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
        
        // Sync filesystem
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async addAnnotation(uuid: string, text: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      
      // Escape quotes in text for shell command
      const safeText = text.replace(/'/g, "'\\''");
      const cmd = `task ${uuid} annotate '${safeText}'`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async removeAnnotation(uuid: string, text: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      
      // Escape quotes in text for shell command
      const safeText = text.replace(/'/g, "'\\''");
      const cmd = `task ${uuid} denotate '${safeText}'`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async removeProject(uuid: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify project:`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async removeTag(uuid: string, tag: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify -${tag}`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async assignProject(uuid: string, project: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify project:${project}`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async assignTag(uuid: string, tag: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify +${tag}`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async setPriority(uuid: string, priority: string | undefined): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify priority:${priority || ''}`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async setDueDate(uuid: string, dueDate: string | undefined): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify due:${dueDate || ''}`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async setScheduledDate(uuid: string, scheduled: string | undefined): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify scheduled:${scheduled || ''}`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async setWaitDate(uuid: string, wait: string | undefined): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify wait:${wait || ''}`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async startTask(uuid: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} start`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async stopTask(uuid: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} stop`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async modifyDescription(uuid: string, description: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const safeDesc = description.replace(/'/g, "'\\''");
      const cmd = `task ${uuid} modify '${safeDesc}'`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async deleteTask(uuid: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} delete`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }

  public async addDependency(uuid: string, dependsOnUuid: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify depends:${dependsOnUuid}`;
      this.printToTerminal(`${cmd}\r\n`);
      await window.Module.executeCommand(cmd);
      this.printToTerminal('\r\n\x1b[32m$\x1b[0m ');
      await new Promise<void>((resolve, reject) => {
        window.Module.FS.syncfs(false, (err) => {
          if (err) reject(err);
          else resolve();
        });
      });
    });
  }
}

export const taskService = TaskService.getInstance();