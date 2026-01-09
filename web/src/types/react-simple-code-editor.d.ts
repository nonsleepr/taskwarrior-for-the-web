/**
 * Type definitions for react-simple-code-editor
 * Custom type declarations created for Taskwarrior Web project
 * Based on react-simple-code-editor v0.14.1
 */

declare module 'react-simple-code-editor' {
  import * as React from 'react';

  export interface EditorProps {
    /**
     * Current value of the editor
     */
    value: string;

    /**
     * Callback when the value changes
     */
    onValueChange: (value: string) => void;

    /**
     * Function to highlight the code
     * Should return a React element with syntax highlighting
     */
    highlight: (code: string) => React.ReactNode;

    /**
     * Padding inside the editor
     * @default 0
     */
    padding?: number | string;

    /**
     * Tab size in spaces
     * @default 2
     */
    tabSize?: number;

    /**
     * Whether to insert spaces when tab is pressed
     * @default true
     */
    insertSpaces?: boolean;

    /**
     * Whether to ignore tab key and blur editor instead
     * @default false
     */
    ignoreTabKey?: boolean;

    /**
     * Whether the editor is disabled
     * @default false
     */
    disabled?: boolean;

    /**
     * Custom styles for the editor
     */
    style?: React.CSSProperties;

    /**
     * Custom styles for the textarea
     */
    textareaStyle?: React.CSSProperties;

    /**
     * Custom styles for the pre element (highlighting container)
     */
    preStyle?: React.CSSProperties;

    /**
     * CSS class name for the editor container
     */
    className?: string;

    /**
     * CSS class name for the textarea
     */
    textareaClassName?: string;

    /**
     * CSS class name for the pre element (highlighting container)
     */
    preClassName?: string;

    /**
     * Callback when the editor is focused
     */
    onFocus?: (event: React.FocusEvent<HTMLTextAreaElement>) => void;

    /**
     * Callback when the editor is blurred
     */
    onBlur?: (event: React.FocusEvent<HTMLTextAreaElement>) => void;

    /**
     * Callback for key down events
     */
    onKeyDown?: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;

    /**
     * Callback for key up events
     */
    onKeyUp?: (event: React.KeyboardEvent<HTMLTextAreaElement>) => void;

    /**
     * ARIA label for the textarea
     */
    'aria-label'?: string;

    /**
     * Auto-capitalize setting for mobile keyboards
     */
    autoCapitalize?: string;

    /**
     * Auto-complete setting
     */
    autoComplete?: string;

    /**
     * Auto-correct setting for mobile keyboards
     */
    autoCorrect?: string;

    /**
     * Spell-check setting
     */
    spellCheck?: boolean;
  }

  export default class Editor extends React.Component<EditorProps> {}
}
