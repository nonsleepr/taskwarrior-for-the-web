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

  /**
   * Add standard rc overrides to disable colors and confirmations
   */
  private addRcOverrides(cmd: string): string {
    // Only add overrides to 'task' commands
    if (!cmd.trim().startsWith('task')) {
      return cmd;
    }
    
    // Add rc.color=off and rc.confirmation=off after 'task'
    return cmd.replace(/^task\s+/, 'task rc.color=off rc.confirmation=off ');
  }

  private async executeWithTerminalOutput(cmd: string): Promise<void> {
    const cmdWithOverrides = this.addRcOverrides(cmd);
    this.printToTerminal(`${cmdWithOverrides}\r\n`);
    await window.Module.executeCommand(cmdWithOverrides);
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

        // Build command with rc overrides
        const cmd = filter ? `task ${filter} export` : 'task export';
        const cmdWithOverrides = this.addRcOverrides(cmd);
        const output = await window.Module.executeCommandForOutput(cmdWithOverrides);
        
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
      
      await this.executeWithTerminalOutput(cmd);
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

  /**
   * Set recurrence pattern for a task
   * Note: Recurring tasks require a due date to be set
   * @param uuid Task UUID
   * @param recur Recurrence pattern (e.g., 'daily', 'weekly', 'monthly', '2weeks')
   */
  public async setRecurrence(uuid: string, recur: string | undefined): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify recur:${recur || ''}`;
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
      const cmd = `task ${uuid} delete`;
      await this.executeWithTerminalOutput(cmd);
    });
  }

  /**
   * Create a new task
   * @param options Task creation options
   * @returns The UUID of the created task, or null if creation failed
   */
  public async createTask(options: {
    description: string;
    project?: string;
    tags?: string[];
    priority?: 'H' | 'M' | 'L';
    due?: string;
    scheduled?: string;
    recur?: string;
  }): Promise<string | null> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      
      // Build the command with proper escaping
      const parts: string[] = ['task', 'add'];
      
      // Add description (required) - escape single quotes
      const safeDesc = options.description.replace(/'/g, "'\\''");
      parts.push(`'${safeDesc}'`);
      
      // Add optional attributes
      if (options.project) {
        parts.push(`project:${options.project}`);
      }
      
      if (options.tags && options.tags.length > 0) {
        for (const tag of options.tags) {
          parts.push(`+${tag}`);
        }
      }
      
      if (options.priority) {
        parts.push(`priority:${options.priority}`);
      }
      
      if (options.due) {
        parts.push(`due:${options.due}`);
      }
      
      if (options.scheduled) {
        parts.push(`scheduled:${options.scheduled}`);
      }
      
      if (options.recur) {
        parts.push(`recur:${options.recur}`);
      }
      
      const cmd = parts.join(' ');
      const cmdWithOverrides = this.addRcOverrides(cmd);
      
      this.printToTerminal(`${cmdWithOverrides}\r\n`);
      const output = await window.Module.executeCommandForOutput(cmdWithOverrides);
      this.printToTerminal(`${output}\r\n`);
      this.printToTerminal(SHELL_PROMPT_CRLF);
      await this.syncFilesystem();
      
      // Try to extract UUID from output
      // Taskwarrior outputs something like "Created task 1." or includes UUID
      const uuidMatch = output.match(/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i);
      if (uuidMatch) {
        return uuidMatch[1];
      }
      
      // If no UUID in output, try to get it from the most recent task
      // This is a fallback - ideally we'd parse it from the output
      return null;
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
   * Remove a dependency from a task
   * @param uuid Task UUID
   * @param dependsOnUuid UUID of the dependency to remove
   */
  public async removeDependency(uuid: string, dependsOnUuid: string): Promise<void> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = `task ${uuid} modify depends:-${dependsOnUuid}`;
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
   * Check if undo is available
   * Note: We always return true and let Taskwarrior handle the "nothing to undo" case.
   * This is simpler and more reliable than trying to detect undo availability,
   * especially with TaskChampion (SQLite backend) where undo data is internal.
   * @returns true (undo button always enabled)
   */
  public async canUndo(): Promise<boolean> {
    // Always return true - let taskwarrior handle "nothing to undo" gracefully
    return Promise.resolve(true);
  }

  /**
   * Undo the last taskwarrior operation
   * @returns Object with success flag and message
   */
  public async undo(): Promise<{ success: boolean; message: string }> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      
      const cmd = this.addRcOverrides('task undo');
      this.printToTerminal(`${cmd}\r\n`);
      
      try {
        const output = await window.Module.executeCommandForOutput(cmd);
        this.printToTerminal(`${output}\r\n`);
        this.printToTerminal(SHELL_PROMPT_CRLF);
        await this.syncFilesystem();
        
        // Parse output to determine success
        const lowerOutput = output.toLowerCase();
        
        // Check for "nothing to undo" patterns
        if (lowerOutput.includes('no operations to undo') || 
            lowerOutput.includes('nothing to undo') ||
            lowerOutput.includes('no undo transactions') ||
            lowerOutput.includes('no modifications') ||
            output.trim() === '') {
          return { success: false, message: 'No operations to undo' };
        }
        
        // Check for successful undo patterns
        if (lowerOutput.includes('modified') || 
            lowerOutput.includes('undo completed') ||
            lowerOutput.includes('changes reverted') ||
            lowerOutput.includes('deleted') ||
            lowerOutput.includes('added') ||
            lowerOutput.includes('reverted')) {
          return { success: true, message: 'Undo successful' };
        }
        
        // If output exists but doesn't match patterns, assume success
        // (Taskwarrior may have a different output format)
        if (output.trim().length > 0) {
          return { success: true, message: output.trim() };
        }
        
        // Empty output - assume nothing to undo
        return { success: false, message: 'No operations to undo' };
      } catch (error: any) {
        // ExitStatus errors with code 1 often mean "nothing to undo"
        if (error.name === 'ExitStatus' && error.status === 1) {
          return { success: false, message: 'No operations to undo' };
        }
        throw error;
      }
    });
  }

  /**
   * Export all tasks as JSON string
   */
  public async exportTasks(): Promise<string> {
    return this.enqueue(async () => {
      await this.waitForInitialization();
      const cmd = this.addRcOverrides('task export');
      const output = await window.Module.executeCommandForOutput(cmd);
      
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
        
        // Import using taskwarrior and capture output (with rc overrides)
        const cmd = this.addRcOverrides(`task import ${tempFile}`);
        this.printToTerminal(`${cmd}\r\n`);
        const output = await window.Module.executeCommandForOutput(cmd);
        this.printToTerminal(`${output}\r\n`);
        this.printToTerminal(SHELL_PROMPT_CRLF);
        await this.syncFilesystem();
        
        // Clean up temp file
        try {
          window.Module.FS.unlink(tempFile);
        } catch (e) {
          console.warn('Could not clean up temp file:', e);
        }
        
         // Parse import output for success/error messages
         const errors: string[] = [];
         const lines = output.split('\n');
         let importedCount = 0;
         
         for (const line of lines) {
           const trimmed = line.trim();
           
           // Skip empty lines
           if (!trimmed) continue;
           
           // Check for error patterns in output (case-insensitive)
           const lowerLine = trimmed.toLowerCase();
           const isError = 
             lowerLine.includes('error') || 
             lowerLine.includes('invalid') ||
             lowerLine.includes('failed') ||
             lowerLine.includes('warning') ||
             lowerLine.includes('not valid') ||
             lowerLine.includes('not a valid') ||
             lowerLine.includes('must have') ||
             lowerLine.includes('required') ||
             lowerLine.includes('missing');
           
           if (isError) {
             // Filter out common non-error lines
             if (!lowerLine.startsWith('importing ') && 
                 !lowerLine.includes('modified ') &&
                 !trimmed.match(/^\s*(add|modify|delete)\s+[0-9a-f-]+/)) {
               errors.push(trimmed);
             }
           }
           
           // Try to parse the number of imported tasks from output
           // Taskwarrior outputs lines like " add UUID description"
           if (trimmed.match(/^\s*add\s+[0-9a-f-]{36}/)) {
             importedCount++;
           }
         }
         
         // Log output for debugging
         console.log('[TaskService] Import output:', output);
         console.log('[TaskService] Detected errors:', errors);
         console.log('[TaskService] Imported count:', importedCount);
         
         return { imported: importedCount, errors };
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