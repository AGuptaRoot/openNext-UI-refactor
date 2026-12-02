import React, { useMemo } from 'react';
import { HashRouter, MemoryRouter, Routes, Route, Navigate, Link, useLocation } from 'react-router-dom';
import InfoOutlinedIcon from '@mui/icons-material/InfoOutlined';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';

import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider } from '@/context/ThemeContext';
import { CurrencyProvider } from './context/CurrencyContext';
import { TimerProvider } from './context/TimerContext';
import { DialogProvider } from './context/DialogContext';
import { Layout } from './components/Layout';
import { Guarded } from './components/auth/RequirePermission';
import { evaluateRouteAccess } from './utils/routeAccess';
import { useActivityLocationTracker } from './hooks/useActivityLocationTracker';
import { CrmSnackbarHost } from './components/notifications';
import { lazyPage } from './utils/lazyPage';
import { RouteBoundary } from './components/common/RouteBoundary';

// CRM 3.83.0: pages load when their route is first opened (code splitting; see utils/lazyPage.ts).
const DashboardPage = lazyPage(() => import('./pages/dashboard'), 'DashboardPage');
const LeadsPage = lazyPage(() => import('./pages/leads'), 'LeadsPage');
const LeadCreatePage = lazyPage(() => import('./pages/leads'), 'LeadCreatePage');
const LeadDetailPage = lazyPage(() => import('./pages/leads'), 'LeadDetailPage');
const ActivityDetailPage = lazyPage(() => import('./pages/activities'), 'ActivityDetailPage');
const ContactsPage = lazyPage(() => import('./pages/contacts'), 'ContactsPage');
const ContactCreatePage = lazyPage(() => import('./pages/contacts'), 'ContactCreatePage');
const ContactDetailPage = lazyPage(() => import('./pages/contacts'), 'ContactDetailPage');
const ReportsPage = lazyPage(() => import('./pages/reports'), 'ReportsPage');
const ClientsPage = lazyPage(() => import('./pages/clients'), 'ClientsPage');
const ClientCreatePage = lazyPage(() => import('./pages/clients'), 'ClientCreatePage');
const ClientDetailPage = lazyPage(() => import('./pages/clients'), 'ClientDetailPage');
const OpportunitiesPage = lazyPage(() => import('./pages/opportunities'), 'OpportunitiesPage');
const OpportunityCreatePage = lazyPage(() => import('./pages/opportunities'), 'OpportunityCreatePage');
const OpportunityDetailPage = lazyPage(() => import('./pages/opportunities'), 'OpportunityDetailPage');
const ProjectsPage = lazyPage(() => import('./pages/projects'), 'ProjectsPage');
const ProjectCreatePage = lazyPage(() => import('./pages/projects'), 'ProjectCreatePage');
const ProjectEditPage = lazyPage(() => import('./pages/projects'), 'ProjectEditPage');
const ProjectDetailPage = lazyPage(() => import('./pages/projects'), 'ProjectDetailPage');
const TasksPage = lazyPage(() => import('./pages/tasks'), 'TasksPage');
const TaskCreatePage = lazyPage(() => import('./pages/tasks'), 'TaskCreatePage');
const TaskDetailPage = lazyPage(() => import('./pages/tasks'), 'TaskDetailPage');
const EmployeeWorkReportPage = lazyPage(() => import('./pages/tasks'), 'EmployeeWorkReportPage');
const TimeLogsPage = lazyPage(() => import('./pages/time-logs'), 'TimeLogsPage');
const ShiftsPage = lazyPage(() => import('./pages/shifts/ShiftsPage'), 'ShiftsPage');
const AlertsPage = lazyPage(() => import('./pages/alerts/AlertsPage'), 'AlertsPage');
const ExpensesPage = lazyPage(() => import('./pages/expenses'), 'ExpensesPage');
const ExpenseCreatePage = lazyPage(() => import('./pages/expenses'), 'ExpenseCreatePage');
const ExpenseDetailPage = lazyPage(() => import('./pages/expenses'), 'ExpenseDetailPage');
const QuotationsPage = lazyPage(() => import('./pages/quotations'), 'QuotationsPage');
const QuotationCreatePage = lazyPage(() => import('./pages/quotations'), 'QuotationCreatePage');
const QuotationDetailPage = lazyPage(() => import('./pages/quotations'), 'QuotationDetailPage');
const QuotationTemplatesPage = lazyPage(() => import('./pages/quotations'), 'QuotationTemplatesPage');
const QuotationTemplateCreatePage = lazyPage(() => import('./pages/quotations'), 'QuotationTemplateCreatePage');
const QuotationTemplatesGate = lazyPage(() => import('./pages/quotations'), 'QuotationTemplatesGate');
const InvoicesPage = lazyPage(() => import('./pages/invoices'), 'InvoicesPage');
const InvoiceCreatePage = lazyPage(() => import('./pages/invoices'), 'InvoiceCreatePage');
const InvoiceDetailPage = lazyPage(() => import('./pages/invoices'), 'InvoiceDetailPage');
const InvoiceEditPage = lazyPage(() => import('./pages/invoices'), 'InvoiceEditPage');
const InvoiceTemplatesPage = lazyPage(() => import('./pages/invoices'), 'InvoiceTemplatesPage');
const InvoiceTemplateCreatePage = lazyPage(() => import('./pages/invoices'), 'InvoiceTemplateCreatePage');
const GuidedInvoicePage = lazyPage(() => import('./pages/invoices/GuidedInvoicePage'), 'GuidedInvoicePage');
const PaymentsPage = lazyPage(() => import('./pages/payments'), 'PaymentsPage');
const PaymentCreatePage = lazyPage(() => import('./pages/payments'), 'PaymentCreatePage');
const PaymentDetailPage = lazyPage(() => import('./pages/payments'), 'PaymentDetailPage');
const CashBookPage = lazyPage(() => import('./pages/cashbook/CashBookPage'), 'CashBookPage');
const ReconciliationPage = lazyPage(() => import('./pages/reconciliation/ReconciliationPage'), 'ReconciliationPage');
const GstReportsPage = lazyPage(() => import('./pages/gst-reports/GstReportsPage'), 'GstReportsPage');
const SalesOrdersPage = lazyPage(() => import('./pages/sales-orders'), 'SalesOrdersPage');
const SalesOrderCreatePage = lazyPage(() => import('./pages/sales-orders'), 'SalesOrderCreatePage');
const SalesOrderDetailPage = lazyPage(() => import('./pages/sales-orders'), 'SalesOrderDetailPage');
const SamplesPage = lazyPage(() => import('./pages/samples'), 'SamplesPage');
const SampleCreatePage = lazyPage(() => import('./pages/samples'), 'SampleCreatePage');
const SampleRequestDetailPage = lazyPage(() => import('./pages/samples'), 'SampleRequestDetailPage');
const ExtensionPage = lazyPage(() => import('./pages/extensions/ExtensionPage'), 'ExtensionPage');
const TicketsPage = lazyPage(() => import('./pages/tickets'), 'TicketsPage');
const TicketCreatePage = lazyPage(() => import('./pages/tickets'), 'TicketCreatePage');
const TicketDetailPage = lazyPage(() => import('./pages/tickets'), 'TicketDetailPage');
const CustomerSuccessPage = lazyPage(() => import('./pages/customer-success'), 'CustomerSuccessPage');
const MarketingPage = lazyPage(() => import('./pages/marketing'), 'MarketingPage');
const SettingsPage = lazyPage(() => import('./pages/settings'), 'SettingsPage');
const AuditPage = lazyPage(() => import('./pages/audit'), 'AuditPage');
const DataQualityPage = lazyPage(() => import('./pages/data-quality'), 'DataQualityPage');
const AnalyticsAiPage = lazyPage(() => import('./pages/analytics-ai'), 'AnalyticsAiPage');

