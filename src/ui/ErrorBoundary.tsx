// Without this, one error while drawing a screen leaves the whole window blank.
// It shows the error instead, so it can be reported and the app keeps working.

import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode; label: string; onClose?: () => void };
type State = { error: Error | null };

export class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(`[kairos] ${this.props.label} crashed`, error, info.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="crash" role="alert">
        <h2>{this.props.label} hit an error</h2>
        <p>{error.message}</p>
        <pre>{(error.stack ?? "").split("\n").slice(0, 6).join("\n")}</pre>
        <div className="hero-actions">
          <button className="btn primary" onClick={() => this.setState({ error: null })}>
            Try again
          </button>
          {this.props.onClose && (
            <button className="btn" onClick={() => { this.setState({ error: null }); this.props.onClose!(); }}>
              Close
            </button>
          )}
        </div>
      </div>
    );
  }
}
