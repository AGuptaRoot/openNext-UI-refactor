import { useMemo } from 'react';
import type { SettingsTabId } from '../../types/admin';
import type { useExtensions } from '../../hooks/useExtensions';
import { useActiveExtension } from '../../hooks/useActiveExtension';

/**
 * CRM 3.83.0: the Settings menu groups live in their own small file (moved unchanged from SettingsPage.tsx), so the
 * CRM Layout can build the Settings sub-menu without loading the whole Settings page at start-up.
 */
export interface SettingsTabMeta {
  id: SettingsTabId;
  label: string;
  subtitle: string;
  keywords: string;
}

export interface SettingsTabGroup {
  groupId: string;
  title: string;
  tabs: SettingsTabMeta[];
}

export const SETTINGS_TAB_GROUPS: SettingsTabGroup[] = [
  {
    groupId: 'core',
    title: 'General & Organization',
    tabs: [
      {
        id: 'general',
        label: 'General Profile',
        subtitle: 'Company details, office address & UoMs',
        keywords: 'company name tax gst state address office branch unit of measure uom pcs kg litre',
      },
      {
        id: 'modules',
        label: 'Modules & Features',
        subtitle: 'Toggle optional CRM modules on or off',
        keywords: 'modules optional features toggle expense marketing customer success data quality activate disable sidebar route',
      },
      {
        id: 'extensions',
        label: 'Extensions',
        subtitle: 'Product Sales or Project Delivery workspace',
        keywords: 'extensions product project plugin workspace mode request type pipeline upload enable disable sales orders projects tasks',
      },
      {
        id: 'shipping',
        label: 'Shipping & Logistics',
        subtitle: 'Origin state & regional freight tariffs',
        keywords: 'shipping origin state freight weight rate courier logistics tier delivery',
      },
      {
        id: 'finance',
        label: 'Finance & Banking',
        subtitle: 'Currencies, banking accounts & terms',
        keywords: 'finance currency inr usd bank account bank name ifsc iban account number payment terms',
      },
      {
        id: 'gst',
        label: 'GST',
        subtitle: 'GSTIN, service tax rates, LUT & books lock',
        keywords: 'gst gstin sac hsn tax rate cgst sgst igst lut export sez tcs composition upi lock books',
      },
      {
        id: 'email',
        label: 'Email & SMTP',
        subtitle: 'Relay server & transactional routing',
        keywords: 'email smtp host port tls authentication sender from test email relay notification',
      },
      {
        id: 'integrations',
        label: 'Integrations & AI',
        subtitle: 'Groq OCR LLM & Google Maps Places API',
        keywords: 'integrations groq ocr ai google maps places api key autocomplete vision model',
      },
    ],
  },
  {
    groupId: 'crm',
    title: 'Sales & Pipelines',
    tabs: [
      {
        id: 'leads',
        label: 'Leads & Funnels',
        subtitle: 'Lead sources, categories & tags',
        keywords: 'leads sources categories tags stages custom fields qualification capture',
      },
      {
        id: 'qualification-match',
        label: 'Qualification Match',
        subtitle: 'Commercial request types & budget bounds',
        keywords: 'qualification match request types budget min max budget commercial requirements dynamic forms',
      },
      {
        id: 'opportunities',
        label: 'Opportunity Pipelines',
        subtitle: 'Sales pipelines & conversion stages',
        keywords: 'opportunity deal pipeline stages kanban win probability stages revenue forecast',
      },
      {
        id: 'clients',
        label: 'Clients & Accounts',
        subtitle: 'Client categories, tags & attributes',
        keywords: 'clients accounts categories tags custom fields customer company directory',
      },
    ],
  },
  {
    groupId: 'operations',
    title: 'Projects & Workspace',
    tabs: [
      {
        id: 'projects',
        label: 'Projects & Delivery',
        subtitle: 'Project categories & priority ratings',
        keywords: 'projects categories custom fields priorities billing delivery collaboration',
      },
      {
        id: 'project-statuses',
        label: 'Project Statuses',
        subtitle: 'Custom delivery lifecycle stages',
        keywords: 'project statuses stages workflow planning in-progress on-hold completed cancelled',
      },
      {
        id: 'users',
        label: 'Users & Designations',
        subtitle: 'Workspace team roles & permissions',
        keywords: 'users designations roles permissions rbac team members designations access security',
      },
    ],
  },
];

/**
 * Settings sections this workspace shows, grouped. Used by the Settings page's
 * own menu and by the CRM's Settings sub-menu in the CMS sidebar (Layout).
 *
 * The active CRM extension (Settings → Extensions) decides which settings
 * tabs make sense: Product Sales has no Projects/Tasks/Time Logs, so the
 * project tabs go; Project Delivery has no Sales Orders or shipments, so
 * Shipping & Logistics goes.
 */
export function useSettingsTabGroups(settingsTabs: ReturnType<typeof useExtensions>['settingsTabs']) {
  const { extension: activeExtension, declarations, showProjects, showSalesOrders } = useActiveExtension();
  const extSettingsTab = declarations.settingsTab;
  const hiddenSettingsTabs = useMemo(() => {
    const hidden = new Set<string>();
    if (!showProjects) {
      hidden.add('projects');
      hidden.add('project-statuses');
    }
    if (!showSalesOrders) hidden.add('shipping');
    // Tabs the active extension declares it has no use for (manifest hiddenSettingsTabs).
    // General and Extensions always stay (the server refuses hiding them too).
    for (const id of activeExtension.hiddenSettingsTabs || []) {
      if (id !== 'general' && id !== 'extensions') hidden.add(id);
    }
    return hidden;
  }, [showProjects, showSalesOrders, activeExtension.hiddenSettingsTabs]);

  const allTabGroups = useMemo(() => {
    const declaredExtTabMeta: SettingsTabMeta | null = extSettingsTab
      ? {
          id: 'ext-settings' as SettingsTabId,
          label: extSettingsTab.label || `${activeExtension.name} Settings`,
          subtitle: extSettingsTab.description || `Configuration for ${activeExtension.name}`,
          keywords: `extension ${activeExtension.name} settings config fields`,
        }
      : null;

    const extensionGroupTabs: SettingsTabMeta[] = [
      ...settingsTabs.map((tab) => ({
        id: tab.tabId as SettingsTabId,
        label: tab.label.replace(/^ext__[^_]+__/, ''),
        subtitle: `From ${tab.extensionId}`,
        keywords: `extension add-on ${tab.extensionId} ${tab.label} ${tab.key}`,
      })),
      ...(declaredExtTabMeta ? [declaredExtTabMeta] : []),
    ];

    const extensionGroup =
      extensionGroupTabs.length > 0
        ? {
            groupId: 'extensions',
            title: 'Extensions',
            tabs: extensionGroupTabs,
          }
        : null;

    const allGroups = extensionGroup
      ? [...SETTINGS_TAB_GROUPS, extensionGroup]
      : SETTINGS_TAB_GROUPS;

    // Drop the tabs the active CRM extension has no use for, then empty groups.
    const base = allGroups
      .map((group) => ({
        ...group,
        tabs: group.tabs.filter((t) => !hiddenSettingsTabs.has(String(t.id))),
      }))
      .filter((group) => group.tabs.length > 0);

    return base;
  }, [settingsTabs, hiddenSettingsTabs, extSettingsTab, activeExtension.name]);

  return { allTabGroups, hiddenSettingsTabs };
}
