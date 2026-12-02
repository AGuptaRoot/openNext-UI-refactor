import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import type { ShiftInfo } from '../../types/shifts';

/**
 * CRM 3.63.0 — a project member's shift on the Members tab: start time + hours + week days.
 * The end is worked out (10:00 + 8 h = 18:00). The CRM reminds the member to start the timer 15 minutes
 * after the shift starts (when no timer was started), and says "Your hourly shift is over" 5 minutes after
 * it ends (projects In Progress, members with an open task).
 */

export interface MemberShift {
  shiftStart?: string;
  shiftHours?: number;
  shiftDays?: number[];
}

const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DEFAULT_DAYS = [1, 2, 3, 4, 5, 6];

export function shiftEndLabel(start?: string, hours?: number): string {
  const m = /^(\d{2}):(\d{2})$/.exec(String(start || ''));
  if (!m || !hours) return '';
  const total = Number(m[1]) * 60 + Number(m[2]) + Math.round(Number(hours) * 60);
  const hh = String(Math.floor(total / 60) % 24).padStart(2, '0');
  const mm = String(total % 60).padStart(2, '0');
  return `${hh}:${mm}${total >= 1440 ? ' (next day)' : ''}`;
}

function daysLabel(days: number[]): string {
  const list = [...days].sort((a, b) => a - b);
  if (list.length === 7) return 'Every day';
  const run = list.length > 2 && list.every((d, i) => i === 0 || d === list[i - 1] + 1);
  return run ? `${DAY_NAMES[list[0]]}–${DAY_NAMES[list[list.length - 1]]}` : list.map((d) => DAY_NAMES[d]).join(', ');
}

export function shiftLabel(shift: MemberShift): string {
  if (!shift.shiftStart || !shift.shiftHours) return 'No shift';
  const days = shift.shiftDays && shift.shiftDays.length ? shift.shiftDays : DEFAULT_DAYS;
  return `${shift.shiftStart}–${shiftEndLabel(shift.shiftStart, shift.shiftHours)} (${shift.shiftHours} h) · ${daysLabel(days)}`;
}

interface Props {
  shift: MemberShift;
  canEdit: boolean;
  onSave: (shift: { shiftStart: string; shiftHours: number; shiftDays: number[] }) => Promise<void>;
}

export const MemberShiftCell: React.FC<Props> = ({ shift, canEdit, onSave }) => {
  const [editing, setEditing] = useState(false);
  const [start, setStart] = useState(shift.shiftStart || '');
  const [hours, setHours] = useState(shift.shiftHours ? String(shift.shiftHours) : '');
  const [days, setDays] = useState<number[]>(shift.shiftDays && shift.shiftDays.length ? shift.shiftDays : DEFAULT_DAYS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const open = () => {
    setStart(shift.shiftStart || '');
    setHours(shift.shiftHours ? String(shift.shiftHours) : '');
    setDays(shift.shiftDays && shift.shiftDays.length ? shift.shiftDays : DEFAULT_DAYS);
    setError('');
    setEditing(true);
  };

  const save = async (clear = false) => {
    const h = Number(hours);
    if (!clear) {
      if (!/^\d{2}:\d{2}$/.test(start)) return setError('Pick a start time.');
      if (!Number.isFinite(h) || h < 0.5 || h > 16) return setError('Hours must be 0.5 to 16.');
      if (!days.length) return setError('Pick at least one day.');
    }
    setBusy(true);
    setError('');
    try {
      await onSave(clear ? { shiftStart: '', shiftHours: 0, shiftDays: DEFAULT_DAYS } : { shiftStart: start, shiftHours: h, shiftDays: days });
      setEditing(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Shift could not be saved');
    } finally {
      setBusy(false);
    }
  };

  if (!editing) {
    return (
      <button
        type="button"
        className="text-xs text-zinc-700 bg-transparent border-none p-0 text-left cursor-pointer hover:underline disabled:no-underline disabled:cursor-default"
        disabled={!canEdit}
        onClick={open}
        title={canEdit ? 'Click to set the shift' : undefined}
      >
        {shiftLabel(shift)}
      </button>
    );
  }

  const end = shiftEndLabel(start, Number(hours));
  return (
    <div className="flex flex-col gap-1.5" data-testid="member-shift-editor">
      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="time"
          aria-label="Shift start"
          className="h-8 w-[6.5rem] px-2 text-xs border border-zinc-200 rounded-lg"
          value={start}
          onChange={(e) => setStart(e.target.value)}
        />
        <input
          type="number"
          aria-label="Shift hours"
          min={0.5}
          max={16}
          step={0.5}
          placeholder="Hours"
          className="h-8 w-20 px-2 text-xs border border-zinc-200 rounded-lg"
          value={hours}
          onChange={(e) => setHours(e.target.value)}
        />
        <span className="text-[11px] text-zinc-500">{end ? `ends ${end}` : 'h'}</span>
      </div>
      <div className="flex items-center gap-1" role="group" aria-label="Shift days">
        {DAY_LETTERS.map((letter, d) => {
          const on = days.includes(d);
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              title={DAY_NAMES[d]}
              onClick={() => setDays((list) => (on ? list.filter((x) => x !== d) : [...list, d].sort((a, b) => a - b)))}
              className={`h-7 w-7 rounded-full border text-[11px] font-semibold cursor-pointer ${on ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-300 bg-white text-zinc-600'}`}
            >
              {letter}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <button type="button" disabled={busy} className="h-8 px-2 text-[11px] font-semibold rounded-lg bg-zinc-950 text-white border-none cursor-pointer disabled:opacity-50" onClick={() => void save()}>
          {busy ? 'Saving…' : 'Save'}
        </button>
        <button type="button" disabled={busy} className="h-8 px-2 text-[11px] font-semibold rounded-lg border border-zinc-300 bg-white cursor-pointer" onClick={() => setEditing(false)}>
          Cancel
        </button>
        {shift.shiftStart && shift.shiftHours ? (
          <button type="button" disabled={busy} className="h-8 px-2 text-[11px] font-semibold rounded-lg border border-zinc-300 bg-white text-zinc-600 cursor-pointer" onClick={() => void save(true)}>
            Remove shift
          </button>
        ) : null}
      </div>
      {error ? <span className="text-[11px] text-red-700">{error}</span> : null}
    </div>
  );
};

/**
 * CRM 3.82.0 — the member's ONE shift (Shifts page → role default → old per-project shift), read only on the
 * Members tab, with a link to the Shifts page where admins and CRM Managers change it.
 */
export const MemberEffectiveShift: React.FC<{ shift: ShiftInfo | null }> = ({ shift }) => {
  const source = shift ? ({ user: 'own shift', role: 'role default', project: 'old project shift' } as Record<string, string>)[shift.source] || '' : '';
  return (
    <div className="text-xs">
      {shift ? (
        <>
          <div className="font-semibold text-zinc-900">
            {shift.label} <span className="font-normal text-zinc-500">· {Math.round(shift.dailyHours * 100) / 100} h</span>
          </div>
          <div className="text-zinc-500">
            {shift.daysLabel}
            {source ? ` · ${source}` : ''}
          </div>
        </>
      ) : (
        <span className="text-zinc-400">No shift</span>
      )}
      <Link to="/shifts?tab=employees" className="text-[11px] font-semibold text-blue-600 no-underline hover:underline">
        Edit in Shifts
      </Link>
    </div>
  );
};

export default MemberShiftCell;
