import React, { useEffect } from 'react';
import { ModuleTour } from './ModuleTour';
import { LeadsTour } from './LeadsTour';
import { ClientsTour } from './ClientsTour';
import { ContactsTour } from './ContactsTour';
import { ProjectsTour } from './ProjectsTour';
import { TasksTour } from './TasksTour';
import { TimeLogsTour } from './TimeLogsTour';
import { QuotationsTour } from './QuotationsTour';
import { InvoicesTour } from './InvoicesTour';
import { ExpensesTour } from './ExpensesTour';
import { DataQualityTour } from './DataQualityTour';
import { SalesOrdersTour } from './SalesOrdersTour';
import { SamplesTour } from './SamplesTour';
import { OpportunitiesTour } from './OpportunitiesTour';
import { TicketsTour } from './TicketsTour';
import { CustomerSuccessTour } from './CustomerSuccessTour';
import { MarketingTour } from './MarketingTour';
import { AuditTour } from './AuditTour';
import { SettingsTour } from './SettingsTour';
import { DashboardTour } from './DashboardTour';
import { ReportsTour } from './ReportsTour';

/**
 * CRM 3.83.0 — every guided tour, in one piece that downloads only when a tour is needed (see
 * components/TourHost.tsx). The tours themselves are unchanged (moved here from Layout.tsx).
 * `onReady` runs after all tours registered their event listeners (child effects run before this one).
 */
const AllTours: React.FC<{ onReady?: () => void }> = ({ onReady }) => {
  useEffect(() => {
    onReady?.();
  }, [onReady]);
  return (
    <>
      <ModuleTour />
      <LeadsTour />
      <ClientsTour />
      <ContactsTour />
      <ProjectsTour />
      <TasksTour />
      <TimeLogsTour />
      <QuotationsTour />
      <InvoicesTour />
      <ExpensesTour />
      <DataQualityTour />
      <SalesOrdersTour />
      <SamplesTour />
      <OpportunitiesTour />
      <TicketsTour />
      <CustomerSuccessTour />
      <MarketingTour />
      <AuditTour />
      <SettingsTour />
      <DashboardTour />
      <ReportsTour />
    </>
  );
};

export default AllTours;
