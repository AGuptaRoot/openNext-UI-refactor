import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';

/**
 * CRM 3.83.0 — the guided tours download only when one is needed, not with every CRM start.
 *
 * The tours are loaded when:
 *  - the page being opened has a tour this browser has not seen yet (first visit: the tour starts by itself),
 *  - a tour is in progress (it continues on the next page), or
 *  - something starts / resumes / skips a tour (tour bar, "Restart tour" buttons) — that event is replayed once
 *    the tours are ready, so nothing is lost.
 * Same browser storage keys as the tours themselves (tours/*TourState.js, tours/storage.js).
 */

const AllTours = lazy(() => import('../tours/AllTours'));

/** Pages with a tour (first path segment). */
const TOUR_MODULES = new Set([
  'dashboard', 'leads', 'clients', 'contacts', 'projects', 'tasks', 'time-logs', 'quotations', 'invoices',
  'expenses', 'data-quality', 'sales-orders', 'samples', 'opportunities', 'tickets', 'customer-success',
  'marketing', 'audit', 'settings', 'reports', 'analytics-ai',
]);

/** Every event a tour listens to (from tours/*Tour.tsx). */
const TOUR_EVENTS = [
  'crm-audit-tour-jump',
  'crm-audit-tour-restart',
  'crm-audit-tour-resume',
  'crm-audit-tour-skip',
  'crm-clients-tour-jump',
  'crm-clients-tour-restart',
  'crm-clients-tour-resume',
  'crm-clients-tour-skip',
  'crm-contacts-tour-jump',
  'crm-contacts-tour-restart',
  'crm-contacts-tour-resume',
  'crm-contacts-tour-skip',
  'crm-customer-success-tour-jump',
  'crm-customer-success-tour-restart',
  'crm-customer-success-tour-resume',
  'crm-customer-success-tour-skip',
  'crm-dashboard-tour-restart',
  'crm-data-quality-tour-jump',
  'crm-data-quality-tour-restart',
  'crm-data-quality-tour-resume',
  'crm-data-quality-tour-skip',
  'crm-expenses-tour-jump',
  'crm-expenses-tour-restart',
  'crm-expenses-tour-resume',
  'crm-expenses-tour-skip',
  'crm-invoices-tour-jump',
  'crm-invoices-tour-restart',
  'crm-invoices-tour-resume',
  'crm-invoices-tour-skip',
  'crm-leads-tour-jump',
  'crm-leads-tour-restart',
  'crm-leads-tour-resume',
  'crm-leads-tour-skip',
  'crm-leads-tour-stop',
  'crm-marketing-tour-jump',
  'crm-marketing-tour-restart',
  'crm-marketing-tour-resume',
  'crm-marketing-tour-skip',
  'crm-module-tour-skip',
  'crm-module-tour-stop',
  'crm-opportunities-tour-jump',
  'crm-opportunities-tour-restart',
  'crm-opportunities-tour-resume',
  'crm-opportunities-tour-skip',
  'crm-projects-tour-jump',
  'crm-projects-tour-restart',
  'crm-projects-tour-resume',
  'crm-projects-tour-skip',
  'crm-quotations-tour-jump',
  'crm-quotations-tour-restart',
  'crm-quotations-tour-resume',
  'crm-quotations-tour-skip',
  'crm-reports-tour-restart',
  'crm-sales-orders-tour-jump',
  'crm-sales-orders-tour-restart',
  'crm-sales-orders-tour-resume',
  'crm-sales-orders-tour-skip',
  'crm-samples-tour-jump',
  'crm-samples-tour-restart',
  'crm-samples-tour-resume',
  'crm-samples-tour-skip',
  'crm-settings-tour-jump',
  'crm-settings-tour-restart',
  'crm-settings-tour-resume',
  'crm-settings-tour-skip',
  'crm-tasks-tour-jump',
  'crm-tasks-tour-restart',
  'crm-tasks-tour-resume',
  'crm-tasks-tour-skip',
  'crm-tickets-tour-jump',
  'crm-tickets-tour-restart',
  'crm-tickets-tour-resume',
  'crm-tickets-tour-skip',
  'crm-time-logs-tour-jump',
  'crm-time-logs-tour-restart',
  'crm-time-logs-tour-resume',
  'crm-time-logs-tour-skip',
  'crm-tour-navigate',
  'crm-tour-state',
];

const SEEN_PREFIX = 'crm-tour-seen:v1:';
const PROGRESS_KEY = /^crm-[a-z-]+-tour-progress:v1$/;

function tourInProgress(): boolean {
  try {
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i) || '';
      if (!PROGRESS_KEY.test(key)) continue;
      const value = JSON.parse(sessionStorage.getItem(key) || 'null');
      if (value && value.active) return true;
    }
  } catch {
    /* storage blocked: rely on the events */
  }
  return false;
}

function pageTourUnseen(pathname: string): boolean {
  const moduleId = String(pathname || '').replace(/^\/+/, '').split('/')[0] || 'dashboard';
  if (!TOUR_MODULES.has(moduleId)) return false;
  try {
    return localStorage.getItem(SEEN_PREFIX + moduleId) !== '1';
  } catch {
    return false;
  }
}

export const TourHost: React.FC = () => {
  const location = useLocation();
  const [load, setLoad] = useState(false);
  const queued = useRef<CustomEvent[]>([]);

  useEffect(() => {
    if (load) return;
    if (tourInProgress() || pageTourUnseen(location.pathname)) setLoad(true);
  }, [load, location.pathname]);

  useEffect(() => {
    if (load) return undefined;
    const onEvent = (event: Event) => {
      if (event.type !== 'crm-tour-state') {
        queued.current.push(new CustomEvent(event.type, { detail: (event as CustomEvent).detail }));
        setLoad(true);
      } else if (tourInProgress()) {
        setLoad(true);
      }
    };
    TOUR_EVENTS.forEach((name) => window.addEventListener(name, onEvent));
    return () => TOUR_EVENTS.forEach((name) => window.removeEventListener(name, onEvent));
  }, [load]);

  const replay = useCallback(() => {
    const events = queued.current.splice(0);
    if (!events.length) return;
    window.setTimeout(() => events.forEach((event) => window.dispatchEvent(event)), 0);
  }, []);

  if (!load) return null;
  return (
    <Suspense fallback={null}>
      <AllTours onReady={replay} />
    </Suspense>
  );
};

export default TourHost;
