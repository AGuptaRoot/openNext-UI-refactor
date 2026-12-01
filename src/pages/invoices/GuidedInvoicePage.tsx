import React, { useCallback, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useSalesFlowConfig } from '../../hooks/useSalesFlowConfig';
import { useDefaultCurrency } from '../../hooks/useDefaultCurrency';
import { crmApi } from '../../services/api';
import { ExtensionMount, type ExtensionWizardApi } from '../../components/extensions/ExtensionMount';
import { INDIAN_STATES } from '../../types/opportunities';
import type { QuotationCreateInput } from '../../types/quotations';
import type { QuotationPrefill, SalesFlowLine } from '../../types/leads';
import { notifySalesFlowSaved } from '../../utils/salesFlowSaved';
import { PhoneNumberField } from '../../components/common/PhoneNumberField';
import { splitPhoneNumber, validateNationalNumber } from '../../utils/phoneCountryCodes';
import {
  ContactFormFields,
  type ContactFormValues,
  EMPTY_CONTACT_FORM,
  contactFormToInput,
  validateContactForm,
} from '../../components/contacts/ContactFormFields';
import { ContactDuplicateBanner } from '../../components/contacts/ContactDuplicateBanner';
import { useContactDuplicates } from '../../components/contacts/useContactDuplicates';
import type { PersonContact } from '../../types/contacts';
import type { GstinCheck } from '../../types/gst';

/**
 * CRM 3.64.0 — Invoices → "Create Invoice from Scratch" (salesFlow.guidedInvoice).
 *
 *   Client          company name, mobile, state (+ GSTIN); an existing client is reused, never duplicated
 *   Contact Person  salutation, name, gender, email, mobile, PAN, job title; company name = the client's (locked)
 *   …               the active extension's steps (ctx.wizard: e.g. Travel Information, Travellers, Requirements)
 *   Invoice         the lines the extension builds from those steps; the user enters the prices only
 *
 * Nothing is saved until Create. Then, in order (each done step is remembered, so Retry goes on from the
 * failed one): client → contact → contact on the client → the extension saves its steps (→ lead) →
 * quotation (full payment) → staff confirms the sale (salesFlow.staffConfirmedSale, audited) → tax invoice.
 * Document numbers typed in the extension's steps stay in this page's memory only (never in storage).
 *
 * CRM 3.64.10 — mode "quotation" (Quotations → "Create Quotation from Scratch"): the same steps and checks, but
 * Create stops after the quotation, which stays a Draft (no staff confirmation, no tax invoice, no follow-up).
 * It is then sent, accepted and invoiced the normal way.
 */
export type GuidedMode = 'invoice' | 'quotation';

const GSTIN_RE = /^[0-9]{2}[A-Z0-9]{10}[0-9A-Z]{3}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const norm = (v: string) => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();

/** The same mobile rule as Create Client / Create Contact (country code + national number length). */
function phoneProblem(phone: string, label: string): string | null {
  const value = String(phone || '').trim();
  if (!value) return `${label} is required.`;
  const split = splitPhoneNumber(value);
  if (split.dial && split.national) {
    const check = validateNationalNumber(split.dial, split.national);
    return check.state === 'invalid' || check.state === 'incomplete' ? `${label}: ${check.message}` : null;
  }
  return /^\+?\d{7,15}$/.test(value.replace(/[\s().-]/g, '')) ? null : `Enter a valid ${label.toLowerCase()} (7–15 digits; country code allowed).`;
}

const field = 'h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-500 disabled:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100';
const btn = 'inline-flex cursor-pointer items-center justify-center rounded-lg px-3.5 py-2 text-xs font-semibold disabled:cursor-default disabled:opacity-50';
const btnPrimary = `${btn} border border-zinc-950 bg-zinc-950 text-white`;
const btnGhost = `${btn} border border-zinc-300 bg-white text-zinc-800 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100`;

const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const errorOf = (err: unknown, fallback: string) => {
  const e = err as { message?: string; details?: unknown[] } | null;
  if (e && Array.isArray(e.details) && e.details.length && e.details.every((d) => typeof d === 'string')) return (e.details as string[]).slice(0, 8).join(' · ');
  return (e && e.message) || fallback;
};

interface ClientStep {
  existing: { id: string; name: string; state: string } | null;
  name: string;
  phone: string;
  email: string;
  state: string;
  gstin: string;
}
interface ContactStep {
  existing: { id: string; name: string } | null;
  values: ContactFormValues;
}
interface Choice {
  id: string;
  title: string;
  detail: string;
}
interface Done {
  clientId?: string;
  contactId?: string;
  linked?: boolean;
  leadId?: string;
  quotationId?: string;
  confirmed?: boolean;
  invoiceId?: string;
}

const PROGRESS_ALL: Array<[keyof Done, string]> = [
  ['clientId', 'Client'],
  ['contactId', 'Contact person'],
  ['linked', 'Contact added to the client'],
  ['leadId', 'Trip details saved'],
  ['quotationId', 'Quotation (full payment)'],
  ['confirmed', 'Sale confirmed'],
  ['invoiceId', 'Tax invoice'],
];

