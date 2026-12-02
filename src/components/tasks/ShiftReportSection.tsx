import React from 'react';
import { SHIFT_DAY_NAMES, formatMinutes, type ShiftDayRow, type ShiftReportSection as Section } from '../../types/shifts';

/**
 * CRM 3.82.0 — the work report compared with the person's shift, from task timers only (no attendance system).
 * Daily: a timeline (shift band, break, timer pieces) and the numbers. Monthly: one row per day + totals.
 */
interface Props {
  shift: Section | null | undefined;
  period: 'day' | 'month';
  onOpenDay?: (date: string) => void;
}

const STATUS_STYLE: Record<string, string> = {
  Worked: 'bg-emerald-50 text-emerald-700',
  'In progress': 'bg-blue-50 text-blue-700',
  'No work logged': 'bg-red-50 text-red-700',
  'Not started': 'bg-amber-50 text-amber-800',
  Upcoming: 'bg-zinc-100 text-zinc-600',
  'Weekly off': 'bg-zinc-100 text-zinc-500',
  'No shift': 'bg-zinc-100 text-zinc-500',
};

const th = 'px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-500';
const td = 'px-3 py-2 align-top text-sm text-zinc-800 tabular-nums';

function Timeline({ day, spanMinutes, breakOffset, start }: { day: ShiftDayRow; spanMinutes: number; breakOffset: { from: number; to: number } | null; start: string }) {
  const from = Math.min(0, ...day.segments.map((s) => s.from)) - 30;
  const to = Math.max(spanMinutes, ...day.segments.map((s) => s.to)) + 30;
  const width = to - from;
  const pct = (m: number) => `${((m - from) / width) * 100}%`;
  const w = (a: number, b: number) => `${(Math.max(0, b - a) / width) * 100}%`;
  const [h, m] = start.split(':').map(Number);
  const clock = (offset: number) => {
    const v = (((h * 60 + m + offset) % 1440) + 1440) % 1440;
    return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
  };
  return (
    <div>
      <div className="relative h-10 rounded-lg bg-zinc-50" aria-label="Shift timeline">
        <div className="absolute top-1 h-3 rounded bg-blue-100" style={{ left: pct(0), width: w(0, spanMinutes) }} title="Shift" />
        {breakOffset && (
          <div
            className="absolute top-1 h-3 rounded"
            style={{ left: pct(breakOffset.from), width: w(breakOffset.from, breakOffset.to), background: 'repeating-linear-gradient(45deg,#e4e4e7,#e4e4e7 4px,#f4f4f5 4px,#f4f4f5 8px)' }}
            title="Break"
          />
        )}
        {day.segments.map((s, i) => (
          <div
            key={i}
            className="absolute bottom-1 h-4 rounded bg-emerald-500"
            style={{ left: pct(s.from), width: w(s.from, s.to) }}
            title={`Timer ${clock(s.from)}–${clock(s.to)}`}
          />
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[11px] text-zinc-500">
        <span>{clock(from)}</span>
        <span className="text-blue-700">Shift {clock(0)}–{clock(spanMinutes)}</span>
        <span>{clock(to)}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-zinc-500">
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-4 rounded bg-blue-100" /> Shift</span>
        {breakOffset && <span className="inline-flex items-center gap-1"><span className="h-2.5 w-4 rounded bg-zinc-200" /> Break</span>}
        <span className="inline-flex items-center gap-1"><span className="h-2.5 w-4 rounded bg-emerald-500" /> Timer running</span>
      </div>
    </div>
  );
}

const ShiftReportSection: React.FC<Props> = ({ shift, period, onOpenDay }) => {
  if (!shift) return null;
  const schedule = shift.schedule;
  const header = (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h2 className="m-0 text-sm font-bold text-zinc-900">Work against the shift</h2>
        <p className="m-0 text-xs text-zinc-500">
          {schedule
            ? `Shift ${schedule.label}${schedule.breakStart ? `, break ${schedule.breakStart}–${schedule.breakEnd}` : ''} · ${schedule.daysLabel} · ${formatMinutes(schedule.dailyMinutes)} a day`
            : 'No shift is set for this person (Shifts page).'}
        </p>
      </div>
      <p className="m-0 text-[11px] text-zinc-400">
        From task timers · {shift.timeZone} · within {shift.graceMinutes} min is not late
      </p>
    </div>
  );

  if (period === 'day') {
    const day = shift.days[0];
    if (!day) return null;
    const cards = [
      { label: 'Planned', value: formatMinutes(day.plannedMinutes), note: day.workingDay ? 'break not counted' : day.status },
      {
        label: 'First timer',
        value: day.firstStart || '—',
        note: day.lateMinutes > 0 ? `late by ${formatMinutes(day.lateMinutes)}` : day.firstStart ? 'on time' : 'no timer',
        warn: day.lateMinutes > 0,
      },
      {
        label: 'Last stop',
        value: day.running ? 'Running' : day.lastStop || '—',
        note: day.earlyMinutes > 0 ? `left ${formatMinutes(day.earlyMinutes)} early` : '',
        warn: day.earlyMinutes > 0,
      },
      { label: 'Worked in shift', value: formatMinutes(day.insideMinutes), note: day.breakWorkedMinutes ? `+ ${formatMinutes(day.breakWorkedMinutes)} in the break` : '' },
      { label: 'No timer in shift', value: formatMinutes(day.gapMinutes), note: 'break not counted', warn: day.gapMinutes > 0 },
      { label: 'Outside shift', value: formatMinutes(day.outsideMinutes), note: day.manualMinutes ? `+ ${formatMinutes(day.manualMinutes)} manual` : 'early / late / overtime' },
    ];
    return (
      <section className="flex flex-col gap-3 rounded-xl border border-zinc-300 bg-white p-5">
        {header}
        <div className="flex items-center gap-2">
          <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[day.status] || 'bg-zinc-100 text-zinc-600'}`}>{day.status}</span>
        </div>
        {schedule && day.workingDay && (
          <Timeline day={day} spanMinutes={schedule.spanMinutes} breakOffset={schedule.breakOffset} start={schedule.shiftStart} />
        )}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
          {cards.map((c) => (
            <div key={c.label} className="rounded-lg border border-zinc-200 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{c.label}</div>
              <div className="mt-0.5 text-base font-bold tabular-nums text-zinc-950">{c.value}</div>
              {c.note && <div className={`text-xs ${c.warn ? 'text-amber-700' : 'text-zinc-500'}`}>{c.note}</div>}
            </div>
          ))}
        </div>
      </section>
    );
  }

  const t = shift.totals;
  return (
    <section className="flex flex-col gap-3 rounded-xl border border-zinc-300 bg-white p-5">
      {header}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          { label: 'Planned', value: formatMinutes(t.plannedMinutes), note: `${t.workingDays} working days` },
          { label: 'Worked in shift', value: formatMinutes(t.insideMinutes), note: `${t.workedDays} days with work` },
          { label: 'No timer in shift', value: formatMinutes(t.gapMinutes), note: `${t.noWorkDays} days with no work` },
          { label: 'Late starts', value: String(t.lateDays), note: formatMinutes(t.lateMinutes) },
          { label: 'Early leaves', value: String(t.earlyDays), note: formatMinutes(t.earlyMinutes) },
          { label: 'Outside shift', value: formatMinutes(t.outsideMinutes), note: `${t.weeklyOffDays} weekly off days` },
        ].map((c) => (
          <div key={c.label} className="rounded-lg border border-zinc-200 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{c.label}</div>
            <div className="mt-0.5 text-base font-bold tabular-nums text-zinc-950">{c.value}</div>
            <div className="text-xs text-zinc-500">{c.note}</div>
          </div>
        ))}
      </div>
      <div className="overflow-hidden rounded-lg border border-zinc-200">
        <table className="w-full border-collapse">
          <thead className="bg-zinc-50">
            <tr>
              <th className={th}>Day</th>
              <th className={th}>Status</th>
              <th className={th}>First timer</th>
              <th className={th}>Last stop</th>
              <th className={th}>In shift</th>
              <th className={th}>No timer</th>
              <th className={th}>Late / early</th>
              <th className={th}>Outside</th>
            </tr>
          </thead>
          <tbody>
            {shift.days.map((d) => (
              <tr key={d.date} className="border-t border-zinc-100">
                <td className={td}>
                  {onOpenDay ? (
                    <button type="button" onClick={() => onOpenDay(d.date)} className="cursor-pointer border-0 bg-transparent p-0 font-semibold text-blue-600 hover:underline">
                      {SHIFT_DAY_NAMES[d.weekday]} {d.date.slice(8)}
                    </button>
                  ) : (
                    `${SHIFT_DAY_NAMES[d.weekday]} ${d.date.slice(8)}`
                  )}
                </td>
                <td className={td}>
                  <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${STATUS_STYLE[d.status] || 'bg-zinc-100 text-zinc-600'}`}>{d.status}</span>
                </td>
                <td className={td}>{d.firstStart || '—'}</td>
                <td className={td}>{d.running ? 'Running' : d.lastStop || '—'}</td>
                <td className={td}>{d.workingDay ? `${formatMinutes(d.insideMinutes)} / ${formatMinutes(d.plannedMinutes)}` : '—'}</td>
                <td className={td}>{d.gapMinutes ? formatMinutes(d.gapMinutes) : '—'}</td>
                <td className={`${td} text-amber-700`}>
                  {[d.lateMinutes ? `late ${formatMinutes(d.lateMinutes)}` : '', d.earlyMinutes ? `early ${formatMinutes(d.earlyMinutes)}` : ''].filter(Boolean).join(' · ') || <span className="text-zinc-400">—</span>}
                </td>
                <td className={td}>{d.outsideMinutes ? formatMinutes(d.outsideMinutes) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
};

export default ShiftReportSection;
