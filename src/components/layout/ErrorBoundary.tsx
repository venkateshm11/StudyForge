import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { Button } from '../ui/Primitives';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, message: error.message || 'An unexpected error occurred.' };
  }

  componentDidCatch(error: Error) {
    console.error('STUDYFORGE ErrorBoundary:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#191B20] text-[#F3F0E9] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-[#292D33] border border-[#454A54] rounded-[6px] p-6">
            <div className="flex items-center gap-2.5 text-[#D9A65B] mb-3">
              <AlertTriangle className="h-5 w-5" />
              <h1 className="text-lg font-semibold">Application Error</h1>
            </div>
            <p className="text-sm text-[#A7A9AF] mb-4">{this.state.message}</p>
            <Button
              variant="primary"
              onClick={() => window.location.reload()}
            >
              <RotateCcw className="h-4 w-4" />
              Reload STUDYFORGE
            </Button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
