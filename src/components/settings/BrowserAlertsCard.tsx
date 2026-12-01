import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { crmApi } from '../../services/api';
import { disableWebPush, enableWebPush, webPushProblem, webPushState, type WebPushState } from '../../utils/webPush';

/**
 * CRM 3.63.4 — "My browser alerts". Turns FCM browser alerts on or off for the signed-in user in THIS browser.
 * CRM 3.64.6: shown on My Alerts (every staff user), no longer in Settings → Integrations (admins only).
 */
const MESSAGES: Record<WebPushState, string> = {
  on: 'Browser alerts are on for this browser. CRM alerts pop up on this computer, even when the CRM tab is closed.',
  off: 'Browser alerts are off for this browser. Turn them on to get CRM alerts on this computer.',
  blocked: 'Notifications are blocked for this site. Click the icon left of the address bar → Site settings → Notifications → Allow, then reload.',
  unavailable: 'Not set up yet: save the Firebase web app config and the Web Push (VAPID) key in the panel below.',
  unsupported: 'This browser cannot get alerts here. Use Chrome, Edge, Firefox or Safari on HTTPS (or localhost), not a private window.',
  unregistered: 'Not registered: the server has no device for this browser and registering again did not work. Click Turn on again.',
};

export const BrowserAlertsCard: React.FC = () => {
  const { user } = useAuth();
  const userId = String(user?.userId || '').trim();
  const [state, setState] = useState<WebPushState | 'loading'>('loading');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState('');

  useEffect(() => {
    if (!userId) return;
    void webPushState(userId)
      .then((s) => {
        setState(s);
        // CRM 3.64.8: a failed refresh on page load is shown, not hidden.
        const problem = webPushProblem();
        if (problem && s !== 'off') setError(`Browser alerts could not be refreshed: ${problem}`);
      })
      .catch(() => setState('unsupported'));
  }, [userId]);

  const sendTest = async () => {
    setTesting(true);
    setTestResult('');
    try {
      const res = await crmApi.sendTestPush();
      setTestResult(res.data?.message || 'Test sent.');
    } catch (err: unknown) {
      setTestResult(err instanceof Error && err.message ? err.message : 'The test could not be sent.');
    } finally {
      setTesting(false);
    }
  };

  const toggle = async () => {
    setBusy(true);
    setError('');
    try {
      setState(state === 'on' ? await disableWebPush() : await enableWebPush(userId));
      setTestResult('');
    } catch (err: unknown) {
      setError(err instanceof Error && err.message ? err.message : 'Browser alerts could not be turned on.');
    } finally {
      setBusy(false);
    }
  };

  const canToggle = state === 'on' || state === 'off' || state === 'unregistered';
  return (
    <section className="rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900" data-testid="browser-alerts-card">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="m-0 text-sm font-bold text-zinc-950 dark:text-zinc-50">My browser alerts</h3>
          <p className="mb-0 mt-1 text-xs leading-relaxed text-zinc-500">
            {state === 'loading' ? 'Checking this browser…' : MESSAGES[state]}
          </p>
          {error ? <p className="mb-0 mt-1 text-xs text-red-700">{error}</p> : null}
          {testResult ? <p className="mb-0 mt-1 text-xs font-medium text-zinc-700 dark:text-zinc-200" data-testid="browser-alerts-test-result">{testResult}</p> : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
        {state === 'on' ? (
          <button
            type="button"
            disabled={testing}
            onClick={() => void sendTest()}
            className="shrink-0 cursor-pointer rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100"
            data-testid="browser-alerts-test"
          >
            {testing ? 'Sending…' : 'Send test'}
          </button>
        ) : null}
        {canToggle ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void toggle()}
            className={`shrink-0 cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50 ${
              state === 'on'
                ? 'border border-zinc-300 bg-white text-zinc-800 hover:bg-zinc-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100'
                : 'border-0 bg-zinc-950 text-white hover:bg-zinc-800 dark:bg-white dark:text-zinc-950'
            }`}
          >
            {busy ? 'Please wait…' : state === 'on' ? 'Turn off' : state === 'unregistered' ? 'Turn on again' : 'Turn on'}
          </button>
        ) : null}
        </div>
      </div>
    </section>
  );
};

export default BrowserAlertsCard;
