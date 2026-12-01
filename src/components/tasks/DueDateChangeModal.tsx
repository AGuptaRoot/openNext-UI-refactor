import React, { useState } from 'react';
import CalendarTodayOutlinedIcon from '@mui/icons-material/CalendarTodayOutlined';
import CloseIcon from '@mui/icons-material/Close';
import { crmApi } from '../../services/api';
import { notify } from '@/components/notifications';
import type { TaskDueDateRequestContext } from '../../types/tasks';

interface DueDateChangeModalProps {
  taskId: string;
  taskTitle: string;
  currentDueDate?: string | null;
  context?: TaskDueDateRequestContext | null;
  onClose: () => void;
  onSubmitted: () => void;
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export const DueDateChangeModal: React.FC<DueDateChangeModalProps> = ({
  taskId,
  taskTitle,
  currentDueDate,
  context,
  onClose,
  onSubmitted,
}) => {
  const [requestedDueDate, setRequestedDueDate] = useState(() => toDatetimeLocalValue(currentDueDate));
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const exceedsProjectDeadline = Boolean(
    context?.projectEndDate &&
      requestedDueDate &&
      new Date(requestedDueDate).getTime() > new Date(context.projectEndDate).getTime()
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requestedDueDate) {
      setError('Please select the requested new due date and time.');
      return;
    }
    if (!reason.trim()) {
      setError('Please enter a reason for changing the deadline.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const iso = new Date(requestedDueDate).toISOString();
      await crmApi.requestTaskDueDateChange(taskId, {
        requestedDueDate: iso,
        reason: reason.trim(),
      });
      notify.success('Due date change request submitted for manager approval.');
      onSubmitted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to submit due date change request.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="due-date-change-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
              <CalendarTodayOutlinedIcon sx={{ fontSize: 18 }} />
            </span>
            <div>
              <h2 id="due-date-change-modal-title" className="m-0 text-base font-bold text-zinc-950">
                Request Due Date Change
              </h2>
              <p className="m-0 text-xs text-zinc-500 truncate max-w-[340px]">{taskTitle}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Close modal"
          >
            <CloseIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-4">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-700">
            <span className="font-semibold text-zinc-900">Current Deadline: </span>
            {currentDueDate
              ? new Date(currentDueDate).toLocaleString([], {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : 'Not set'}
            {context?.projectEndDate && (
              <span className="block mt-1 text-zinc-500">
                Project Deadline: {new Date(context.projectEndDate).toLocaleDateString()}
                {context.shiftWindow ? ` · Your Shift: ${context.shiftWindow}` : ''}
              </span>
            )}
          </div>

          {exceedsProjectDeadline && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              Note: The requested deadline is after the project&apos;s end date. Your manager will review this.
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Requested New Due Date &amp; Time *
            </label>
            <input
              type="datetime-local"
              value={requestedDueDate}
              onChange={(e) => setRequestedDueDate(e.target.value)}
              className="h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-blue-500"
              required
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold uppercase tracking-wider text-zinc-500">
              Reason for Changing the Deadline *
            </label>
            <textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Explain why you need the deadline updated..."
              maxLength={2000}
              className="w-full rounded-lg border border-zinc-300 bg-white p-2.5 text-sm text-zinc-900 outline-none focus:border-blue-500"
              required
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-zinc-300 bg-white px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Request'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
