import { Component, type ErrorInfo, type ReactNode } from "react";

type Props = { children: ReactNode };
type State = { hasError: boolean };

/**
 * Last line of defence: if any page throws while rendering, show a friendly
 * message with a reload button instead of a blank white screen.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(): State {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Unhandled UI error", error, info.componentStack);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen items-center justify-center bg-background-light px-6">
        <div className="max-w-md text-center">
          <p className="text-xs font-medium uppercase tracking-[0.24em] text-muted">Uphar Shop</p>
          <h1 className="mt-3 text-[1.5rem] font-bold leading-[1.3] text-primary">Something went wrong.</h1>
          <p className="mt-4 text-sm leading-7 text-muted">
            Please reload the page. If the problem continues, call the store and we will help you place your order.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-sm bg-accent px-6 py-3 text-xs font-semibold uppercase tracking-[0.2em] text-ivory"
            >
              Reload page
            </button>
            <a href="/" className="text-xs font-semibold uppercase tracking-[0.2em] text-primary underline">
              Go to home
            </a>
          </div>
        </div>
      </div>
    );
  }
}
