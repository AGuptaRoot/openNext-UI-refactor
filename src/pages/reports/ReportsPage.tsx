import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import RefreshIcon from '@mui/icons-material/Refresh';
import { notify } from '@/components/notifications';
import { CrmRoleIcon } from '../../components/icons/CrmRoleIcon';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import CircularProgress from '@mui/material/CircularProgress';

import { useAuth } from '../../context/AuthContext';
import { useActiveExtension } from '../../hooks/useActiveExtension';

/** Report tabs that only make sense with Projects, Tasks and Time Logs enabled. */
const PROJECT_REPORT_TABS = new Set(['projects', 'employees', 'time']);
import { TourButton } from '../../ui/tour';
import { crmApi } from '../../services/api';
import { triggerFileDownload } from '../../utils/fileDownload';
import {
  ReportTabId,
  ActivityLocationReport,
  ReportPeriod,
  ReportRolePreset,
  ReportTabDefinition,
  ReportRolePermissions,
  SalesReportData,
  LeadConversionReportData,
  ProjectsReportData,
  TimeReportData,
  IncomeExpenseReportData,
  InvoiceAgeingReportData,
  RecurringInvoicesReportData,
  PaymentReconciliationReportData,
  EmployeesReportData,
  ExtensionReportDefinition,
} from '../../types/reports';

import { SalesReportTab } from '../../components/reports/tabs/SalesReportTab';
import { ConversionReportTab } from '../../components/reports/tabs/ConversionReportTab';
import { ProjectsReportTab } from '../../components/reports/tabs/ProjectsReportTab';
import { EmployeesReportTab } from '../../components/reports/tabs/EmployeesReportTab';
import { TimeReportTab } from '../../components/reports/tabs/TimeReportTab';
import { IncomeExpenseReportTab } from '../../components/reports/tabs/IncomeExpenseReportTab';
import { AgeingReportTab } from '../../components/reports/tabs/AgeingReportTab';
import { RecurringInvoicesReportTab } from '../../components/reports/tabs/RecurringInvoicesReportTab';
import { PaymentReconciliationReportTab } from '../../components/reports/tabs/PaymentReconciliationReportTab';
import { ActivityLocationReportTab } from '../../components/reports/tabs/ActivityLocationReportTab';
import { LocationWiseReportTab } from '../../components/reports/tabs/LocationWiseReportTab';
import { ExtensionReportsDashboard } from '../../components/reports/ExtensionReportsDashboard';

export const ALL_REPORT_TABS: ReportTabDefinition[] = [
  { id: 'sales', label: 'Sales Pipeline', exportKey: 'sales', requiredPerm: null },
  { id: 'conversion', label: 'Lead Conversion', exportKey: 'lead-conversion', requiredPerm: null },
  { id: 'location-wise', label: 'Location Wise Leads & Clients', exportKey: 'location-wise', requiredPerm: null },
  { id: 'activity-location', label: 'Activity Location', exportKey: 'activity-location', requiredPerm: null },
  { id: 'projects', label: 'Projects & Tasks', exportKey: 'projects', requiredPerm: 'canProjects' },
  { id: 'employees', label: 'Employees', exportKey: 'employees', requiredPerm: 'canProjects' },
  { id: 'time', label: 'Time & Billable Hours', exportKey: 'time', requiredPerm: 'canTime' },
  { id: 'income-expense', label: 'Income vs Expense', exportKey: 'income-expense', requiredPerm: 'canFinanceOrExpenses' },
  { id: 'ageing', label: 'Invoice Ageing', exportKey: 'invoice-ageing', requiredPerm: 'canFinance' },
  { id: 'recurring-invoices', label: 'Recurring Invoices', exportKey: 'recurring-invoices', requiredPerm: 'canFinance' },
  { id: 'payment-reconciliation', label: 'Payment Reconciliation', exportKey: 'payment-reconciliation', requiredPerm: 'canFinance' },
];