function resolveClientHomeRoute(): string {
  return '/projects';
}

function resolveBootstrapRoute(isClientUser = false): string {
  try {
    const params = new URLSearchParams(window.location.search);
    const cmsPage = params.get('__cms_page');
    if (cmsPage && cmsPage !== 'dashboard') {
      return `/${cmsPage}`;
    }
    // Clients must never land on dashboard
    if (cmsPage === 'dashboard' && isClientUser) {
      return resolveClientHomeRoute();
    }
  } catch {
    // ignore
  }

  try {
    if (typeof window !== 'undefined' && window.parent && window.parent !== window) {
      const parentUrl = new URL(window.parent.location.href);
      const runtimePath = '/dashboard/plugins/runtime/openext-crm-suite';
      if (parentUrl.pathname.startsWith(runtimePath)) {
        const suffix = parentUrl.pathname.slice(runtimePath.length).replace(/^\/+/, '');
        const navId = suffix.split('/').filter(Boolean)[0];
        if (navId && navId !== 'dashboard') {
          return `/${decodeURIComponent(navId)}`;
        }
        if (navId === 'dashboard' && isClientUser) {
          return resolveClientHomeRoute();
        }
      }
    }
  } catch {
    // ignore
  }

  return isClientUser ? resolveClientHomeRoute() : '/dashboard';
}

