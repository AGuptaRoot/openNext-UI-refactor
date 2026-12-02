import React, { Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import { isChunkLoadError } from '../../utils/lazyPage';

/**
 * CRM 3.83.0 — wraps the routes:
 *  - while a page's file downloads (first open only), a small "Loading…" shows;
 *  - if the file cannot be loaded because a new CRM version was released meanwhile, "Reload" is offered;
 *  - any other page error shows a message instead of an empty screen.
 * The guard resets on every navigation, so one failing page never blocks the others.
 */

export const PageLoading: React.FC = () => (
  <div className="flex items-center justify-center py-24" role="status" aria-live="polite">
    <span className="h-5 w-5 animate-spin rounded-full border-2 border-zinc-300 border-t-zinc-900" aria-hidden="true" />
    <span className="ml-3 text-sm text-zinc-500">Loading…</span>
  </div>
);

interface GuardState {
  error: unknown;
}

class PageErrorGuard extends React.Component<{ children: React.ReactNode }, GuardState> {
  state: GuardState = { error: null };

  static getDerivedStateFromError(error: unknown): GuardState {
    return { error };
  }

  componentDidCatch(error: unknown): void {
    // No personal data: only the kind of failure.
    console.error('[openext-crm] page failed to render:', error instanceof Error ? error.name : 'Error');
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const newVersion = isChunkLoadError(error);
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-6 py-20 text-center">
        <h2 className="m-0 text-lg font-bold text-zinc-950">
          {newVersion ? 'A new version of the CRM is available' : 'This page could not be shown'}
        </h2>
        <p className="m-0 mt-2 text-sm text-zinc-500">
          {newVersion
            ? 'The CRM was updated while this tab was open. Reload to load the new version.'
            : 'Something went wrong while opening this page. Reload to try again.'}
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-5 inline-flex h-9 cursor-pointer items-center rounded-lg border-0 bg-zinc-950 px-4 text-xs font-semibold text-white hover:bg-zinc-800"
        >
          Reload
        </button>
      </div>
    );
  }
}

export const RouteBoundary: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  return (
    <PageErrorGuard key={location.pathname}>
      <Suspense fallback={<PageLoading />}>{children}</Suspense>
    </PageErrorGuard>
  );
};

export default RouteBoundary;
