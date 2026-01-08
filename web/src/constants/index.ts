/**
 * Application-wide constants
 */

// Terminal/Shell
export const SHELL_PROMPT = '\x1b[32m$\x1b[0m ';
export const SHELL_PROMPT_CRLF = '\r\n\x1b[32m$\x1b[0m ';

// File paths
export const TASKRC_PATH = '/home/web_user/.taskrc';
export const HOME_PATH = '/home/web_user';
export const TASK_DATA_DIR = '/home/web_user/.task';

// Exit codes
export const SIGINT_EXIT_CODE = 130;

// Date formats
export const TASKWARRIOR_DATE_REGEX = /^\d{8}T\d{6}Z$/;
export const TASKWARRIOR_DATE_FORMAT_REGEX = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/;