const Label: React.FC<{ text: string; required?: boolean; children: React.ReactNode; hint?: string; error?: string; warning?: string }> = ({ text, required, children, hint, error, warning }) => (
  <div className="flex flex-col gap-1">
    <span className="text-[11px] font-semibold uppercase text-zinc-500">
      {text}
      {required ? ' *' : ''}
    </span>
    {children}
    {error ? (
      <span role="alert" className="text-[11px] font-medium text-red-700">
        {error}
      </span>
    ) : warning ? (
      <span role="alert" className="rounded-md bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">
        ⚠ {warning}
      </span>
    ) : hint ? (
      <span className="text-[11px] text-zinc-500">{hint}</span>
    ) : null}
  </div>
);

export const GuidedInvoicePage: React.FC<{ mode?: GuidedMode }> = ({ mode = 'invoice' }) => {
  const navigate = useNavigate();
  const forQuote = mode === 'quotation';
  const backTo = forQuote ? '/quotations' : '/invoices';
  const PROGRESS: Array<[keyof Done, string]> = forQuote
    ? PROGRESS_ALL.filter(([k]) => !['confirmed', 'invoiceId'].includes(k)).map(([k, l]) => [k, k === 'quotationId' ? 'Quotation (Draft)' : l])
    : PROGRESS_ALL;
  const { hasPermission, isClient, features } = useAuth();
  const salesFlow = useSalesFlowConfig();
  const currency = useDefaultCurrency();
  const guided = salesFlow.guidedInvoice || null;
  const allowed = !isClient && hasPermission('crm.finance.write') && hasPermission('crm.clients.write') && hasPermission('crm.leads.write');

  const steps = useMemo(
    () => [
      { key: 'client', title: 'Client' },
      { key: 'contact', title: 'Contact Person' },
      ...((guided && guided.steps) || []).map((s) => ({ key: `ext:${s.id}`, title: s.title, ext: s })),
      { key: 'invoice', title: forQuote ? 'Quotation' : 'Invoice' },
    ] as Array<{ key: string; title: string; ext?: { id: string; title: string; slot: string } }>,
    [guided, forQuote]
  );

  const [index, setIndex] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [client, setClient] = useState<ClientStep>({ existing: null, name: '', phone: '', email: '', state: '', gstin: '' });
  const [contact, setContact] = useState<ContactStep>({ existing: null, values: { ...EMPTY_CONTACT_FORM } });
  const [clientChoices, setClientChoices] = useState<{ exact: Choice[]; similar: Choice[] } | null>(null);
  const [gstCheck, setGstCheck] = useState<GstinCheck | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  // CRM 3.64.3: "already used" warnings under the client's Mobile / Email (from the duplicate check).
  const [clientWarnings, setClientWarnings] = useState<{ phone?: string; email?: string }>({});
  // CRM 3.64.2: the Create Contact page's duplicate check (email / mobile / PAN) — a contact stays unique.
  const contactDupes = useContactDuplicates();
  // The extension's steps: one draft, in memory only.
  const draftRef = useRef<Record<string, unknown>>({ ref: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}` });
  const validators = useRef<Record<string, () => Promise<string | null> | string | null>>({});
  const [preview, setPreview] = useState<(QuotationPrefill & { errors?: string[] }) | null>(null);
  const [prices, setPrices] = useState<Record<number, string>>({});
  const [included, setIncluded] = useState<Record<number, boolean>>({});
  const [done, setDone] = useState<Done>({});
  const doneRef = useRef<Done>({});

  const step = steps[index];
  const clientName = client.existing ? client.existing.name : client.name.trim();
  const started = Boolean(done.clientId);

  // CRM 3.64.4: the existing client picked in step 1, read by the extension steps (ctx.wizard.getContext).
  const pickedClientRef = useRef<{ id: string; name: string } | null>(null);
  pickedClientRef.current = client.existing ? { id: client.existing.id, name: client.existing.name } : null;

  const wizardFor = useCallback(
    (stepId: string): ExtensionWizardApi => ({
      stepId,
      getDraft: () => JSON.parse(JSON.stringify(draftRef.current)),
      setStepData: (data: unknown) => {
        draftRef.current = { ...draftRef.current, [stepId]: data };
      },
      getContext: () => ({ client: pickedClientRef.current ? { ...pickedClientRef.current } : null, purpose: mode }),
      setDraft: (patch: Record<string, unknown>) => {
        const { ref: _ref, ...rest } = patch || {};
        draftRef.current = { ...draftRef.current, ...JSON.parse(JSON.stringify(rest)) };
      },
      onBeforeNext: (check) => {
        validators.current[stepId] = check;
      },
    }),
    [mode]
  );
  const wizards = useMemo(() => Object.fromEntries(((guided && guided.steps) || []).map((s) => [s.id, wizardFor(s.id)])), [guided, wizardFor]);

  if (!guided) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <p className="text-sm text-zinc-600">
          {salesFlow.available === false ? `Create Direct ${forQuote ? 'Quotation' : 'Invoice'} is not offered by the active extension.` : 'Loading…'}
        </p>
        <button type="button" className={`${btnGhost} mt-3`} onClick={() => navigate(backTo)}>
          Back to {forQuote ? 'Quotations' : 'Invoices'}
        </button>
      </div>
    );
  }
  if (!allowed) {
    return (
      <div className="mx-auto max-w-3xl p-6">
        <p className="text-sm text-zinc-600">You need permission to create clients, leads and {forQuote ? 'quotations' : 'invoices'} to use this page.</p>
      </div>
    );
  }

  /* ----------------------------------------------------------------- step checks */

  /** The client's fields, as Create Client checks them → { field: message }. */
  function clientFieldProblems(): Record<string, string> {
    const out: Record<string, string> = {};
    const name = client.name.trim();
    if (!name) out.name = 'Company name is required.';
    else if (name.length > 160) out.name = 'Company name must be 160 characters or fewer.';
    const phone = phoneProblem(client.phone, 'Mobile number');
    if (phone) out.phone = phone;
    if (client.email.trim() && !EMAIL_RE.test(client.email.trim())) out.email = 'Enter a valid email address.';
    if (!client.state) out.state = 'Select the state (it decides CGST + SGST or IGST on the invoice).';
    const gstin = client.gstin.trim().toUpperCase();
    if (gstin && !GSTIN_RE.test(gstin)) out.gstin = 'GSTIN has 15 characters, like 27ABCDE1234F1Z5.';
    return out;
  }

  /** GSTIN: the server's checksum check; an empty state is filled from it, a different state is refused. */
  async function checkGstin(): Promise<string | null> {
    const gstin = client.gstin.trim().toUpperCase();
    if (!gstin) {
      setGstCheck(null);
      return null;
    }
    const res = gstCheck && gstCheck.gstin === gstin ? gstCheck : (await crmApi.validateGstin(gstin)).data;
    setGstCheck({ ...res, gstin });
    if (!res.ok) return res.message || 'This GSTIN is not valid.';
    if (res.state && !client.state) setClient((c) => ({ ...c, state: res.state || '' }));
    else if (res.state && client.state && norm(res.state) !== norm(client.state)) {
      return `This GSTIN is registered in ${res.state}, but the state says ${client.state}. Fix the state (it decides CGST + SGST or IGST).`;
    }
    return null;
  }

  /**
   * Same mobile / email (exact) = the existing client must be used; a similar name may be kept.
   * CRM 3.64.3: the server answers { matches: [{ id, name, phone, email, reasons: ['email'|'mobile'|'company'],
   * restricted }] } — 3.64.2 read exact / similar (only the offline mock has them), so no match was ever shown.
   */
  async function lookupClientDuplicates(): Promise<{ exact: Choice[]; similar: Choice[] }> {
    const phone = client.phone.trim();
    const email = client.email.trim();
    const res = await crmApi.checkClientDuplicates({ name: client.name.trim(), phone: phone || undefined, email: email || undefined });
    type Row = { id?: string | null; _id?: string; name?: string; phone?: string; email?: string; reasons?: string[]; matchReason?: string; restricted?: boolean };
    const data = (res.data || {}) as unknown as { matches?: Row[]; exact?: Row[]; similar?: Row[] };
    const reasonOf = (r: Row) => (/email/i.test(r.matchReason || '') ? 'email' : /phone|mobile/i.test(r.matchReason || '') ? 'mobile' : 'company');
    const rows: Row[] = Array.isArray(data.matches)
      ? data.matches
      : [...(data.exact || []).map((r) => ({ ...r, reasons: [reasonOf(r)] })), ...(data.similar || []).map((r) => ({ ...r, reasons: ['company'] }))];
    const WHY: Record<string, string> = { email: 'same email', mobile: 'same mobile number', company: 'similar name' };
    const toChoice = (r: Row): Choice => ({
      id: r.restricted ? '' : String(r.id || r._id || ''),
      title: r.name || 'Existing client',
      detail: [(r.reasons || []).map((x) => WHY[x] || x).join(', '), r.restricted ? 'owned by another user' : '', r.phone, r.email].filter(Boolean).join(' · '),
    });
    const isExact = (r: Row) => (r.reasons || []).some((x) => x === 'email' || x === 'mobile');
    const exact = rows.filter(isExact).map(toChoice);
    const similar = rows.filter((r) => !isExact(r)).map(toChoice);
    const usedBy = (reason: string) => rows.find((r) => (r.reasons || []).includes(reason));
    const byPhone = phone ? usedBy('mobile') : undefined;
    const byEmail = email ? usedBy('email') : undefined;
    setClientWarnings({
      phone: byPhone ? `This mobile number is already used by ${byPhone.restricted ? 'another client' : byPhone.name}. A client is unique: use that client below, or enter another number.` : '',
      email: byEmail ? `This email is already used by ${byEmail.restricted ? 'another client' : byEmail.name}. A client is unique: use that client below, or enter another email.` : '',
    });
    setClientChoices(exact.length || similar.length ? { exact, similar } : null);
    return { exact, similar };
  }

  /** Leaving a client field: its own check at once, then the duplicate lookup (mobile / email / name). */
  async function onClientBlur(key: 'name' | 'phone' | 'email' | 'gstin') {
    const problems = clientFieldProblems();
    setFieldErrors((prev) => ({ ...prev, [key]: problems[key] || '' }));
    try {
      if (key === 'gstin') {
        const g = problems.gstin ? null : await checkGstin();
        if (g) setFieldErrors((prev) => ({ ...prev, gstin: g }));
        return;
      }
      if (problems[key]) {
        if (key === 'phone' || key === 'email') setClientWarnings((w) => ({ ...w, [key]: '' }));
        return;
      }
      if (client.name.trim() || client.phone.trim() || client.email.trim()) await lookupClientDuplicates();
    } catch {
      /* checked again on Next */
    }
  }

  async function checkClient(): Promise<string | null> {
    if (client.existing) return null;
    const problems = clientFieldProblems();
    setFieldErrors(problems);
    const first = Object.values(problems).find(Boolean);
    if (first) return first;
    const gst = await checkGstin();
    if (gst) {
      setFieldErrors((prev) => ({ ...prev, gstin: gst }));
      return gst;
    }
    const { exact, similar } = await lookupClientDuplicates();
    if (exact.length) return 'This mobile number or email is already used by another client. A client is unique: use the existing client below, or change the mobile number / email.';
    if (similar.length) return 'Clients with a similar name exist. Use one of them, or continue with a new client.';
    return null;
  }

  /** The contact form with the client's company name (locked). */
  const contactValues: ContactFormValues = { ...contact.values, companyName: clientName };

  /** "Use existing contact": only a contact of this client's company can be linked to it. */
  function useExistingContact(c: PersonContact) {
    if (c.companyName && norm(c.companyName) !== norm(clientName)) {
      setError(`${c.name} belongs to another company (${c.companyName}). Only a contact of ${clientName} can be used here: change that contact's company first, or use different details.`);
      return;
    }
    setContact((s) => ({ ...s, existing: { id: c._id, name: c.name } }));
    contactDupes.clear();
    setError('');
  }

  async function checkContact(): Promise<string | null> {
    if (contact.existing) return null;
    // The Create Contact page's rules: name, email, mobile (country aware), company name, job title; PAN format.
    const problem = validateContactForm(contactValues, { requireReachability: true, requireJobTitle: true });
    if (problem) return problem;
    const dupes = await contactDupes.checkValues(contactValues);
    if (dupes && dupes.length) return 'A contact with this email, mobile or PAN already exists. A contact is unique: use the existing contact shown above.';
    return null;
  }

  async function loadPreview() {
    setPreview(null);
    const res = await crmApi.guidedInvoicePreview(draftRef.current);
    const data = res.data;
    if (!data || data.available === false) {
      setError((data?.errors || []).slice(0, 8).join(' · ') || `The ${forQuote ? 'quotation' : 'invoice'} lines could not be prepared.`);
      return;
    }
    setPreview(data);
    setIncluded((prev) => Object.fromEntries((data.lines || []).map((l, i) => [i, prev[i] !== undefined ? prev[i] : l.selected !== false])));
    setPrices((prev) => Object.fromEntries((data.lines || []).map((l, i) => [i, prev[i] !== undefined ? prev[i] : Number(l.unitPrice) > 0 ? String(l.unitPrice) : ''])));
  }

  async function next() {
    setError('');
    setBusy(true);
    try {
      let problem: string | null = null;
      if (step.key === 'client') problem = await checkClient();
      else if (step.key === 'contact') problem = await checkContact();
      else if (step.ext) {
        const check = validators.current[step.ext.id];
        problem = check ? await check() : null;
        if (!problem) {
          const res = await crmApi.guidedInvoiceCheck(draftRef.current, step.ext.id);
          const errors = res.data?.errors || [];
          problem = errors.length ? errors.slice(0, 8).join(' · ') : null;
        }
      }
      if (problem) {
        setError(problem);
        return;
      }
      setClientChoices(null);
      setFieldErrors({});
      const nextIndex = index + 1;
      setIndex(nextIndex);
      if (steps[nextIndex]?.key === 'invoice') await loadPreview();
    } catch (err) {
      setError(errorOf(err, 'This step could not be checked.'));
    } finally {
      setBusy(false);
    }
  }

  function back() {
    setError('');
    setIndex((i) => Math.max(0, i - 1));
  }

  /* ---------------------------------------------------------------------- pricing */

  const lines: SalesFlowLine[] = preview?.lines || [];
  const priced = lines.map((l, i) => {
    const rate = Number(prices[i]);
    const qty = Number(l.quantity) || 1;
    const amount = included[i] && Number.isFinite(rate) ? rate * qty : 0;
    return { amount, tax: (amount * (Number(l.tax) || 0)) / 100 };
  });
  const subtotal = priced.reduce((s, p) => s + p.amount, 0);
  const taxTotal = priced.reduce((s, p) => s + p.tax, 0);
  const money = (n: number) => `${currency} ${n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  /** The saved trip's lines (the server's own) with the prices typed on the preview lines. */
  function pricedLinesFrom(real: SalesFlowLine[]) {
    const used = new Set<number>();
    const out: Array<Record<string, unknown>> = [];
    real.forEach((line, ri) => {
      let pi = lines.findIndex((p, i) => !used.has(i) && p.name === line.name && (p.serviceType || '') === (line.serviceType || '') && (p.unit || '') === (line.unit || ''));
      if (pi < 0 && ri < lines.length && !used.has(ri)) pi = ri;
      if (pi < 0) return;
      used.add(pi);
      if (!included[pi]) return;
      out.push({
        name: line.name,
        description: line.description || line.name,
        qty: Number(line.quantity) || 1,
        rate: Number(prices[pi]) || 0,
        tax: Number(line.tax) || 0,
        unit: line.unit || undefined,
        sourceRef: line.sourceRef || undefined,
        group: line.group || undefined,
        sac: line.sac || undefined,
        serviceType: line.serviceType || undefined,
        extra: line.extra || {},
      });
    });
    return out;
  }

  const mark = (patch: Done) => {
    doneRef.current = { ...doneRef.current, ...patch };
    setDone(doneRef.current);
  };

  async function create() {
    setError('');
    const chosen = lines.map((_, i) => i).filter((i) => included[i]);
    if (!chosen.length) return setError('Keep at least one line.');
    const unpriced = chosen.filter((i) => !(Number(prices[i]) > 0));
    if (unpriced.length) return setError(`Enter a price for every line (${unpriced.map((i) => lines[i].name).slice(0, 4).join(', ')}).`);
    setBusy(true);
    try {
      const d = doneRef.current;
      // 1. Client
      let clientId = d.clientId || '';
      let state = client.existing ? client.existing.state : client.state;
      if (!clientId) {
        if (client.existing) clientId = client.existing.id;
        else {
          const gstin = client.gstin.trim().toUpperCase();
          const res = await crmApi.createClient({
            name: client.name.trim(),
            phone: client.phone.trim(),
            ...(client.email.trim() ? { email: client.email.trim() } : {}),
            billingAddress: { state: client.state, country: 'India' },
            ...(gstin ? { gst: { gstin } } : {}),
          } as Parameters<typeof crmApi.createClient>[0]);
          clientId = res.data._id;
        }
        mark({ clientId });
      }
      if (client.existing && !state) {
        const res = await crmApi.getClient(clientId).catch(() => null);
        state = String((res?.data as { billingAddress?: { state?: string } } | undefined)?.billingAddress?.state || '');
      }
      // 2. Contact person (company name = the client's)
      let contactId = d.contactId || '';
      if (!contactId) {
        if (contact.existing) contactId = contact.existing.id;
        else {
          const res = await crmApi.createContact({
            ...contactFormToInput(contactValues),
            companyName: clientName,
            requireAll: true,
          });
          contactId = res.data._id;
        }
        mark({ contactId });
      }
      // 3. The contact on the client (not twice)
      if (!d.linked) {
        const rows = (await crmApi.getClientContacts(clientId).catch(() => null))?.data || [];
        if (!rows.some((r) => String((r as { personContactId?: string | null }).personContactId || '') === contactId)) {
          await crmApi.addClientContact(clientId, {
            personContactId: contactId,
            name: contact.existing ? contact.existing.name : contactValues.name.trim(),
            email: contact.existing ? undefined : contactValues.email.trim(),
            phone: contact.existing ? undefined : contactValues.phone.trim(),
            designation: contact.existing ? undefined : contactValues.jobTitle.trim(),
            isPrimary: !client.existing,
            sameCompanyOnly: true,
          } as Parameters<typeof crmApi.addClientContact>[1]);
        }
        mark({ linked: true });
      }
      // 4. The extension saves its steps (the trip and its travellers)
      let leadId = d.leadId || '';
      if (!leadId) {
        leadId = (await crmApi.guidedInvoiceCommit(clientId, draftRef.current)).data.leadId;
        mark({ leadId });
      }
      // 5. Quotation (full payment), lines as the server builds them, with the typed prices
      let quotationId = d.quotationId || '';
      if (!quotationId) {
        const real = (await crmApi.getQuotationPrefill({ leadId })).data;
        if (!real || !real.available) throw new Error(real?.message || 'The trip lines could not be loaded.');
        const lineItems = pricedLinesFrom(real.lines || []);
        if (!lineItems.length) throw new Error(`The saved trip has no lines to ${forQuote ? 'quote' : 'invoice'}.`);
        const issueDate = today();
        // CRM 3.64.5: the extension's Valid Till (after the issue date, or "valid today only" for a trip starting
        // today); without one the server uses the default validity inside the extension's limit.
        const validTill = real.validTill && real.validTill >= issueDate ? real.validTill : undefined;
        const payload = {
          recipientType: 'client',
          clientId,
          leadId,
          shippingState: state || '',
          issueDate,
          validTill,
          currency,
          taxCalculation: 'after_discount',
          title: real.title || preview?.title || (forQuote ? 'Quotation' : 'Invoice'),
          description: real.description || '',
          lineItems,
          discountType: 'percent',
          discountValue: 0,
          shippingCharge: 0,
          recipientNotes: '',
          sections: (real.sections || []).map((s) => ({ title: s.title, body: s.body })).filter((s) => s.title && s.body),
          ...(real.placeOfSupply !== undefined ? { placeOfSupply: real.placeOfSupply } : {}),
          ...(real.tcsRuleKey ? { tcsRuleKey: real.tcsRuleKey } : {}),
          // Invoice: full payment only. Quotation: the normal default; staff may change the term on the Draft.
          ...(features.proformaAdvance && !forQuote ? { paymentType: 'full', advanceMode: 'percent', advanceValue: 0 } : {}),
        };
        quotationId = (await crmApi.createQuotation(payload as unknown as QuotationCreateInput)).data._id;
        mark({ quotationId });
        if (salesFlow.quotationForm?.savedRoute) await notifySalesFlowSaved('quotation', quotationId).catch(() => null);
      }
      // CRM 3.64.10: Create Quotation from Scratch stops here — the quotation stays a Draft.
      if (forQuote) {
        window.dispatchEvent(new CustomEvent('crm-toast', { detail: { message: 'Quotation created as Draft. Check it, then send it to the client.', kind: 'success' } }));
        navigate(`/quotations/${quotationId}`);
        return;
      }
      // 6. Staff confirms the sale (audited)
      if (!d.confirmed) {
        await crmApi.staffConfirmQuotation(quotationId);
        mark({ confirmed: true });
      }
      // 7. The tax invoice
      let invoiceId = d.invoiceId || '';
      if (!invoiceId) {
        invoiceId = (await crmApi.convertQuotationToInvoice(quotationId)).data._id;
        mark({ invoiceId });
      }
      // CRM 3.64.9: the extension's follow-up (Travel: a draft itinerary). Never stops the wizard.
      let followUp = '';
      try {
        const after = (await crmApi.guidedInvoiceAfter({ quotationId, invoiceId, leadId })).data;
        if (after && !after.skipped) followUp = after.ok ? after.message || '' : `Follow-up not done: ${after.message || 'unknown reason'}`;
      } catch {
        followUp = '';
      }
      window.dispatchEvent(new CustomEvent('crm-toast', { detail: { message: followUp ? `Invoice created. ${followUp}` : 'Invoice created', kind: 'success' } }));
      navigate(`/invoices/${invoiceId}`);
    } catch (err) {
      setError(`${errorOf(err, 'Saving stopped.')} — fix it and click Retry: the steps already saved are kept and not made twice.`);
    } finally {
      setBusy(false);
    }
  }

  /* ----------------------------------------------------------------------- views */

  const choiceList = (items: Choice[], label: string, onPick: (c: Choice) => void) => (
    <ul className="m-0 mt-2 flex list-none flex-col gap-1.5 p-0">
      {items.map((c, i) => (
        <li key={c.id || `row-${i}`} className="flex items-center justify-between gap-3 rounded-lg border border-zinc-200 px-3 py-2 dark:border-zinc-700">
          <span className="min-w-0 text-xs">
            <strong className="block text-zinc-900 dark:text-zinc-100">{c.title}</strong>
            <span className="text-zinc-500">{c.detail}</span>
          </span>
          {c.id ? (
            <button type="button" className={btnGhost} onClick={() => onPick(c)}>
              {label}
            </button>
          ) : null}
        </li>
      ))}
    </ul>
  );

  const clientView = client.existing ? (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm dark:border-emerald-900 dark:bg-emerald-950/40">
      <span>
        Existing client: <strong>{client.existing.name}</strong>
      </span>
      {!started && (
        <button type="button" className={btnGhost} onClick={() => setClient((c) => ({ ...c, existing: null }))}>
          Change
        </button>
      )}
    </div>
  ) : (
    <>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Label text="Company name" required error={fieldErrors.name}>
          <input className={field} value={client.name} maxLength={160} onChange={(e) => setClient({ ...client, name: e.target.value })} onBlur={() => void onClientBlur('name')} />
        </Label>
        <Label text="Mobile no." required error={fieldErrors.phone} warning={clientWarnings.phone} hint="Country dial code with mobile number. One client per mobile number.">
          <PhoneNumberField
            value={client.phone}
            onChange={(phone) => { setClient((c) => ({ ...c, phone })); setClientWarnings((w) => ({ ...w, phone: '' })); }}
            onBlur={() => void onClientBlur('phone')}
            inputClassName={field}
          />
        </Label>
        <Label text="Email" error={fieldErrors.email} warning={clientWarnings.email} hint="Optional. One client per email.">
          <input className={field} type="email" value={client.email} maxLength={120} onChange={(e) => { setClient({ ...client, email: e.target.value }); setClientWarnings((w) => ({ ...w, email: '' })); }} onBlur={() => void onClientBlur('email')} />
        </Label>
        <Label text="State" required error={fieldErrors.state} hint="Decides the GST type (CGST + SGST or IGST) on the invoice.">
          <select className={field} value={client.state} onChange={(e) => { setClient({ ...client, state: e.target.value }); setFieldErrors((p) => ({ ...p, state: '' })); }}>
            <option value="">Select…</option>
            {INDIAN_STATES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Label>
        <Label
          text="GSTIN"
          error={fieldErrors.gstin}
          hint={gstCheck && gstCheck.ok && gstCheck.gstin === client.gstin.trim().toUpperCase() ? `Valid GSTIN${gstCheck.state ? ` · ${gstCheck.state}` : ''}` : 'Optional. For a GST-registered company (checksum checked; the state is filled from it).'}
        >
          <input
            className={`${field} font-mono uppercase`}
            value={client.gstin}
            maxLength={15}
            onChange={(e) => { setClient({ ...client, gstin: e.target.value.toUpperCase().replace(/\s+/g, '') }); setGstCheck(null); }}
            onBlur={() => void onClientBlur('gstin')}
          />
        </Label>
      </div>
      {clientChoices && (clientChoices.exact.length || clientChoices.similar.length) ? (
        <div className="mt-3">
          <p className="m-0 text-xs font-semibold text-amber-800">
            {clientChoices.exact.length ? 'This client already exists (same mobile number or email). Use it:' : 'Clients with a similar name:'}
          </p>
          {choiceList([...clientChoices.exact, ...clientChoices.similar], 'Use this client', (c) => {
            setClient((s) => ({ ...s, existing: { id: c.id, name: c.title, state: '' } }));
            setClientChoices(null);
            setClientWarnings({});
            setFieldErrors({});
            setError('');
          })}
          {!clientChoices.exact.length ? (
            <button type="button" className={`${btnGhost} mt-2`} onClick={() => { setClientChoices(null); setError(''); setIndex(1); }}>
              Continue with a new client
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );

  const contactView = contact.existing ? (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm dark:border-emerald-900 dark:bg-emerald-950/40">
      <span>
        Existing contact: <strong>{contact.existing.name}</strong>
      </span>
      {!started && (
        <button type="button" className={btnGhost} onClick={() => setContact((c) => ({ ...c, existing: null }))}>
          Change
        </button>
      )}
    </div>
  ) : (
    <div className="flex flex-col gap-3">
      <ContactDuplicateBanner
        duplicates={contactDupes.duplicates}
        checking={contactDupes.checking}
        onUseContact={useExistingContact}
        actionLabel="Use existing contact"
        option1Title="Use the existing contact"
        title="Matching contact found"
        description={
          <>
            Same <strong>email</strong>, <strong>mobile</strong> or <strong>PAN</strong> already exists. A contact is unique: use the existing one, or change the details.
          </>
        }
        onDismiss={contactDupes.clear}
      />
      <ContactFormFields
        values={contactValues}
        onChange={(patch) => setContact((s) => ({ ...s, values: { ...s.values, ...patch } }))}
        onFieldBlur={(vals) => void contactDupes.checkValues(vals)}
        onUploadError={setError}
        requireReachability
        requireJobTitle
        companyLocked
      />
      <p className="m-0 text-[11px] text-zinc-500">Company name is taken from the client (step 1). PAN is stored encrypted and shown masked.</p>
    </div>
  );

  const invoiceView = !preview ? (
    <p className="text-sm text-zinc-500">{busy ? 'Preparing the lines…' : 'The lines could not be prepared. Go back and check the steps.'}</p>
  ) : (
    <div className="flex flex-col gap-3">
      {preview.summary && preview.summary.length ? (
        <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-zinc-600">
          {preview.summary.map((s) => (
            <span key={s.label}>
              <span className="text-zinc-400">{s.label}:</span> <strong className="text-zinc-800 dark:text-zinc-200">{s.value}</strong>
            </span>
          ))}
        </div>
      ) : null}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[640px] text-left text-xs">
          <thead>
            <tr className="border-b border-zinc-200 text-[11px] uppercase text-zinc-500">
              <th className="px-2 py-2">Include</th>
              <th className="px-2 py-2">Service</th>
              <th className="px-2 py-2">Qty</th>
              <th className="px-2 py-2">Tax</th>
              <th className="px-2 py-2">Price per unit *</th>
              <th className="px-2 py-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((l, i) => (
              <tr key={`${l.name}-${i}`} className="border-b border-zinc-100 align-top dark:border-zinc-800">
                <td className="px-2 py-2">
                  <input type="checkbox" checked={Boolean(included[i])} disabled={Boolean(done.quotationId)} onChange={(e) => setIncluded({ ...included, [i]: e.target.checked })} />
                </td>
                <td className="px-2 py-2">
                  <strong className="block text-zinc-900 dark:text-zinc-100">{l.name}</strong>
                  {l.description && l.description !== l.name ? <span className="text-zinc-500">{l.description}</span> : null}
                </td>
                <td className="px-2 py-2 whitespace-nowrap">
                  {l.quantity} {l.unit || ''}
                </td>
                <td className="px-2 py-2">{Number(l.tax) || 0}%</td>
                <td className="px-2 py-2">
                  <input
                    className={`${field} w-32`}
                    type="number"
                    min={0}
                    step="0.01"
                    value={prices[i] || ''}
                    disabled={!included[i] || Boolean(done.quotationId)}
                    onChange={(e) => setPrices({ ...prices, [i]: e.target.value })}
                  />
                </td>
                <td className="px-2 py-2 text-right whitespace-nowrap">{money(priced[i]?.amount || 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="ml-auto flex w-full max-w-xs flex-col gap-1 text-sm">
        <div className="flex justify-between"><span className="text-zinc-500">Subtotal</span><span>{money(subtotal)}</span></div>
        <div className="flex justify-between"><span className="text-zinc-500">GST (estimate)</span><span>{money(taxTotal)}</span></div>
        <div className="flex justify-between border-t border-zinc-200 pt-1 font-semibold"><span>Total</span><span>{money(subtotal + taxTotal)}</span></div>
      </div>
      {forQuote ? (
        <p className="m-0 text-xs text-zinc-500">
          The quotation is saved as a <strong>Draft</strong>. You can change the payment term and the details on it, then send it to the client. The exact GST split is worked out on the quotation.
        </p>
      ) : (
      <p className="m-0 text-xs text-zinc-500">
        Payment term: <strong>full payment only</strong> (no advance). The tax invoice is created unpaid; it is paid when the payment is recorded. The exact GST split is worked out on the invoice.
      </p>
      )}
      {(preview.warnings || []).length ? (
        <ul className="m-0 list-disc pl-5 text-xs text-amber-700">{(preview.warnings || []).map((w) => <li key={w}>{w}</li>)}</ul>
      ) : null}
    </div>
  );

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-4 p-4 sm:p-6" data-testid={forQuote ? 'guided-quotation-page' : 'guided-invoice-page'}>
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="m-0 text-lg font-bold text-zinc-950 dark:text-zinc-50">{forQuote ? 'Create Direct Quotation' : guided.title || guided.label}</h1>
          <p className="m-0 text-xs text-zinc-500">Nothing is saved until you click Create on the last step.</p>
        </div>
        <button type="button" className={btnGhost} onClick={() => navigate(backTo)} disabled={busy}>
          Cancel
        </button>
      </header>

      <ol className="m-0 flex list-none flex-wrap gap-2 p-0" aria-label="Steps">
        {steps.map((s, i) => (
          <li
            key={s.key}
            className={`rounded-full border px-3 py-1 text-xs font-semibold ${i === index ? 'border-zinc-950 bg-zinc-950 text-white' : i < index ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-zinc-300 text-zinc-500'}`}
          >
            {i + 1}. {s.title}
          </li>
        ))}
      </ol>

      <section className="rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <h2 className="m-0 mb-3 text-sm font-bold text-zinc-950 dark:text-zinc-50">
          Step {index + 1} · {step.title}
        </h2>
        {step.key === 'client' && clientView}
        {step.key === 'contact' && contactView}
        {step.ext && <ExtensionMount key={step.ext.slot} slot={step.ext.slot} wizard={wizards[step.ext.id]} />}
        {step.key === 'invoice' && invoiceView}
      </section>

      {started ? (
        <ul className="m-0 flex list-none flex-wrap gap-2 p-0 text-xs">
          {PROGRESS.map(([key, label]) => (
            <li key={key} className={`rounded-full border px-2.5 py-1 ${done[key] ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-zinc-300 text-zinc-500'}`}>
              {done[key] ? '✓ ' : ''}
              {label}
            </li>
          ))}
        </ul>
      ) : null}

      {error ? (
        <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
          {error}
        </div>
      ) : null}

      <div className="flex flex-wrap justify-between gap-2">
        <button type="button" className={btnGhost} onClick={back} disabled={busy || index === 0 || started}>
          ← Back
        </button>
        {step.key === 'invoice' ? (
          <button type="button" className={btnPrimary} onClick={() => void create()} disabled={busy || !preview}>
            {busy ? 'Saving…' : started ? 'Retry' : forQuote ? 'Create Quotation' : 'Create Invoice'}
          </button>
        ) : (
          <button type="button" className={btnPrimary} onClick={() => void next()} disabled={busy}>
            {busy ? 'Checking…' : 'Next →'}
          </button>
        )}
      </div>
    </div>
  );
};

export default GuidedInvoicePage;