export const ROLE_PRESETS: Record<string, ReportRolePreset> = {
  'crm-manager': {
    title: 'CRM Manager (Executive)',
    subtitle: 'Executive reporting across sales pipeline, client projects, billable time, cash flow, and AR ageing.',
    allowedReports: [
      'sales',
      'conversion',
      'location-wise',
      'activity-location',
      'projects',
      'employees',
      'time',
      'income-expense',
      'ageing',
      'recurring-invoices',
      'payment-reconciliation',
    ],
  },
  'sales-manager': {
    title: 'Sales Manager',
    subtitle: 'Sales pipeline progression, lead conversion funnel, quotation metrics, and recurring contracts.',
    allowedReports: ['sales', 'conversion', 'location-wise', 'activity-location', 'recurring-invoices'],
  },
  'sales-representative': {
    title: 'Sales Representative',
    subtitle: 'My deal pipeline progression, quotation status, and inbound lead conversion performance.',
    allowedReports: ['sales', 'conversion', 'location-wise'],
  },
  'project-manager': {
    title: 'Project Lead',
    subtitle: 'Project delivery milestones, task completion progress, overdue deliverables, and billable hours.',
    allowedReports: ['projects', 'employees', 'time'],
  },
  'crm-employee': {
    title: 'Team Member (Delivery)',
    subtitle: 'Team deliverables, task execution progress, and personal logged labor hours.',
    allowedReports: ['projects', 'time'],
  },
  'finance-manager': {
    title: 'Finance Lead',
    subtitle: 'Financial cash flow, accounts receivable ageing, invoice collections, and reconciliations.',
    allowedReports: [
      'income-expense',
      'ageing',
      'recurring-invoices',
      'payment-reconciliation',
      'sales',
      'time',
    ],
  },
  client: {
    title: 'Client (Customer Portal)',
    subtitle: 'Client Portal: review active project deliverable milestones, task progress, and account statements.',
    allowedReports: ['projects', 'ageing'],
  },
};

export function getRolePermissions(roleKey: string): ReportRolePermissions {
  const norm = String(roleKey || '').toLowerCase();
  switch (norm) {
    case 'crm-manager':
      return {
        canFinance: true,
        canExpenses: true,
        canProjects: true,
        canTime: true,
        canExport: true,
        canClientFilter: true,
        isClient: false,
      };
    case 'sales-manager':
      return {
        canFinance: true,
        canExpenses: false,
        canProjects: false,
        canTime: false,
        canExport: true,
        canClientFilter: true,
        isClient: false,
      };
    case 'sales-representative':
      return {
        canFinance: false,
        canExpenses: false,
        canProjects: false,
        canTime: false,
        canExport: true,
        canClientFilter: false,
        isClient: false,
      };
    case 'project-manager':
      return {
        canFinance: false,
        canExpenses: false,
        canProjects: true,
        canTime: true,
        canExport: true,
        canClientFilter: true,
        isClient: false,
      };
    case 'crm-employee':
      return {
        canFinance: false,
        canExpenses: false,
        canProjects: true,
        canTime: true,
        canExport: false,
        canClientFilter: false,
        isClient: false,
      };
    case 'finance-manager':
      return {
        canFinance: true,
        canExpenses: true,
        canProjects: false,
        canTime: true,
        canExport: true,
        canClientFilter: true,
        isClient: false,
      };
    case 'client':
      return {
        canFinance: false,
        canExpenses: false,
        canProjects: true,
        canTime: false,
        canExport: false,
        canClientFilter: false,
        isClient: true,
      };
    default:
      return {
        canFinance: false,
        canExpenses: false,
        canProjects: true,
        canTime: true,
        canExport: false,
        canClientFilter: false,
        isClient: false,
      };
  }
}

