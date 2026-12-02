import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import RefreshIcon from '@mui/icons-material/Refresh';
import { crmApi } from '../../services/api';
import { useNotifyMessage, notify } from '@/components/notifications';
import ShiftEditorModal from '../../components/shifts/ShiftEditorModal';
import {
  formatMinutes,
  type ShiftInfo,
  type ShiftInput,
  type ShiftNowStatus,
  type ShiftOverview,
  type TeamToday,
} from '../../types/shifts';

/**
 * CRM 3.82.0 — Project Delivery → Shifts.
 *   Team now        who is working / on shift without a timer / on break / off (from timers only)
 *   Employees       every staff member with the ONE shift they follow (own shift, else role default)
 *   Role defaults   the default shift of each CRM role
 * Editing: workspace admins and CRM Managers. Project Managers can look.
 */
type Tab = 'team' | 'employees' | 'roles';

const th = 'px-4 py-2.5 text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-500';
const td = 'px-4 py-3 align-top text-sm text-zinc-800';
const btnSecondary =
  'inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-300 bg-white px-3 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50';

const STATUS_STYLE: Record<ShiftNowStatus, string> = {
  Working: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'On shift, no timer': 'bg-amber-50 text-amber-800 border-amber-200',
  'On break': 'bg-sky-50 text-sky-700 border-sky-200',
  'Off shift': 'bg-zinc-50 text-zinc-600 border-zinc-200',
  'No shift': 'bg-zinc-50 text-zinc-400 border-zinc-200',
};

const SOURCE_LABEL: Record<string, string> = {
  user: 'Own shift',
  role: 'Role default',
  project: 'Old project shift',
};

function ShiftCell({ shift }: { shift: ShiftInfo | null }) {
  if (!shift) return <span className="text-zinc-400">No shift</span>;
  return (
    <div>
      <div className="font-semibold text-zinc-900">
        {shift.label} <span className="font-normal text-zinc-500">· {formatMinutes(shift.dailyMinutes)}</span>
      </div>
      <div className="text-xs text-zinc-500">
        {shift.breakStart ? `Break ${shift.breakStart}–${shift.breakEnd} · ` : 'No break · '}
        {shift.daysLabel}
      </div>
    </div>
  );
}

