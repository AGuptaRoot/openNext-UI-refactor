import React, { useState } from 'react';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import CloseIcon from '@mui/icons-material/Close';
import { crmApi } from '../../services/api';
import { notify } from '@/components/notifications';
import type { OvertimeReviewItem } from '../../types/timeLogs';

/**
 * CRM 3.76.0: a project lead / manager / admin approves or rejects a finished overtime.
 * Approved minutes count as overtime; rejected time stays logged but is not counted.
 */
interface OvertimeReviewModalProps {
  item: OvertimeReviewItem;
  onClose: () => void;
  onReviewed: () => void;
}

const fmtTime = (iso?: string | null) => {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? '—'
    : d.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
};

export const OvertimeReviewModal: React.FC<OvertimeReviewModalProps> = ({ item, onClose, onReviewed }) => {
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const pending = item.approvalStatus === 'Pending';

  const submit = async (decision: 'approve' | 'reject') => {
    if (decision === 'reject' && !note.trim()) {
      setError('Please give a reason for rejecting the overtime.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await crmApi.reviewOvertime(item._id, { decision, note: note.trim() || undefined });
      notify.success(decision === 'approve' ? 'Overtime approved.' : 'Overtime rejected.');
      onReviewed();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save the review.');
    } finally {
      setSubmitting(false);
    }
  };

  const row = (label: string, value: React.ReactNode) => (
    <div className="flex items-start justify-between gap-3 py-1.5 text-xs">
      <span className="text-zinc-500">{label}</span>
      <span className="text-right font-medium text-zinc-900">{value}</span>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="overtime-review-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600">
              <AccessTimeIcon sx={{ fontSize: 20 }} />
            </span>
            <div>
              <h2 id="overtime-review-title" className="m-0 text-base font-bold text-zinc-950">
                Overtime Approval
              </h2>
              <p className="m-0 text-xs text-zinc-500">
                {item.employeeName} · {item.projectName}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Close"
          >
            <CloseIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        <div className="mt-4 divide-y divide-zinc-100">
          {row('Task', item.taskTitle || '—')}
          {row('Work done', item.workDescription || '—')}
          {row('Started', fmtTime(item.overtimeStartTime))}
          {row('Ended', item.autoStoppedAt ? `${fmtTime(item.overtimeEndTime)} (stopped automatically: the timer was not stopped)` : fmtTime(item.overtimeEndTime))}
          {row('Overtime', `${item.actualDurationMinutes} min`)}
          {item.expectedDurationMinutes ? row('Expected', `${item.expectedDurationMinutes} min`) : null}
          {row('Status', item.approvalStatus)}
          {!pending && item.reviewNote ? row('Note', item.reviewNote) : null}
        </div>

        {error && (
          <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</div>
        )}

        {pending ? (
          <>
            <label className="mt-4 block text-xs font-semibold text-zinc-700" htmlFor="overtime-review-note">
              Note (required to reject)
            </label>
            <textarea
              id="overtime-review-note"
              value={note}
              maxLength={1000}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              className="mt-1 w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
              placeholder="Optional for approve"
            />
            <div className="mt-4 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submit('reject')}
                className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-red-300 bg-white px-4 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void submit('approve')}
                className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : 'Approve'}
              </button>
            </div>
          </>
        ) : (
          <p className="mt-4 text-xs text-zinc-500">This overtime was already reviewed.</p>
        )}
      </div>
    </div>
  );
};