export function formatRoleName(role: string): string {
  if (!role) return 'Team Member';
  return role
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/**
 * Reports: the active extension's dashboard when it declares one (json/reports.json), otherwise the core
 * report tabs. The extension may keep some core tabs (keepCoreTabs), opened from its dashboard.
 */
export const ReportsPage: React.FC = () => {
  const [definition, setDefinition] = useState<ExtensionReportDefinition | null>(null);
  const [checked, setChecked] = useState(false);
  const [showCore, setShowCore] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedTab = String(searchParams.get('tab') || '');
  const linkedRep = String(searchParams.get('rep') || '');
  useEffect(() => {
    if (definition && linkedTab && definition.keepCoreTabs.includes(linkedTab)) setShowCore(true);
  }, [definition, linkedTab]);
  useEffect(() => {
    let alive = true;
    crmApi
      .getExtensionReports()
      .then((res) => {
        if (alive) setDefinition(res.data && res.data.available ? res.data : null);
      })
      .catch(() => {
        if (alive) setDefinition(null);
      })
      .finally(() => {
        if (alive) setChecked(true);
      });
    return () => {
      alive = false;
    };
  }, []);
  if (!checked) {
    return (
      <div className="flex justify-center py-16">
        <CircularProgress size={22} />
      </div>
    );
  }
  if (definition && !showCore) {
    return (
      <ExtensionReportsDashboard
        definition={definition}
        onOpenCoreReports={definition.keepCoreTabs.length ? () => setShowCore(true) : undefined}
      />
    );
  }
  return (
    <CoreReportsPage
      onlyTabs={definition ? definition.keepCoreTabs : undefined}
      initialTab={linkedTab}
      initialRep={linkedRep}
      onBack={
        definition
          ? () => {
              setShowCore(false);
              if (linkedTab) setSearchParams({});
            }
          : undefined
      }
      backLabel={definition?.title}
    />
  );
};

const CoreReportsPage: React.FC<{ onlyTabs?: string[]; onBack?: () => void; backLabel?: string; initialTab?: string; initialRep?: string }> = ({
  onlyTabs,
  onBack,
  backLabel,
  initialTab,
  initialRep,
}) => {
  const { user, activeRole } = useAuth();
  const { showProjects, isModuleVisible } = useActiveExtension();
  const activitiesVisible = isModuleVisible('activities');

  // Date state (defaults to 1st of current month to today)
  const initialDates = useMemo(() => {
    const now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return {
      from: start.toISOString().slice(0, 10),
      to: now.toISOString().slice(0, 10),
    };
  }, []);

  const [dateFrom, setDateFrom] = useState(initialDates.from);
  const [dateTo, setDateTo] = useState(initialDates.to);
  const [activePeriod, setActivePeriod] = useState<ReportPeriod | null>('month');

  // Active Tab
  const [activeTab, setActiveTab] = useState<ReportTabId>(() => (initialTab && ALL_REPORT_TABS.some((t) => t.id === initialTab) ? (initialTab as ReportTabId) : 'sales'));

  // Loading & Data Cache
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const exportRef = useRef<HTMLDivElement>(null);

  // Cached data state for tabs
  const [tabData, setTabData] = useState<Record<string, unknown>>({});

  useEffect(() => {
    if (!exportOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, [exportOpen]);

  const showToast = (text: string, type: 'success' | 'error' = 'success') => {
    notify.show(type, text);
  };

  const currentPerms = useMemo(() => getRolePermissions(activeRole), [activeRole]);

  // Compute visible tabs based on RBAC permissions and role presets
  const visibleTabs = useMemo(() => {
    const preset = ROLE_PRESETS[activeRole] || ROLE_PRESETS['crm-employee'];
    const allowed = preset.allowedReports || [];

    return ALL_REPORT_TABS.filter((tab) => {
      // An extension dashboard keeps only the core tabs it lists (keepCoreTabs).
      if (onlyTabs && !onlyTabs.includes(tab.id)) return false;
      if (!allowed.includes(tab.id)) return false;
      // Project/task/time reports belong to the Project Delivery extension.
      if (!showProjects && PROJECT_REPORT_TABS.has(tab.id)) return false;
      // CRM 3.69.0: activities hidden by the active extension → no Activity Location report.
      if (!activitiesVisible && tab.id === 'activity-location') return false;
      if (activeRole === 'client') return true;
      if (tab.requiredPerm === 'canProjects' && !currentPerms.canProjects) return false;
      if (tab.requiredPerm === 'canTime' && !currentPerms.canTime) return false;
      if (tab.requiredPerm === 'canFinance' && !currentPerms.canFinance) return false;
      if (tab.requiredPerm === 'canFinanceOrExpenses' && !currentPerms.canFinance && !currentPerms.canExpenses) {
        return false;
      }
      return true;
    });
  }, [activeRole, currentPerms, showProjects, onlyTabs, activitiesVisible]);

  // Ensure activeTab is always among visible tabs
  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === activeTab)) {
      if (visibleTabs.length > 0) {
        setActiveTab(visibleTabs[0].id);
      }
    }
  }, [visibleTabs, activeTab]);

  // Tour can switch report tabs without changing report APIs
  useEffect(() => {
    const onTourTab = (e: Event) => {
      const tab = (e as CustomEvent<{ tab?: ReportTabId }>).detail?.tab;
      if (!tab) return;
      if (visibleTabs.some((t) => t.id === tab)) {
        setActiveTab(tab);
      }
    };
    window.addEventListener('crm-reports-tour-tab', onTourTab as EventListener);
    return () => window.removeEventListener('crm-reports-tour-tab', onTourTab as EventListener);
  }, [visibleTabs]);

  // Handle Quick Date Period shortcuts
  const handleSetPeriod = (period: ReportPeriod) => {
    setActivePeriod(period);
    const now = new Date();
    let fromDate = new Date(now);
    const toDate = new Date(now);

    if (period === 'today') {
      fromDate = new Date(now);
    } else if (period === 'week') {
      const day = now.getDay();
      const diffToMonday = day === 0 ? 6 : day - 1;
      fromDate.setDate(now.getDate() - diffToMonday);
    } else if (period === 'month') {
      fromDate = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (period === 'quarter') {
      const qMonth = Math.floor(now.getMonth() / 3) * 3;
      fromDate = new Date(now.getFullYear(), qMonth, 1);
    } else if (period === 'year') {
      fromDate = new Date(now.getFullYear(), 0, 1);
    } else if (period === 'all') {
      fromDate = new Date(2020, 0, 1);
    }

    setDateFrom(fromDate.toISOString().slice(0, 10));
    setDateTo(toDate.toISOString().slice(0, 10));
    setTabData({}); // Invalidate tab cache on date change
  };

  // Build query params
  const queryParams = useMemo(() => {
    const params: { from?: string; to?: string; clientId?: string } = {
      from: dateFrom,
      to: dateTo,
    };
    // Client portal users remain scoped to their own account (no UI filter)
    if ((activeRole === 'client' || currentPerms.isClient) && user?.clientId) {
      params.clientId = user.clientId;
    }
    return params;
  }, [dateFrom, dateTo, activeRole, currentPerms.isClient, user?.clientId]);

  // Fetch report data for active tab
  const loadActiveTabData = useCallback(
    async (force = false) => {
      // The Location Wise tab loads its own data with its own filters.
      if (activeTab === 'location-wise') return;
      const cacheKey = `${activeTab}_${queryParams.from}_${queryParams.to}_${queryParams.clientId || ''}`;
      if (!force && tabData[cacheKey]) {
        return;
      }

      setLoading(true);
      try {
        let result: unknown = null;
        switch (activeTab) {
          case 'sales':
            result = (await crmApi.getSalesReport(queryParams)).data;
            break;
          case 'conversion':
            result = (await crmApi.getLeadConversionReport(queryParams)).data;
            break;
          case 'activity-location':
            result = (await crmApi.getActivityLocationReport(queryParams)).data;
            break;
          case 'projects':
            result = (await crmApi.getProjectsReport(queryParams)).data;
            break;
          case 'employees':
            result = (await crmApi.getEmployeesReport(queryParams)).data;
            break;
          case 'time':
            result = (await crmApi.getTimeReport(queryParams)).data;
            break;
          case 'income-expense':
            result = (await crmApi.getIncomeExpenseReport(queryParams)).data;
            break;
          case 'ageing':
            result = (await crmApi.getInvoiceAgeingReport({ clientId: queryParams.clientId })).data;
            break;
          case 'recurring-invoices':
            result = (await crmApi.getRecurringInvoicesReport({ clientId: queryParams.clientId })).data;
            break;
          case 'payment-reconciliation':
            result = (await crmApi.getPaymentReconciliationReport(queryParams)).data;
            break;
        }

        setTabData((prev) => ({ ...prev, [cacheKey]: result }));
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Failed to load report data';
        showToast(msg, 'error');
      } finally {
        setLoading(false);
      }
    },
    [activeTab, queryParams, tabData]
  );

  // Trigger load when tab or params change
  useEffect(() => {
    loadActiveTabData();
  }, [loadActiveTabData]);

  const activeCacheKey = `${activeTab}_${queryParams.from}_${queryParams.to}_${queryParams.clientId || ''}`;
  const currentData = tabData[activeCacheKey];

  // Export CSV (server) or JSON (live report payload for active tab)
  const handleExport = async (format: 'csv' | 'json') => {
    setExportOpen(false);
    setExporting(true);
    try {
      const currentTabDef = ALL_REPORT_TABS.find((t) => t.id === activeTab);
      const exportKey = currentTabDef?.exportKey || activeTab;
      if (format === 'json') {
        let payload: unknown = currentData;
        if (payload == null) {
          switch (activeTab) {
            case 'sales':
              payload = (await crmApi.getSalesReport(queryParams)).data;
              break;
            case 'conversion':
              payload = (await crmApi.getLeadConversionReport(queryParams)).data;
              break;
            case 'activity-location':
              payload = (await crmApi.getActivityLocationReport(queryParams)).data;
              break;
            case 'projects':
              payload = (await crmApi.getProjectsReport(queryParams)).data;
              break;
            case 'employees':
              payload = (await crmApi.getEmployeesReport(queryParams)).data;
              break;
            case 'time':
              payload = (await crmApi.getTimeReport(queryParams)).data;
              break;
            case 'income-expense':
              payload = (await crmApi.getIncomeExpenseReport(queryParams)).data;
              break;
            case 'ageing':
              payload = (await crmApi.getInvoiceAgeingReport({ clientId: queryParams.clientId })).data;
              break;
            case 'recurring-invoices':
              payload = (await crmApi.getRecurringInvoicesReport({ clientId: queryParams.clientId })).data;
              break;
            case 'payment-reconciliation':
              payload = (await crmApi.getPaymentReconciliationReport(queryParams)).data;
              break;
            default:
              payload = {};
          }
        }
        const filename = `${exportKey}_report_${new Date().toISOString().slice(0, 10)}.json`;
        triggerFileDownload({
          filename,
          content: JSON.stringify(payload ?? {}, null, 2),
          format: 'json',
        });
        showToast(`Downloaded ${filename}`, 'success');
        return;
      }
      const filename = await crmApi.downloadReportCsv(exportKey, queryParams);
      showToast(`Downloaded ${filename}`, 'success');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Export failed';
      showToast(msg, 'error');
    } finally {
      setExporting(false);
    }
  };

  const currentRolePreset = ROLE_PRESETS[activeRole] || ROLE_PRESETS['crm-employee'];

  return (
    <div className="flex w-full flex-col gap-5 pb-12" data-tour="reports-root">
      {/* 1. Header (OpenNext CMS Style) */}
      <div
        data-tour="reports-header"
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-3 border-b border-zinc-200"
      >
        <div data-tour="reports-title">
          <div className="flex items-center gap-2.5 flex-wrap">
            <CrmRoleIcon role={activeRole} className="h-6 w-6 shrink-0 text-zinc-700" />
            {onBack ? (
              <button type="button" onClick={onBack} className="h-8 rounded-lg border border-zinc-300 bg-white px-2.5 text-xs font-semibold">
                ← {backLabel || 'Back'}
              </button>
            ) : null}
            <h1 className="text-2xl font-bold text-zinc-950 tracking-tight m-0">{onBack ? 'Finance Reports' : 'Reports'}</h1>

            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-zinc-100 border border-zinc-200 rounded-lg text-xs font-semibold text-zinc-800">
              <CrmRoleIcon role={activeRole} className="h-4 w-4 shrink-0 text-zinc-700" />
              <span>{currentRolePreset.title || formatRoleName(activeRole)}</span>
              <span className="text-[10px] font-medium px-1.5 py-0.5 bg-zinc-200 text-zinc-700 rounded border border-zinc-300">
                CRM role
              </span>
            </div>
          </div>
          <p className="text-xs text-zinc-500 m-0 mt-1 leading-relaxed">
            {currentRolePreset.subtitle}
          </p>
        </div>

        {/* Header Actions: Export & Refresh */}
        <div className="flex items-center gap-2 flex-wrap">
          {currentPerms.canExport && activeTab !== 'location-wise' && (
            <div className="relative" ref={exportRef} data-tour="reports-export-btn">
              <button
                type="button"
                disabled={exporting}
                onClick={() => setExportOpen((open) => !open)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold border border-zinc-950 cursor-pointer transition-colors disabled:opacity-50"
              >
                <FileDownloadOutlinedIcon sx={{ fontSize: 16 }} />
                <span>{exporting ? 'Exporting…' : 'Export'}</span>
                <ExpandMoreIcon sx={{ fontSize: 16 }} />
              </button>
              {exportOpen && (
                <div className="absolute right-0 z-20 mt-1 w-36 overflow-hidden rounded-lg border border-zinc-300 bg-white shadow-lg">
                  <button
                    type="button"
                    data-tour="reports-export-csv"
                    onClick={() => void handleExport('csv')}
                    className="w-full cursor-pointer border-0 bg-transparent px-3 py-2 text-left text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    data-tour="reports-export-json"
                    onClick={() => void handleExport('json')}
                    className="w-full cursor-pointer border-0 border-t border-zinc-100 bg-transparent px-3 py-2 text-left text-xs font-semibold text-zinc-800 hover:bg-zinc-50"
                  >
                    Export JSON
                  </button>
                </div>
              )}
            </div>
          )}

          {activeTab !== 'location-wise' && (
          <button
            type="button"
            data-tour="reports-refresh-btn"
            disabled={loading}
            onClick={() => {
              setTabData({});
              loadActiveTabData(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-zinc-700 text-xs font-medium cursor-pointer transition-colors shadow-none"
          >
            <RefreshIcon sx={{ fontSize: 16 }} className={loading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
          )}

          <TourButton
            moduleId="reports"
            title="Restart Reports onboarding tour"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-semibold border-0 cursor-pointer"
          />
        </div>
      </div>

      {/* 2. Filter Toolbar (the Location Wise tab has its own filters row) */}
      {activeTab !== 'location-wise' && (
      <section
        data-tour="reports-filters"
        className="bg-white border border-zinc-300 rounded-xl p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        {/* Quick Period Presets */}
        <div data-tour="reports-period-filter" className="flex items-center gap-2 flex-wrap">
          <span className="text-[10.5px] font-bold text-zinc-400 uppercase tracking-wider">
            Period:
          </span>
          <div className="inline-flex items-center p-0.5 rounded-lg bg-zinc-100 border border-zinc-200">
            {(['today', 'week', 'month', 'quarter', 'year', 'all'] as ReportPeriod[]).map((p) => {
              const isActive = activePeriod === p;
              return (
                <button
                  key={p}
                  type="button"
                  onClick={() => handleSetPeriod(p)}
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md border transition-all cursor-pointer capitalize ${
                    isActive
                      ? 'bg-zinc-950 text-white border-zinc-950'
                      : 'bg-transparent text-zinc-600 border-transparent hover:text-zinc-950'
                  }`}
                >
                  {p}
                </button>
              );
            })}
          </div>
        </div>

        {/* Date Inputs & Apply Action */}
        <div data-tour="reports-date-filter" className="flex items-center gap-2.5 flex-wrap">
          <div className="flex items-center gap-1.5">
            <label htmlFor="report-from" className="text-xs font-medium text-zinc-500">
              From:
            </label>
            <input
              type="date"
              id="report-from"
              value={dateFrom}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setActivePeriod(null);
                setTabData({});
              }}
              className="text-xs border border-zinc-300 rounded-lg px-2.5 py-1 bg-white text-zinc-900 outline-none h-8"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="report-to" className="text-xs font-medium text-zinc-500">
              To:
            </label>
            <input
              type="date"
              id="report-to"
              value={dateTo}
              onChange={(e) => {
                setDateTo(e.target.value);
                setActivePeriod(null);
                setTabData({});
              }}
              className="text-xs border border-zinc-300 rounded-lg px-2.5 py-1 bg-white text-zinc-900 outline-none h-8"
            />
          </div>

          <button
            type="button"
            data-tour="reports-apply-btn"
            onClick={() => {
              setTabData({});
              loadActiveTabData(true);
            }}
            className="inline-flex items-center justify-center px-3.5 py-1 h-8 rounded-lg bg-zinc-950 text-white hover:bg-zinc-800 border border-zinc-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            Apply
          </button>
        </div>
      </section>
      )}

      {/* 3. Role-Filtered Report Tabs Bar */}
      <div
        data-tour="reports-tabs"
        className="flex gap-1.5 p-1.5 bg-zinc-100 border border-zinc-200 rounded-xl overflow-x-auto select-none"
      >
        {visibleTabs.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              data-tour={`reports-tab-${tab.id}`}
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all border cursor-pointer ${
                isActive
                  ? 'bg-zinc-950 text-white border-zinc-950'
                  : 'bg-white text-zinc-700 border-zinc-200 hover:border-zinc-400 hover:text-zinc-950'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* 4. Active Tab Content / Loading State */}
      {activeTab === 'location-wise' ? (
        <LocationWiseReportTab
          initialFrom={dateFrom}
          initialTo={dateTo}
          canPickSalesPerson={!currentPerms.isClient && activeRole !== 'sales-representative'}
        />
      ) : loading && !currentData ? (
        <div className="bg-white border border-zinc-300 rounded-xl p-16 text-center flex flex-col items-center justify-center gap-3">
          <CircularProgress size={28} sx={{ color: 'var(--foreground)' }} />
          <span className="text-xs font-medium text-zinc-500">Loading report intelligence…</span>
        </div>
      ) : (
        <div>
          {activeTab === 'sales' && (
            <SalesReportTab data={(currentData as SalesReportData) || {}} perms={currentPerms} />
          )}
          {activeTab === 'conversion' && (
            <ConversionReportTab data={(currentData as LeadConversionReportData) || {}} />
          )}
          {activeTab === 'activity-location' && (
            <ActivityLocationReportTab
              initialRep={initialRep}
              data={
                (currentData as ActivityLocationReport) || {
                  rows: [],
                  summary: { total: 0, withLocation: 0, withoutLocation: 0, reps: 0, leads: 0 },
                }
              }
            />
          )}
          {activeTab === 'projects' && (
            <ProjectsReportTab data={(currentData as ProjectsReportData) || {}} perms={currentPerms} />
          )}
          {activeTab === 'employees' && (
            <EmployeesReportTab data={(currentData as EmployeesReportData) || {}} />
          )}
          {activeTab === 'time' && <TimeReportTab data={(currentData as TimeReportData) || {}} />}
          {activeTab === 'income-expense' && (
            <IncomeExpenseReportTab data={(currentData as IncomeExpenseReportData) || {}} />
          )}
          {activeTab === 'ageing' && (
            <AgeingReportTab data={(currentData as InvoiceAgeingReportData) || {}} />
          )}
          {activeTab === 'recurring-invoices' && (
            <RecurringInvoicesReportTab data={(currentData as RecurringInvoicesReportData) || {}} />
          )}
          {activeTab === 'payment-reconciliation' && (
            <PaymentReconciliationReportTab
              data={(currentData as PaymentReconciliationReportData) || {}}
            />
          )}
        </div>
      )}
    </div>
  );
};
