import { Task } from '../types/task';
import { TASKRC_PATH, SHELL_PROMPT_CRLF, TASK_DATA_DIR } from '../constants';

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
    stat: (path: string) => { mode: number };
    readdir: (path: string) => string[];
    unlink: (path: string) => void;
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

  private async syncFilesystem(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      window.Module.FS.syncfs(false, (err) => {
        if (err) reject(err);
        else resolve();
      });
    });
  }

  private async executeWithTerminalOutput(cmd: string): Promise<void> {
    this.printToTerminal(`${cmd}\r\n`);
    await window.Module.executeCommand(cmd);
    this.printToTerminal(SHELL_PROMPT_CRLF);
    await this.syncFilesystem();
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
          const { exists } = window.Module.FS.analyzePath(TASKRC_PATH);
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
      window.Module.FS.writeFile(TASKRC_PATH, content);
      await this.syncFilesystem();
    });
  }

  public async getConfig(): Promise<string> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      try {
        if (window.Module.FS.analyzePath(TASKRC_PATH).exists) {
          return window.Module.FS.readFile(TASKRC_PATH, { encoding: 'utf8' }) as string;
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
      this.printToTerminal(SHELL_PROMPT_CRLF);
      await this.syncFilesystem();
    });
  }

  public async addAnnotation(uuid: string, text: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      
      // Escape quotes in text for shell command
      const safeText = text.replace(/'/g, "'\\''");
      const cmd = `task ${uuid} annotate '${safeText}'`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async removeAnnotation(uuid: string, text: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      
      // Escape quotes in text for shell command
      const safeText = text.replace(/'/g, "'\\''");
      const cmd = `task ${uuid} denotate '${safeText}'`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async removeProject(uuid: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify project:`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async removeTag(uuid: string, tag: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify -${tag}`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async assignProject(uuid: string, project: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify project:${project}`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async assignTag(uuid: string, tag: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify +${tag}`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async setPriority(uuid: string, priority: string | undefined): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify priority:${priority || ''}`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async setDueDate(uuid: string, dueDate: string | undefined): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify due:${dueDate || ''}`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async setScheduledDate(uuid: string, scheduled: string | undefined): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify scheduled:${scheduled || ''}`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async setWaitDate(uuid: string, wait: string | undefined): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify wait:${wait || ''}`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async setUntilDate(uuid: string, until: string | undefined): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify until:${until || ''}`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async startTask(uuid: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} start`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async stopTask(uuid: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} stop`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async modifyDescription(uuid: string, description: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const safeDesc = description.replace(/'/g, "'\\''");
      const cmd = `task ${uuid} modify '${safeDesc}'`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async deleteTask(uuid: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task rc.confirmation=off ${uuid} delete`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  public async addDependency(uuid: string, dependsOnUuid: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify depends:${dependsOnUuid}`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  /**
   * Check if sync is configured by looking for sync.server.url or sync.server.origin
   */
  public async isSyncConfigured(): Promise<boolean> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      try {
        // Read config directly without calling getConfig() to avoid nested enqueue
        if (window.Module.FS.analyzePath(TASKRC_PATH).exists) {
          const config = window.Module.FS.readFile(TASKRC_PATH, { encoding: 'utf8' }) as string;
          // Check for sync.server.url or sync.server.origin (deprecated)
          return /sync\.server\.(url|origin)\s*=\s*\S+/.test(config);
        }
        return false;
      } catch (e) {
        console.warn('Could not check sync configuration', e);
        return false;
      }
    });
  }

  /**
   * Sync tasks with remote server
   */
  public async sync(): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = 'task sync';
      await this.executeWithTerminalOutput(cmd);
    });
  }

  /**
   * Export all tasks as JSON string
   */
  public async exportTasks(): Promise<string> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const output = await window.Module.executeCommandForOutput('task export');
      
      // Find the JSON array in the output
      const firstBracket = output.indexOf('[');
      const lastBracket = output.lastIndexOf(']');
      
      if (firstBracket !== -1 && lastBracket !== -1) {
        return output.substring(firstBracket, lastBracket + 1);
      }
      
      return '[]';
    });
  }

  /**
   * Import tasks from JSON string
   */
  public async importTasks(jsonData: string): Promise<{ imported: number; errors: string[] }> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      
      try {
        // Validate JSON
        const tasks = JSON.parse(jsonData);
        if (!Array.isArray(tasks)) {
          throw new Error('Invalid JSON: Expected an array of tasks');
        }

        // Write JSON to temporary file in WASM filesystem
        const tempFile = '/tmp/import.json';
        window.Module.FS.writeFile(tempFile, jsonData);
        
        // Import using taskwarrior
        const cmd = `task import ${tempFile}`;
        this.printToTerminal(`${cmd}\r\n`);
        await window.Module.executeCommand(cmd);
        this.printToTerminal(SHELL_PROMPT_CRLF);
        await this.syncFilesystem();
        
        // Clean up temp file
        try {
          window.Module.FS.unlink(tempFile);
        } catch (e) {
          console.warn('Could not clean up temp file:', e);
        }
        
        return { imported: tasks.length, errors: [] };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        console.error('[TaskService] Import failed:', error);
        return { imported: 0, errors: [message] };
      }
    });
  }

  /**
   * Wipe all task data from the database
   */
  public async wipeDatabase(): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      
      try {
        // Check if task data directory exists
        const { exists } = window.Module.FS.analyzePath(TASK_DATA_DIR);
        if (!exists) {
          console.warn('[TaskService] Task data directory does not exist');
          return;
        }
        
        // List all files in the task directory
        const files = window.Module.FS.readdir(TASK_DATA_DIR);
        
        // Delete taskchampion.sqlite3* files (the main database files)
        for (const file of files) {
          if (file.startsWith('taskchampion.sqlite3')) {
            const filePath = `${TASK_DATA_DIR}/${file}`;
            try {
              const stat = window.Module.FS.stat(filePath);
              // Check if it's a file (not a directory)
              // In Emscripten, mode & 0170000 === 0100000 means regular file
              const isFile = (stat.mode & 0o170000) === 0o100000;
              if (isFile) {
                console.log(`[TaskService] Deleting ${filePath}`);
                window.Module.FS.unlink(filePath);
              }
            } catch (e) {
              console.warn(`Could not delete ${filePath}:`, e);
            }
          }
        }
        
        // Sync to persist the changes
        await this.syncFilesystem();
        
        this.printToTerminal('Database wiped successfully\r\n');
        this.printToTerminal(SHELL_PROMPT_CRLF);
      } catch (error) {
        console.error('[TaskService] Wipe database failed:', error);
        throw error;
      }
    });
  }
}

export const taskService = TaskService.getInstance();