export const ShiftsPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab = (['team', 'employees', 'roles'] as Tab[]).includes(searchParams.get('tab') as Tab)
    ? (searchParams.get('tab') as Tab)
    : 'team';
  const [overview, setOverview] = useState<ShiftOverview | null>(null);
  const [team, setTeam] = useState<TeamToday | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useNotifyMessage(error, 'error', () => setError(''));
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<{ kind: 'role' | 'user'; id: string; name: string; initial: ShiftInfo | null } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [o, t] = await Promise.all([crmApi.getShifts(), crmApi.getTeamToday().catch(() => null)]);
      setOverview(o.data || null);
      setTeam(t?.data || null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Shifts could not be loaded');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const setTab = (next: Tab) => {
    const params = new URLSearchParams(searchParams);
    params.set('tab', next);
    setSearchParams(params, { replace: true });
  };

  const save = async (input: ShiftInput) => {
    if (!editing) return;
    setSaving(true);
    setSaveError('');
    try {
      if (editing.kind === 'role') await crmApi.saveRoleShift(editing.id, input);
      else await crmApi.saveUserShift(editing.id, input);
      notify.success(`Shift saved for ${editing.name}`);
      setEditing(null);
      await load();
    } catch (reason) {
      setSaveError(reason instanceof Error ? reason.message : 'The shift could not be saved');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (kind: 'role' | 'user', id: string, name: string) => {
    try {
      if (kind === 'role') await crmApi.removeRoleShift(id);
      else await crmApi.removeUserShift(id);
      notify.success(kind === 'user' ? `${name} follows the role default again` : `Default shift removed for ${name}`);
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The shift could not be removed');
    }
  };

  const canEdit = Boolean(overview?.canEdit);
  const employees = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = overview?.employees || [];
    return q ? list.filter((e) => `${e.name} ${e.roleLabel} ${e.designation}`.toLowerCase().includes(q)) : list;
  }, [overview, search]);
  const teamRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = team?.items || [];
    return q ? list.filter((e) => e.name.toLowerCase().includes(q)) : list;
  }, [team, search]);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-3 border-b border-zinc-200 pb-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <h1 className="m-0 text-2xl font-bold text-zinc-950">Shifts</h1>
          <p className="m-0 mt-1 text-sm text-zinc-500">
            One shift per person, used for timer alerts, overtime and the shift work report.
            {canEdit ? '' : ' Only admins and CRM Managers can change shifts.'}
          </p>
        </div>
        <button type="button" className={btnSecondary} onClick={() => void load()} disabled={loading}>
          <RefreshIcon sx={{ fontSize: 16 }} /> Refresh
        </button>
      </header>

      <div className="flex flex-wrap items-end gap-3">
        <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-50 p-0.5" role="tablist" aria-label="Shifts">
          {([
            ['team', 'Team now'],
            ['employees', 'Employees'],
            ['roles', 'Role defaults'],
          ] as [Tab, string][]).map(([id, label]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`inline-flex h-8 cursor-pointer items-center rounded-md border-0 px-3 text-xs font-semibold ${
                tab === id ? 'bg-zinc-950 text-white' : 'bg-transparent text-zinc-600'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {tab !== 'roles' && (
          <label className="inline-flex min-w-[180px] flex-1 flex-col items-start gap-1" style={{ maxWidth: 320 }}>
            <span className="text-[11px] font-semibold uppercase text-zinc-500">Search</span>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Name, role…"
              className="h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm"
            />
          </label>
        )}
      </div>

      {loading ? (
        <div className="rounded-xl border border-zinc-300 bg-white p-12 text-center text-sm text-zinc-500 animate-pulse">Loading shifts…</div>
      ) : tab === 'team' ? (
        <section className="flex flex-col gap-3">
          {team ? (
            <>
              <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
                {(Object.keys(STATUS_STYLE) as ShiftNowStatus[]).map((s) => (
                  <div key={s} className="rounded-xl border border-zinc-300 bg-white p-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{s}</div>
                    <div className="mt-1 text-lg font-bold tabular-nums text-zinc-950">{team.counts?.[s] ?? 0}</div>
                  </div>
                ))}
              </div>
              <div className="overflow-hidden rounded-xl border border-zinc-300 bg-white">
                <table className="w-full border-collapse">
                  <thead className="bg-zinc-50">
                    <tr>
                      <th className={th}>Employee</th>
                      <th className={th}>Now</th>
                      <th className={th}>Shift</th>
                      <th className={th}>Today</th>
                      <th className={th} />
                    </tr>
                  </thead>
                  <tbody>
                    {teamRows.length === 0 && (
                      <tr>
                        <td className={`${td} text-center text-zinc-500`} colSpan={5}>No people in scope.</td>
                      </tr>
                    )}
                    {teamRows.map((row) => (
                      <tr key={row.userId} className="border-t border-zinc-100">
                        <td className={`${td} font-semibold`}>{row.name}</td>
                        <td className={td}>
                          <span className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[row.status]}`}>
                            {row.status}
                          </span>
                        </td>
                        <td className={td}>{row.shift ? row.shift.label : <span className="text-zinc-400">No shift</span>}</td>
                        <td className={`${td} text-xs text-zinc-600`}>
                          {row.day.firstStart ? `First timer ${row.day.firstStart}` : row.day.status}
                          {row.day.lateMinutes > 0 && <span className="ml-1 text-amber-700">· late {formatMinutes(row.day.lateMinutes)}</span>}
                          {row.day.plannedMinutes > 0 && (
                            <div>
                              Worked {formatMinutes(row.day.insideMinutes)} of {formatMinutes(row.day.plannedMinutes)}
                              {row.day.gapMinutes > 0 ? ` · no timer ${formatMinutes(row.day.gapMinutes)}` : ''}
                            </div>
                          )}
                        </td>
                        <td className={`${td} text-right`}>
                          <Link to={`/tasks/reports/${encodeURIComponent(row.userId)}?period=day`} className="text-xs font-semibold text-blue-600 no-underline hover:underline">
                            Shift report
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="m-0 text-xs text-zinc-500">
                Built from task timers only. Workspace time zone {team.timeZone}; a start within {team.graceMinutes} minutes is not late.
              </p>
            </>
          ) : (
            <div className="rounded-xl border border-zinc-300 bg-white p-8 text-center text-sm text-zinc-500">The team view is not available for your role.</div>
          )}
        </section>
      ) : tab === 'employees' ? (
        <div className="overflow-hidden rounded-xl border border-zinc-300 bg-white">
          <table className="w-full border-collapse">
            <thead className="bg-zinc-50">
              <tr>
                <th className={th}>Employee</th>
                <th className={th}>Role</th>
                <th className={th}>Shift</th>
                <th className={th}>From</th>
                {canEdit && <th className={th} />}
              </tr>
            </thead>
            <tbody>
              {employees.length === 0 && (
                <tr>
                  <td className={`${td} text-center text-zinc-500`} colSpan={canEdit ? 5 : 4}>No employees found.</td>
                </tr>
              )}
              {employees.map((e) => (
                <tr key={e.userId} className="border-t border-zinc-100">
                  <td className={td}>
                    <div className="font-semibold">{e.name}</div>
                    {e.designation && <div className="text-xs text-zinc-500">{e.designation}</div>}
                  </td>
                  <td className={td}>{e.roleLabel}</td>
                  <td className={td}>
                    <ShiftCell shift={e.shift} />
                  </td>
                  <td className={`${td} text-xs text-zinc-600`}>{e.shift ? SOURCE_LABEL[e.shift.source] || e.shift.source : '—'}</td>
                  {canEdit && (
                    <td className={`${td} whitespace-nowrap text-right`}>
                      <button
                        type="button"
                        className={btnSecondary}
                        onClick={() => {
                          setSaveError('');
                          setEditing({ kind: 'user', id: e.userId, name: e.name, initial: e.override || e.shift });
                        }}
                      >
                        {e.override ? 'Edit own shift' : 'Set own shift'}
                      </button>
                      {e.override && (
                        <button type="button" className={`${btnSecondary} ml-2`} onClick={() => void remove('user', e.userId, e.name)}>
                          Use role default
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {overview?.truncated && <p className="m-0 border-t border-zinc-100 px-4 py-2 text-xs text-zinc-500">Showing the first 2000 people.</p>}
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-zinc-300 bg-white">
          <table className="w-full border-collapse">
            <thead className="bg-zinc-50">
              <tr>
                <th className={th}>Role</th>
                <th className={th}>Default shift</th>
                {canEdit && <th className={th} />}
              </tr>
            </thead>
            <tbody>
              {(overview?.roles || []).map((r) => (
                <tr key={r.key} className="border-t border-zinc-100">
                  <td className={`${td} font-semibold`}>{r.label}</td>
                  <td className={td}>
                    <ShiftCell shift={r.shift} />
                  </td>
                  {canEdit && (
                    <td className={`${td} whitespace-nowrap text-right`}>
                      <button
                        type="button"
                        className={btnSecondary}
                        onClick={() => {
                          setSaveError('');
                          setEditing({ kind: 'role', id: r.key, name: r.label, initial: r.shift });
                        }}
                      >
                        {r.shift ? 'Edit' : 'Set default'}
                      </button>
                      {r.shift && (
                        <button type="button" className={`${btnSecondary} ml-2`} onClick={() => void remove('role', r.key, r.label)}>
                          Remove
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {editing && (
        <ShiftEditorModal
          title={editing.kind === 'role' ? `Default shift · ${editing.name}` : `Own shift · ${editing.name}`}
          subtitle={editing.kind === 'role' ? 'Everyone with this role, unless they have their own shift.' : 'Used instead of the role default, for all projects.'}
          initial={editing.initial}
          saving={saving}
          error={saveError}
          onSave={(input) => void save(input)}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
};

export default ShiftsPage;
