'use client';

import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class WorkspaceErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected rendering issue occurred.',
    };
  }

  componentDidCatch(error: Error) {
    console.error('[SafarErrorBoundary]', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-[60vh] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-amber-300 dark:border-amber-800/60 bg-white dark:bg-[#121c17] p-6 text-center space-y-4 shadow-card">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h2 className="font-editorial text-xl font-semibold text-ink dark:text-[#edf2ee]">
              Recovering Workspace View
            </h2>
            <p className="text-xs text-ink-500 dark:text-[#8ca397]">
              {this.state.message}
            </p>
            <Button
              type="button"
              onClick={() => {
                this.setState({ hasError: false, message: '' });
                if (typeof window !== 'undefined') window.location.reload();
              }}
              className="gap-2 bg-[#0d5c48] hover:bg-[#094032] text-white text-xs"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Reload Clean Workspace</span>
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