/** Intelligent root redirect — falls back to dashboard (or projects for clients). */
const InitialRouteRedirect: React.FC = () => {
  const { loading, hasAnyPermission, isClient, activeRole, features } = useAuth();
  const targetRoute = useMemo(() => resolveBootstrapRoute(isClient), [isClient]);

  if (loading) {
    return <div className="py-24 text-center text-sm text-zinc-500">Loading…</div>;
  }

  const fallback = isClient ? resolveClientHomeRoute() : '/dashboard';
  const { allowed } = evaluateRouteAccess(targetRoute, { hasAnyPermission, isClient, activeRole, features });
  return <Navigate to={allowed ? targetRoute : fallback} replace />;
};

const UnmigratedRouteFallback: React.FC = () => {
  const location = useLocation();
  const rawSegment = location.pathname.replace(/^\/+/, '').split('/')[0] || '';
  if (rawSegment.toLowerCase() === 'ext') {
    return <Navigate to="/dashboard" replace />;
  }
  const formattedModule = rawSegment
    ? rawSegment
        .split('-')
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(' ')
    : 'Module';

  return (
    <div className="py-24 px-6 text-center flex flex-col items-center justify-center max-w-lg mx-auto">
      <div className="w-14 h-14 rounded-2xl bg-zinc-950 text-white flex items-center justify-center mb-5 shadow-none">
        <InfoOutlinedIcon sx={{ fontSize: 28 }} />
      </div>
      <h2 className="text-2xl font-bold text-zinc-950 mb-2 tracking-tight">{formattedModule} Module</h2>
      <p className="text-sm text-zinc-500 mb-8 leading-relaxed">
        No React page is registered for <strong>{formattedModule}</strong>. Use the sidebar to open a
        migrated CRM module, or return to the dashboard.
      </p>
      <Link
        to="/dashboard"
        className="inline-flex items-center gap-2 bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold px-5 py-2.5 rounded-lg no-underline"
      >
        <ArrowBackIcon sx={{ fontSize: 16 }} />
        <span>Go to Dashboard</span>
      </Link>
    </div>
  );
};

export interface AppProps {
  /**
   * How the CRM keeps its own location.
   *
   * `hash` is the standalone build (opened directly, or by an older CMS that
   * still loads index.html in an iframe). `memory` is for the CMS Mount API:
   * the host owns the browser URL there, so the CRM navigates in memory and
   * takes its starting page from the host's active nav item.
   */
  router?: 'hash' | 'memory';
  /** Starting route for the memory router, e.g. `/leads`. */
  initialPath?: string;
}

const ActivityTrackerRoot: React.FC = () => {
  useActivityLocationTracker();
  return null;
};

