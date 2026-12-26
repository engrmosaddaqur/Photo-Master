import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

export interface CanvasErrorBoundaryProps {
  /** Human-readable section label displayed if an unexpected error occurs. */
  label?: string;
  /** Optional compact inline fallback suitable for canvas panels or modal shells. */
  compact?: boolean;
  /** Optional callback triggered when the user clicks "Recover View". */
  onRecover?: () => void;
  children: React.ReactNode;
}

interface CanvasErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

/**
 * Class-based React ErrorBoundary protecting high-risk GPU/WebGL/canvas/modal
 * subtrees so an unexpected rendering error can be recovered without losing the
 * active document state held in EditorProvider.
 */
export class CanvasErrorBoundary extends React.Component<
  CanvasErrorBoundaryProps,
  CanvasErrorBoundaryState
> {
  constructor(props: CanvasErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      errorMessage: '',
    };
  }

  static getDerivedStateFromError(error: Error): CanvasErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo): void {
    // Keep lightweight console diagnostic without crashing the app shell
    if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error(
        `[PHOTO MASTER ErrorBoundary] ${this.props.label || 'Workspace'} error:`,
        error,
        errorInfo.componentStack
      );
    }
  }

  private handleRecover = (): void => {
    this.setState({ hasError: false, errorMessage: '' });
    this.props.onRecover?.();
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const label = this.props.label || 'Canvas View';

    return (
      <div
        role="alert"
        data-testid="canvas-error-boundary"
        className={
          this.props.compact
            ? 'flex flex-col items-center justify-center gap-3 p-5 rounded-xl bg-zinc-900/95 border border-amber-500/30 text-zinc-100 text-center max-w-md mx-auto my-4 shadow-xl'
            : 'fixed inset-0 z-[70] flex items-center justify-center p-6 bg-zinc-950/90 backdrop-blur-sm text-zinc-100'
        }
      >
        <div
          className={
            this.props.compact
              ? 'flex flex-col items-center gap-2.5'
              : 'w-full max-w-md rounded-2xl bg-zinc-900 border border-zinc-800 shadow-2xl p-6 flex flex-col items-center text-center gap-3'
          }
        >
          <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-zinc-100">
              {label} paused safely
            </h3>
            <p className="text-xs text-zinc-400 mt-1">
              Your open document and layer history are safe in memory.
            </p>
            {this.state.errorMessage && (
              <p className="text-[11px] font-mono text-amber-300/90 bg-zinc-950/80 border border-zinc-800 rounded-lg px-3 py-1.5 mt-2.5 break-words max-h-20 overflow-y-auto">
                {this.state.errorMessage}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={this.handleRecover}
            className="mt-1 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-zinc-950 text-xs font-semibold transition-colors shadow-sm cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Recover View
          </button>
        </div>
      </div>
    );
  }
}
