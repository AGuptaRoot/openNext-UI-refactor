import React, { useMemo, useState } from 'react';
import CloseIcon from '@mui/icons-material/Close';
import ScheduleIcon from '@mui/icons-material/Schedule';
import { SHIFT_DAY_NAMES, formatMinutes, type ShiftInfo, type ShiftInput } from '../../types/shifts';

/**
 * CRM 3.82.0: set a shift (a role default or one employee's own shift): start, end, optional break,
 * working days (the rest are weekly off). Daily working hours are worked out: (end − start) − break.
 */
interface ShiftEditorModalProps {
  title: string;
  subtitle?: string;
  initial: ShiftInfo | null;
  saving?: boolean;
  error?: string;
  onSave: (input: ShiftInput) => void;
  onClose: () => void;
}

const toMin = (hhmm: string): number | null => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};
const forward = (from: number, to: number) => (((to - from) % 1440) + 1440) % 1440;

/** The same maths as the server (shift.service normalizeInput / describe). */
export function previewShift(input: ShiftInput): { error: string; dailyMinutes: number; overnight: boolean } {
  const s = toMin(input.shiftStart);
  const e = toMin(input.shiftEnd);
  if (s === null || e === null) return { error: 'Enter the shift start and end.', dailyMinutes: 0, overnight: false };
  const span = forward(s, e);
  if (span < 30) return { error: 'The shift must be at least 30 minutes long.', dailyMinutes: 0, overnight: false };
  let breakMinutes = 0;
  if (Boolean(input.breakStart) !== Boolean(input.breakEnd)) {
    return { error: 'Give both the break start and the break end, or neither.', dailyMinutes: 0, overnight: false };
  }
  if (input.breakStart) {
    const bs = forward(s, toMin(input.breakStart) ?? -1);
    const be = forward(s, toMin(input.breakEnd) ?? -1);
    if (!(bs > 0 && be > bs && be < span)) return { error: 'The break must be inside the shift.', dailyMinutes: 0, overnight: false };
    breakMinutes = be - bs;
  }
  if (!input.workingDays.length) return { error: 'Pick at least one working day.', dailyMinutes: 0, overnight: false };
  return { error: '', dailyMinutes: span - breakMinutes, overnight: s + span > 1440 };
}

const field = 'h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-zinc-500';

const ShiftEditorModal: React.FC<ShiftEditorModalProps> = ({ title, subtitle, initial, saving = false, error = '', onSave, onClose }) => {
  const [input, setInput] = useState<ShiftInput>({
    shiftStart: initial?.shiftStart || '10:00',
    shiftEnd: initial?.shiftEnd || '19:00',
    breakStart: initial ? initial.breakStart : '13:00',
    breakEnd: initial ? initial.breakEnd : '14:00',
    workingDays: initial?.workingDays?.length ? initial.workingDays : [1, 2, 3, 4, 5, 6],
  });
  const preview = useMemo(() => previewShift(input), [input]);
  const set = (k: keyof ShiftInput, v: string) => setInput((prev) => ({ ...prev, [k]: v }));
  const toggleDay = (d: number) =>
    setInput((prev) => ({
      ...prev,
      workingDays: prev.workingDays.includes(d) ? prev.workingDays.filter((x) => x !== d) : [...prev.workingDays, d].sort((a, b) => a - b),
    }));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="shift-editor-title">
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
              <ScheduleIcon sx={{ fontSize: 20 }} />
            </span>
            <div>
              <h2 id="shift-editor-title" className="m-0 text-base font-bold text-zinc-950">{title}</h2>
              {subtitle && <p className="m-0 text-xs text-zinc-500">{subtitle}</p>}
            </div>
          </div>
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700" aria-label="Close">
            <CloseIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase text-zinc-500">Shift start</span>
            <input type="time" className={field} value={input.shiftStart} onChange={(e) => set('shiftStart', e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase text-zinc-500">Shift end</span>
            <input type="time" className={field} value={input.shiftEnd} onChange={(e) => set('shiftEnd', e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase text-zinc-500">Break start</span>
            <input type="time" className={field} value={input.breakStart} onChange={(e) => set('breakStart', e.target.value)} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold uppercase text-zinc-500">Break end</span>
            <input type="time" className={field} value={input.breakEnd} onChange={(e) => set('breakEnd', e.target.value)} />
          </label>
        </div>
        {(input.breakStart || input.breakEnd) && (
          <button
            type="button"
            onClick={() => setInput((prev) => ({ ...prev, breakStart: '', breakEnd: '' }))}
            className="mt-1.5 cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-zinc-500 underline hover:text-zinc-800"
          >
            No break
          </button>
        )}

        <div className="mt-4">
          <span className="text-[11px] font-semibold uppercase text-zinc-500">Working days (the others are weekly off)</span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5, 6, 0].map((d) => {
              const on = input.workingDays.includes(d);
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleDay(d)}
                  className={`h-9 min-w-[52px] cursor-pointer rounded-lg border px-2 text-xs font-semibold ${
                    on ? 'border-zinc-950 bg-zinc-950 text-white' : 'border-zinc-300 bg-white text-zinc-500'
                  }`}
                >
                  {SHIFT_DAY_NAMES[d]}
                  <span className="block text-[10px] font-normal">{on ? 'Work' : 'Off'}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-4 rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2.5 text-sm">
          {preview.error ? (
            <span className="text-red-700">{preview.error}</span>
          ) : (
            <span className="text-zinc-800">
              Daily working hours: <strong>{formatMinutes(preview.dailyMinutes)}</strong>
              {preview.overnight ? ' · ends the next day' : ''}
            </span>
          )}
        </div>
        {error && <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>}

        <div className="mt-5 flex items-center justify-end gap-2.5">
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50">
            Cancel
          </button>
          <button
            type="button"
            disabled={saving || Boolean(preview.error)}
            onClick={() => onSave(input)}
            className="cursor-pointer rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save shift'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ShiftEditorModal;