export const App: React.FC<AppProps> = ({ router = 'hash', initialPath = '/' }) => {
  const Router: React.FC<{ children: React.ReactNode }> =
    router === 'memory'
      ? ({ children }) => (
          <MemoryRouter initialEntries={[initialPath || '/']}>{children}</MemoryRouter>
        )
      : ({ children }) => <HashRouter>{children}</HashRouter>;

  return (
    <ThemeProvider>
      <AuthProvider>
        <CurrencyProvider>
        <DialogProvider>
          <TimerProvider>
            <ActivityTrackerRoot />
            <Router>
              <Layout>
              <RouteBoundary>
              <Routes>
              <Route path="/dashboard" element={<Guarded><DashboardPage /></Guarded>} />
              <Route path="/reports" element={<Guarded><ReportsPage /></Guarded>} />

              <Route path="/leads" element={<Guarded><LeadsPage /></Guarded>} />
              <Route path="/leads/create" element={<Guarded><LeadCreatePage /></Guarded>} />
              <Route path="/leads/:id" element={<Guarded><LeadDetailPage /></Guarded>} />
              <Route path="/activities/:id" element={<Guarded><ActivityDetailPage /></Guarded>} />

              <Route path="/contacts" element={<Guarded><ContactsPage /></Guarded>} />
              <Route path="/contacts/create" element={<Guarded><ContactCreatePage /></Guarded>} />
              <Route path="/contacts/:id" element={<Guarded><ContactDetailPage /></Guarded>} />

              <Route path="/clients" element={<Guarded><ClientsPage /></Guarded>} />
              <Route path="/clients/create" element={<Guarded><ClientCreatePage /></Guarded>} />
              <Route path="/clients/:id" element={<Guarded><ClientDetailPage /></Guarded>} />

              <Route path="/opportunities" element={<Guarded><OpportunitiesPage /></Guarded>} />
              <Route path="/opportunities/create" element={<Guarded><OpportunityCreatePage /></Guarded>} />
              <Route path="/opportunities/:id" element={<Guarded><OpportunityDetailPage /></Guarded>} />

              <Route path="/projects" element={<Guarded><ProjectsPage /></Guarded>} />
              <Route path="/projects/dropped" element={<Guarded><ProjectsPage /></Guarded>} />
              <Route path="/projects/create" element={<Guarded><ProjectCreatePage /></Guarded>} />
              <Route path="/projects/:id/edit" element={<Guarded><ProjectEditPage /></Guarded>} />
              <Route path="/projects/:id" element={<Guarded><ProjectDetailPage /></Guarded>} />

              <Route path="/tasks" element={<Guarded><TasksPage /></Guarded>} />
              <Route path="/tasks/create" element={<Guarded><TaskCreatePage /></Guarded>} />
              <Route path="/tasks/reports/:userId" element={<Guarded><EmployeeWorkReportPage /></Guarded>} />
              <Route path="/tasks/:id" element={<Guarded><TaskDetailPage /></Guarded>} />

              <Route path="/time-logs" element={<Guarded><TimeLogsPage /></Guarded>} />
              <Route path="/shifts" element={<Guarded><ShiftsPage /></Guarded>} />
              <Route path="/alerts" element={<Guarded><AlertsPage /></Guarded>} />

              <Route path="/expenses" element={<Guarded><ExpensesPage /></Guarded>} />
              <Route path="/expenses/create" element={<Guarded><ExpenseCreatePage /></Guarded>} />
              <Route path="/expenses/:id" element={<Guarded><ExpenseDetailPage /></Guarded>} />

              <Route path="/quotations" element={<Guarded><QuotationsPage /></Guarded>} />
              <Route path="/quotations/create" element={<Guarded><QuotationCreatePage /></Guarded>} />
              <Route path="/quotations/:id/edit" element={<Guarded><QuotationCreatePage /></Guarded>} />
              <Route path="/quotations/:id" element={<Guarded><QuotationDetailPage /></Guarded>} />
              <Route path="/quotation-templates" element={<Guarded><QuotationTemplatesGate><QuotationTemplatesPage /></QuotationTemplatesGate></Guarded>} />
              <Route path="/quotation-templates/create" element={<Guarded><QuotationTemplatesGate><QuotationTemplateCreatePage /></QuotationTemplatesGate></Guarded>} />

              <Route path="/invoices" element={<Guarded><InvoicesPage /></Guarded>} />
              <Route path="/invoices/create" element={<Guarded><InvoiceCreatePage /></Guarded>} />
              <Route path="/invoices/from-scratch" element={<Guarded><GuidedInvoicePage /></Guarded>} />
              <Route path="/quotations/from-scratch" element={<Guarded><GuidedInvoicePage mode="quotation" /></Guarded>} />
              <Route path="/invoices/:id/edit" element={<Guarded><InvoiceEditPage /></Guarded>} />
              <Route path="/invoices/:id" element={<Guarded><InvoiceDetailPage /></Guarded>} />
              <Route path="/invoice-templates" element={<Guarded><InvoiceTemplatesPage /></Guarded>} />
              <Route path="/invoice-templates/create" element={<Guarded><InvoiceTemplateCreatePage /></Guarded>} />

              <Route path="/payments" element={<Guarded><PaymentsPage /></Guarded>} />
              <Route path="/cashbook" element={<Guarded><CashBookPage /></Guarded>} />
              <Route path="/reconciliation" element={<Guarded><ReconciliationPage /></Guarded>} />
              <Route path="/gst-reports" element={<Guarded><GstReportsPage /></Guarded>} />
              <Route path="/payments/create" element={<Guarded><PaymentCreatePage /></Guarded>} />
              <Route path="/payments/:id" element={<Guarded><PaymentDetailPage /></Guarded>} />

              <Route path="/sales-orders" element={<Guarded><SalesOrdersPage /></Guarded>} />
              <Route path="/sales-orders/create" element={<Guarded><SalesOrderCreatePage /></Guarded>} />
              <Route path="/sales-orders/:id" element={<Guarded><SalesOrderDetailPage /></Guarded>} />

              <Route path="/samples" element={<Guarded><SamplesPage /></Guarded>} />
              <Route path="/samples/create" element={<Guarded><SampleCreatePage /></Guarded>} />
              <Route path="/samples/:id" element={<Guarded><SampleRequestDetailPage /></Guarded>} />

              {/* Workspace-extension pages (json/navigation.json of the active extension). */}
              <Route path="/ext/:extensionId/:pageId" element={<Guarded><ExtensionPage /></Guarded>} />
              <Route path="/ext/*" element={<Navigate to="/dashboard" replace />} />
              <Route path="/tickets" element={<Guarded><TicketsPage /></Guarded>} />
              <Route path="/tickets/create" element={<Guarded><TicketCreatePage /></Guarded>} />
              <Route path="/tickets/:id" element={<Guarded><TicketDetailPage /></Guarded>} />

              <Route path="/customer-success" element={<Guarded><CustomerSuccessPage /></Guarded>} />
              <Route path="/marketing" element={<Guarded><MarketingPage /></Guarded>} />

              <Route path="/settings" element={<Guarded><SettingsPage /></Guarded>} />
              <Route path="/audit" element={<Guarded><AuditPage /></Guarded>} />
              <Route path="/data-quality" element={<Guarded><DataQualityPage /></Guarded>} />
              <Route path="/analytics-ai" element={<Guarded><AnalyticsAiPage /></Guarded>} />
              <Route path="/security" element={<Navigate to="/settings" replace />} />

              <Route path="/" element={<InitialRouteRedirect />} />
              <Route path="*" element={<UnmigratedRouteFallback />} />
            </Routes>
              </RouteBoundary>
              </Layout>
            </Router>
          </TimerProvider>
          <CrmSnackbarHost />
        </DialogProvider>
        </CurrencyProvider>
      </AuthProvider>
    </ThemeProvider>
  );
};
