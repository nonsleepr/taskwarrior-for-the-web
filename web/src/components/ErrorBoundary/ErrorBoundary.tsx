import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  onError?: (error: Error, errorInfo: ErrorInfo) => void;
  /** Component name for error logging */
  name?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  errorInfo: ErrorInfo | null;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    const { onError, name } = this.props;
    
    console.error(`[ErrorBoundary${name ? `:${name}` : ''}] Caught error:`, error);
    console.error('Component stack:', errorInfo.componentStack);
    
    this.setState({ errorInfo });
    
    if (onError) {
      onError(error, errorInfo);
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  handleReload = () => {
    window.location.reload();
  };

  render() {
    const { hasError, error, errorInfo } = this.state;
    const { children, fallback, name } = this.props;

    if (hasError) {
      // Custom fallback provided
      if (fallback) {
        return fallback;
      }

      // Default fallback UI
      return (
        <div className="flex flex-col items-center justify-center p-8 bg-card border-2 border-destructive m-4">
          <AlertTriangle className="w-12 h-12 text-destructive mb-4" />
          <h2 className="text-lg font-bold text-destructive uppercase tracking-wide mb-2">
            Something went wrong
          </h2>
          <p className="text-sm text-muted-foreground mb-4 text-center max-w-md">
            {name && <span className="font-mono text-xs">[{name}] </span>}
            An error occurred while rendering this component.
          </p>
          
          {error && (
            <details className="mb-4 w-full max-w-lg">
              <summary className="text-xs text-secondary cursor-pointer hover:text-primary">
                Error details
              </summary>
              <div className="mt-2 p-3 bg-muted border border-border text-xs font-mono overflow-auto max-h-40">
                <p className="text-destructive font-bold">{error.name}: {error.message}</p>
                {errorInfo && (
                  <pre className="mt-2 text-muted-foreground whitespace-pre-wrap">
                    {errorInfo.componentStack}
                  </pre>
                )}
              </div>
            </details>
          )}
          
          <div className="flex gap-2">
            <Button 
              variant="outline" 
              onClick={this.handleReset}
              className="flex items-center gap-2"
            >
              <RefreshCw size={14} />
              Try Again
            </Button>
            <Button 
              variant="destructive" 
              onClick={this.handleReload}
              className="flex items-center gap-2"
            >
              Reload Page
            </Button>
          </div>
        </div>
      );
    }

    return children;
  }
}

/**
 * A simpler inline error boundary for smaller components
 * Shows a minimal error state without the full error details
 */
interface InlineErrorBoundaryState {
  hasError: boolean;
}

export class InlineErrorBoundary extends Component<
  { children: ReactNode; fallbackMessage?: string },
  InlineErrorBoundaryState
> {
  constructor(props: { children: ReactNode; fallbackMessage?: string }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): InlineErrorBoundaryState {
    return { hasError: true };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('[InlineErrorBoundary] Error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="text-xs text-destructive p-2 border border-destructive/50 bg-destructive/10">
          {this.props.fallbackMessage || 'Error loading component'}
        </div>
      );
    }
    return this.props.children;
  }
}
