import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { crmApi } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import type { CrmNotification, CrmPushPreferenceType } from '../../types/notifications';
import { BrowserAlertsCard } from '../../components/settings/BrowserAlertsCard';

/**
 * CRM 3.64.6 — My Alerts (every staff user; 3.64.12: not in the sidebar, opened from the bell → "See all alerts"): the signed-in user's alerts list (GET /notifications,
 * newest 30), "My browser alerts" (moved here from Settings → Integrations, which only admins can open) and
 * which alert types pop up on my phones / browsers (GET / PUT /devices/preferences).
 */
function when(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

const card = 'rounded-xl border border-zinc-200 bg-white p-5 dark:border-zinc-800 dark:bg-zinc-900';
const smallBtn =
  'cursor-pointer rounded-md border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50 dark:border-zinc-600 dark:bg-zinc-800 dark:text-zinc-100';

export const AlertsPage: React.FC = () => {
  const navigate = useNavigate();
  const { isClient } = useAuth();
  const [items, setItems] = useState<CrmNotification[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [types, setTypes] = useState<CrmPushPreferenceType[] | null>(null);
  const [typesError, setTypesError] = useState('');
  const [saving, setSaving] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await crmApi.getNotifications();
      setItems(res.data?.items || []);
      setUnread(Number(res.data?.unread) || 0);
    } catch (err: unknown) {
      setError(err instanceof Error && err.message ? err.message : 'Alerts could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isClient) return;
    void load();
    crmApi
      .getPushPreferences()
      .then((res) => setTypes(res.data?.types || []))
      .catch((err: unknown) => setTypesError(err instanceof Error && err.message ? err.message : 'Could not load the alert types.'));
  }, [isClient, load]);

  if (isClient) {
    return <p className="p-6 text-sm text-zinc-600">My Alerts is for the team.</p>;
  }

  const markRead = async (item: CrmNotification) => {
    if (item.read) return;
    setItems((list) => list.map((n) => (n.id === item.id ? { ...n, read: true } : n)));
    setUnread((n) => Math.max(0, n - 1));
    await crmApi.markNotificationRead(item.id).catch(() => undefined);
  };

  const readAll = async () => {
    setItems((list) => list.map((n) => ({ ...n, read: true })));
    setUnread(0);
    await crmApi.markAllNotificationsRead().catch(() => undefined);
  };

  const toggleType = async (type: string, enabled: boolean) => {
    if (!types) return;
    const next = types.map((t) => (t.type === type ? { ...t, enabled } : t));
    setTypes(next);
    setSaving(type);
    setTypesError('');
    try {
      const res = await crmApi.setPushPreferences(next.map((t) => ({ type: t.type, enabled: t.enabled })));
      setTypes(res.data?.types || next);
    } catch (err: unknown) {
      setTypes(types);
      setTypesError(err instanceof Error && err.message ? err.message : 'The change was not saved.');
    } finally {
      setSaving('');
    }
  };

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5" data-testid="alerts-page">
      <div>
        <h1 className="m-0 text-xl font-bold text-zinc-950 dark:text-zinc-50">My Alerts</h1>
        <p className="m-0 mt-1 text-sm text-zinc-500">Your CRM alerts (timer reminders, follow-ups, payments…) and where they pop up.</p>
      </div>

      <BrowserAlertsCard />

      <section className={card} data-testid="alerts-list">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="m-0 text-sm font-bold text-zinc-950 dark:text-zinc-50">
            Alerts{unread ? <span className="ml-2 rounded-full bg-red-600 px-2 py-0.5 text-[10px] font-bold text-white">{unread} new</span> : null}
          </h2>
          <div className="flex items-center gap-2">
            <button type="button" className={smallBtn} onClick={() => void load()}>
              Refresh
            </button>
            {unread ? (
              <button type="button" className={smallBtn} onClick={() => void readAll()}>
                Mark all read
              </button>
            ) : null}
          </div>
        </div>
        {loading ? (
          <p className="m-0 text-xs text-zinc-500">Loading…</p>
        ) : error ? (
          <p className="m-0 text-xs text-red-700">{error}</p>
        ) : items.length ? (
          <ul className="m-0 flex list-none flex-col gap-2 p-0">
            {items.map((item) => (
              <li
                key={item.id}
                className={`rounded-lg border px-4 py-3 ${item.read ? 'border-zinc-200 dark:border-zinc-800' : 'border-blue-200 bg-blue-50/60 dark:border-blue-900 dark:bg-blue-950/30'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold text-zinc-950 dark:text-zinc-50">{item.title}</span>
                  <span className="shrink-0 text-[10px] text-zinc-500">{when(item.createdAt)}</span>
                </div>
                {item.message ? <p className="m-0 mt-1 text-xs text-zinc-700 dark:text-zinc-300">{item.message}</p> : null}
                <div className="mt-2 flex items-center gap-3">
                  {item.link ? (
                    <button
                      type="button"
                      className={smallBtn}
                      onClick={() => {
                        void markRead(item);
                        navigate(item.link);
                      }}
                    >
                      {item.linkLabel || 'Open'}
                    </button>
                  ) : null}
                  {!item.read ? (
                    <button type="button" onClick={() => void markRead(item)} className="cursor-pointer border-0 bg-transparent text-[11px] text-zinc-500 hover:underline">
                      Mark read
                    </button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <p className="m-0 py-4 text-center text-xs text-zinc-500">No alerts yet.</p>
        )}
      </section>

      <section className={card} data-testid="alerts-types">
        <h2 className="m-0 text-sm font-bold text-zinc-950 dark:text-zinc-50">Pop-up alerts on my phones and browsers</h2>
        <p className="m-0 mt-1 text-xs text-zinc-500">Switch off the types you do not want to pop up. They still appear in the list above.</p>
        {typesError ? <p className="m-0 mt-2 text-xs text-red-700">{typesError}</p> : null}
        {types ? (
          <ul className="m-0 mt-3 flex list-none flex-col gap-2 p-0">
            {types.map((t) => (
              <li key={t.type} className="flex items-center justify-between gap-3">
                <label className="flex cursor-pointer items-center gap-2 text-xs text-zinc-800 dark:text-zinc-200">
                  <input type="checkbox" checked={t.enabled} disabled={saving === t.type} onChange={(e) => void toggleType(t.type, e.target.checked)} />
                  {t.label}
                </label>
              </li>
            ))}
          </ul>
        ) : !typesError ? (
          <p className="m-0 mt-2 text-xs text-zinc-500">Loading…</p>
        ) : null}
      </section>
    </div>
  );
};

export default AlertsPage;
