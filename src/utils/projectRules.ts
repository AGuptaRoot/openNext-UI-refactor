import { ApiError } from '../services/api';

/**
 * CRM 3.81.0 — screen side of the project hours and date rules. The server is the real guard (workspace time zone);
 * these helpers only stop obvious mistakes early and read the server's "hours exceeded" answer.
 */

export interface ProjectHoursExceeded {
  message: string;
  projectHours: number;
  otherTasksHours: number;
  taskHours: number;
  newTotal: number;
  canApprove: boolean;
}

/** The 409 PROJECT_HOURS_EXCEEDED answer, or null for any other error. */
export function readProjectHoursExceeded(error: unknown): ProjectHoursExceeded | null {
  if (!(error instanceof ApiError) || error.code !== 'PROJECT_HOURS_EXCEEDED') return null;
  const data = (error.data && typeof error.data === 'object' ? error.data : {}) as Record<string, unknown>;
  const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
  return {
    message: error.message,
    projectHours: num(data.projectHours),
    otherTasksHours: num(data.otherTasksHours),
    taskHours: num(data.taskHours),
    newTotal: num(data.newTotal),
    canApprove: data.canApprove === true,
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Today as 'YYYY-MM-DD' (this device's calendar day). */
export function todayDateInput(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** 'YYYY-MM-DD' of a stored date / date input / datetime-local value ('' when empty). */
export function dayOf(value?: string | null): string {
  if (!value) return '';
  const text = String(value);
  if (/^\d{4}-\d{2}-\d{2}($|T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?$)/.test(text)) return text.slice(0, 10);
  const d = new Date(text);
  if (Number.isNaN(d.getTime())) return '';
  // Stored date-only values are UTC midnight: keep their UTC day.
  if (d.getUTCHours() === 0 && d.getUTCMinutes() === 0 && d.getUTCSeconds() === 0) return d.toISOString().slice(0, 10);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** '2026-12-31' → '31 Dec 2026' */
export function formatDay(day: string): string {
  if (!day) return '';
  const [y, m, d] = day.split('-').map(Number);
  return `${d} ${MONTHS[m - 1] || ''} ${y}`;
}

/**
 * A datetime-local value ('2026-12-31T18:00') as a full ISO instant, so the server stores the time the user picked
 * (not the same clock time in the server's zone). Other values are returned unchanged.
 */
export function localDateTimeToIso(value?: string | null): string | null {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(value)) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? value : d.toISOString();
  }
  return value;
}

interface ProjectDates {
  startDate?: string | null;
  deadline?: string | null;
}

/**
 * The first broken task date rule, or '' when fine. `changed` = which dates were set / changed by the user (an old
 * date that was not touched is never checked).
 */
export function taskDateProblem(
  start: string | null | undefined,
  due: string | null | undefined,
  project: ProjectDates | null | undefined,
  changed: { start: boolean; due: boolean } = { start: true, due: true }
): string {
  const startDay = dayOf(start);
  const dueDay = dayOf(due);
  const today = todayDateInput();
  const pStart = dayOf(project?.startDate);
  const pEnd = dayOf(project?.deadline);
  if (changed.due && dueDay && dueDay < today) return `Task due date cannot be in the past (today is ${formatDay(today)}).`;
  if ((changed.start || changed.due) && startDay && dueDay && dueDay < startDay) {
    return `Task due date (${formatDay(dueDay)}) cannot be before the task start date (${formatDay(startDay)}).`;
  }
  if (changed.due && dueDay && pEnd && dueDay > pEnd) {
    return `Task due date cannot be after the project due date (${formatDay(pEnd)}).`;
  }
  const outside = (day: string) => Boolean(day && ((pStart && day < pStart) || (pEnd && day > pEnd)));
  if ((changed.start && outside(startDay)) || (changed.due && outside(dueDay))) {
    const range = pStart && pEnd ? `${formatDay(pStart)} – ${formatDay(pEnd)}` : pStart ? `from ${formatDay(pStart)}` : `until ${formatDay(pEnd)}`;
    return `Task dates must be within the project dates (${range}).`;
  }
  return '';
}

/** The first broken project date rule, or ''. `isNew` = creating a project (start may not be in the past). */
export function projectDateProblem(
  start: string | null | undefined,
  due: string | null | undefined,
  options: { isNew: boolean; startChanged?: boolean; dueChanged?: boolean }
): string {
  const startDay = dayOf(start);
  const dueDay = dayOf(due);
  const today = todayDateInput();
  const startChanged = options.isNew || Boolean(options.startChanged);
  const dueChanged = options.isNew || Boolean(options.dueChanged);
  if (options.isNew && startDay && startDay < today) return `Project start date cannot be in the past (today is ${formatDay(today)}).`;
  if (dueChanged && dueDay && dueDay < today) return `Project due date cannot be in the past (today is ${formatDay(today)}).`;
  if ((startChanged || dueChanged) && startDay && dueDay && dueDay < startDay) {
    return `Project due date (${formatDay(dueDay)}) cannot be before the project start date (${formatDay(startDay)}).`;
  }
  return '';
}

/** min / max for a task date picker inside the project dates (never before today for a new date). */
export function taskDateLimits(project: ProjectDates | null | undefined): { min: string; max?: string } {
  const today = todayDateInput();
  const pStart = dayOf(project?.startDate);
  const pEnd = dayOf(project?.deadline);
  return { min: pStart && pStart > today ? pStart : today, max: pEnd || undefined };
}
