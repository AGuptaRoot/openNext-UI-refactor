/** CRM 3.82.0 — work shifts (Project Delivery → Shifts) and the shift work report. */

export interface ShiftInfo {
  source: 'user' | 'role' | 'project';
  role?: string;
  shiftStart: string;
  shiftEnd: string;
  breakStart: string;
  breakEnd: string;
  workingDays: number[];
  weeklyOffDays: number[];
  overnight: boolean;
  spanMinutes: number;
  breakMinutes: number;
  breakOffset: { from: number; to: number } | null;
  dailyMinutes: number;
  dailyHours: number;
  label: string;
  daysLabel: string;
}

export interface ShiftInput {
  shiftStart: string;
  shiftEnd: string;
  breakStart: string;
  breakEnd: string;
  workingDays: number[];
}

export interface ShiftRoleRow {
  key: string;
  label: string;
  shift: ShiftInfo | null;
}

export interface ShiftEmployeeRow {
  userId: string;
  name: string;
  role: string;
  roleLabel: string;
  designation: string;
  override: ShiftInfo | null;
  shift: ShiftInfo | null;
}

export interface ShiftOverview {
  canEdit: boolean;
  roles: ShiftRoleRow[];
  employees: ShiftEmployeeRow[];
  truncated: boolean;
}

export type ShiftNowStatus = 'Working' | 'On shift, no timer' | 'On break' | 'Off shift' | 'No shift';

export interface TeamTodayRow {
  userId: string;
  name: string;
  status: ShiftNowStatus;
  shift: { label: string; source: string; breakStart: string; breakEnd: string } | null;
  day: {
    date: string;
    status: string;
    firstStart: string;
    insideMinutes: number;
    gapMinutes: number;
    lateMinutes: number;
    plannedMinutes: number;
  };
}

export interface TeamToday {
  date: string;
  timeZone: string;
  graceMinutes: number;
  generatedAt: string;
  counts: Record<ShiftNowStatus, number>;
  items: TeamTodayRow[];
}

export interface ShiftDayRow {
  date: string;
  weekday: number;
  workingDay: boolean;
  status: 'Weekly off' | 'No shift' | 'Upcoming' | 'Not started' | 'No work logged' | 'In progress' | 'Worked' | string;
  firstStart: string;
  lastStop: string;
  running: boolean;
  manualMinutes: number;
  workedMinutes: number;
  plannedMinutes: number;
  insideMinutes: number;
  breakWorkedMinutes: number;
  outsideMinutes: number;
  gapMinutes: number;
  lateMinutes: number;
  earlyMinutes: number;
  segments: { from: number; to: number }[];
}

export interface ShiftReportSection {
  schedule: ShiftInfo | null;
  timeZone: string;
  graceMinutes: number;
  days: ShiftDayRow[];
  totals: {
    workingDays: number;
    weeklyOffDays: number;
    workedDays: number;
    noWorkDays: number;
    lateDays: number;
    earlyDays: number;
    plannedMinutes: number;
    insideMinutes: number;
    breakWorkedMinutes: number;
    outsideMinutes: number;
    gapMinutes: number;
    lateMinutes: number;
    earlyMinutes: number;
    manualMinutes: number;
    workedMinutes: number;
  };
}

export const SHIFT_DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** 425 → "7h 05m" */
export function formatMinutes(minutes: number): string {
  const m = Math.max(0, Math.round(Number(minutes) || 0));
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (!h) return `${r}m`;
  return `${h}h ${String(r).padStart(2, '0')}m`;
}
