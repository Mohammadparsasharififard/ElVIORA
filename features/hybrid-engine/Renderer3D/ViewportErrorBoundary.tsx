"use client";

import React, { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ViewportErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  onReset?: () => void;
}

interface ViewportErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ViewportErrorBoundary extends Component<
  ViewportErrorBoundaryProps,
  ViewportErrorBoundaryState
> {
  constructor(props: ViewportErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ViewportErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("[ViewportErrorBoundary] Caught 3D viewport rendering error:", error, errorInfo);
  }

  handleRetry = () => {
    this.setState({ hasError: false, error: null });
    this.props.onReset?.();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="flex h-full min-h-[400px] w-full flex-col items-center justify-center p-6 text-center bg-panel/95 border border-red-500/30 rounded-xl shadow-lg">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-400 mb-4">
            <AlertTriangle className="h-6 w-6" />
          </div>
          <h3 className="text-base font-semibold text-foreground">
            3D Viewport Encountered an Error
          </h3>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-muted-foreground">
            {this.state.error?.message || "An unexpected error occurred while initializing or rendering the 3D scene."}
          </p>
          <div className="mt-4 flex gap-3">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={this.handleRetry}
              className="gap-2 text-xs"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Reload 3D Viewport
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
