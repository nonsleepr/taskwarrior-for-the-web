/**
 * Unified error handling utilities for Taskwarrior Web
 * 
 * Provides consistent error handling patterns across the application,
 * particularly for WASM-related errors and Taskwarrior command failures.
 */

/**
 * Error types that can occur in the application
 */
export enum ErrorType {
  /** Taskwarrior command failed with exit status (e.g., Ctrl+C interrupt) */
  EXIT_STATUS = 'ExitStatus',
  
  /** WASM module error */
  WASM_ERROR = 'WasmError',
  
  /** Network/sync error */
  NETWORK_ERROR = 'NetworkError',
  
  /** File system error */
  FS_ERROR = 'FileSystemError',
  
  /** General application error */
  APP_ERROR = 'AppError',
}

/**
 * Standard error interface for the application
 */
export interface AppError {
  type: ErrorType;
  message: string;
  originalError?: any;
  shouldDisplay: boolean;
}

/**
 * Check if an error is an ExitStatus error (typically from Ctrl+C or other interrupts)
 * These errors are generally expected and should not be displayed to users
 */
export function isExitStatusError(error: any): boolean {
  return error && error.name === ErrorType.EXIT_STATUS;
}

/**
 * Handle Taskwarrior-related errors with consistent patterns
 * 
 * @param error - The error object to handle
 * @param fallbackMessage - Message to show if error is not an ExitStatus
 * @returns Error message to display, or null if error should be suppressed
 * 
 * @example
 * ```typescript
 * try {
 *   await taskService.executeCommand('task add New task');
 * } catch (error) {
 *   const errorMsg = handleTaskError(error, 'Failed to create task');
 *   if (errorMsg) {
 *     setError(errorMsg);
 *   }
 * }
 * ```
 */
export function handleTaskError(error: any, fallbackMessage: string): string | null {
  // ExitStatus errors (e.g., Ctrl+C) are expected and should not be displayed
  if (isExitStatusError(error)) {
    console.debug('[handleTaskError] Suppressed ExitStatus error:', error);
    return null;
  }
  
  // Extract meaningful error message
  const message = error?.message || fallbackMessage;
  
  // Log for debugging
  console.error('[handleTaskError]', {
    type: error?.name || 'Unknown',
    message,
    error,
  });
  
  return message;
}

/**
 * Convert a generic error to an AppError with proper categorization
 */
export function toAppError(error: any, fallbackMessage: string = 'An error occurred'): AppError {
  // ExitStatus errors should not be displayed
  if (isExitStatusError(error)) {
    return {
      type: ErrorType.EXIT_STATUS,
      message: error.message || 'Operation interrupted',
      originalError: error,
      shouldDisplay: false,
    };
  }
  
  // Check for specific error types
  let type = ErrorType.APP_ERROR;
  let message = error?.message || fallbackMessage;
  
  if (error?.name?.includes('Wasm') || error?.name?.includes('WASM')) {
    type = ErrorType.WASM_ERROR;
  } else if (error?.name?.includes('Network') || message?.toLowerCase().includes('network')) {
    type = ErrorType.NETWORK_ERROR;
  } else if (error?.name?.includes('FS') || error?.name?.includes('FileSystem')) {
    type = ErrorType.FS_ERROR;
  }
  
  return {
    type,
    message,
    originalError: error,
    shouldDisplay: true,
  };
}

/**
 * Log error with context information for debugging
 */
export function logError(context: string, error: any, additionalInfo?: Record<string, any>): void {
  const appError = toAppError(error);
  
  console.error(`[${context}]`, {
    type: appError.type,
    message: appError.message,
    shouldDisplay: appError.shouldDisplay,
    ...additionalInfo,
    originalError: appError.originalError,
  });
}

/**
 * Try to execute an async operation with unified error handling
 * 
 * @param operation - The async operation to execute
 * @param context - Context string for logging (e.g., component name)
 * @param fallbackMessage - Message to show on error
 * @returns Result of the operation or error
 * 
 * @example
 * ```typescript
 * const result = await tryWithErrorHandling(
 *   () => taskService.getTasks(),
 *   'TaskDashboard',
 *   'Failed to load tasks'
 * );
 * 
 * if (result.success) {
 *   setTasks(result.data);
 * } else if (result.errorMessage) {
 *   setError(result.errorMessage);
 * }
 * ```
 */
export async function tryWithErrorHandling<T>(
  operation: () => Promise<T>,
  context: string,
  fallbackMessage: string
): Promise<{ success: boolean; data?: T; error?: AppError; errorMessage?: string }> {
  try {
    const data = await operation();
    return { success: true, data };
  } catch (error) {
    const appError = toAppError(error, fallbackMessage);
    logError(context, error);
    
    return {
      success: false,
      error: appError,
      errorMessage: appError.shouldDisplay ? appError.message : undefined,
    };
  }
}
