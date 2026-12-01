import React, { useEffect, useState } from 'react';
import AccessTimeIcon from '@mui/icons-material/AccessTime';
import CloseIcon from '@mui/icons-material/Close';
import { crmApi } from '../../services/api';
import { notify } from '@/components/notifications';
import type { OvertimeSession, OvertimeTaskOption } from '../../types/timeLogs';

interface OvertimePromptModalProps {
  session: OvertimeSession;
  tasks: OvertimeTaskOption[];
  onClose: () => void;
  onCompleted: () => void;
}

export const OvertimePromptModal: React.FC<OvertimePromptModalProps> = ({
  session,
  tasks,
  onClose,
  onCompleted,
}) => {
  const [step, setStep] = useState<'ask' | 'details'>('ask');
  const [taskId, setTaskId] = useState<string>(() => (tasks[0]?._id ? String(tasks[0]._id) : ''));
  const [workDescription, setWorkDescription] = useState('');
  const [expectedMinutes, setExpectedMinutes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [remainingText, setRemainingText] = useState('');

  useEffect(() => {
    const updateCountdown = () => {
      const diffMs = new Date(session.expiresAt).getTime() - Date.now();
      if (diffMs <= 0) {
        setRemainingText('Expired');
        return;
      }
      const mins = Math.floor(diffMs / 60000);
      const secs = Math.floor((diffMs % 60000) / 1000);
      setRemainingText(`${mins}m ${String(secs).padStart(2, '0')}s remaining`);
    };
    updateCountdown();
    const timer = window.setInterval(updateCountdown, 1000);
    return () => window.clearInterval(timer);
  }, [session.expiresAt]);

  const handleDecline = async () => {
    setSubmitting(true);
    setError('');
    try {
      await crmApi.respondToOvertime(session._id, { decision: 'no' });
      notify.success('Regular shift closed and active timer stopped.');
      onCompleted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to stop timer.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskId) {
      setError('Please select an active task.');
      return;
    }
    if (!workDescription.trim()) {
      setError('Please enter a short work description.');
      return;
    }
    const parsedExpected = expectedMinutes.trim() ? Number(expectedMinutes.trim()) : undefined;
    if (
      parsedExpected !== undefined &&
      (!Number.isFinite(parsedExpected) || parsedExpected < 1 || parsedExpected > 1440)
    ) {
      setError('Expected duration must be between 1 and 1440 minutes.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await crmApi.respondToOvertime(session._id, {
        decision: 'yes',
        taskId,
        workDescription: workDescription.trim(),
        expectedDurationMinutes: parsedExpected,
      });
      notify.success('Overtime timer started.');
      onCompleted();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to start overtime.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="overtime-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-600 border border-blue-100">
              <AccessTimeIcon sx={{ fontSize: 20 }} />
            </span>
            <div>
              <h2 id="overtime-modal-title" className="text-base font-bold text-zinc-950 m-0">
                Overtime Confirmation
              </h2>
              <p className="text-xs text-zinc-500 m-0">
                {session.projectName || 'Project'} · Shift ended at {session.shiftEnd || 'shift end'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
            aria-label="Close modal"
          >
            <CloseIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        <div className="mt-4">
          <div className="mb-4 flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
            <span>Auto-closes timer if no response:</span>
            <span className="font-mono font-semibold">{remainingText}</span>
          </div>

          {error && (
            <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {error}
            </div>
          )}

          {step === 'ask' ? (
            <div>
              <p className="text-sm font-medium text-zinc-800 mb-5">
                Do you want to continue working overtime?
              </p>
              <div className="flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => void handleDecline()}
                  className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-zinc-300 bg-white px-4 text-xs font-semibold text-zinc-800 hover:bg-zinc-50 disabled:opacity-50"
                >
                  {submitting ? 'Stopping...' : 'No, End Shift'}
                </button>
                <button
                  type="button"
                  disabled={submitting || tasks.length === 0}
                  onClick={() => setStep('details')}
                  className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  Yes, Continue Overtime
                </button>
              </div>
              {tasks.length === 0 && (
                <p className="mt-2 text-xs text-zinc-500">
                  No open tasks found to assign overtime. Click "No, End Shift" to stop your timer.
                </p>
              )}
            </div>
          ) : (
            <form onSubmit={(e) => void handleApprove(e)} className="space-y-4">
              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                  Active Task *
                </label>
                <select
                  value={taskId}
                  onChange={(e) => setTaskId(e.target.value)}
                  className="h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-blue-500"
                  required
                >
                  <option value="">Select active task...</option>
                  {tasks.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.title} ({t.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                  Work Description *
                </label>
                <textarea
                  rows={3}
                  value={workDescription}
                  onChange={(e) => setWorkDescription(e.target.value)}
                  placeholder="Briefly describe what you will work on during overtime..."
                  maxLength={2000}
                  className="w-full rounded-lg border border-zinc-300 bg-white p-2.5 text-sm text-zinc-900 outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold uppercase tracking-wider text-zinc-500 mb-1">
                  Expected Overtime Duration (minutes, optional)
                </label>
                <input
                  type="number"
                  min={1}
                  max={1440}
                  value={expectedMinutes}
                  onChange={(e) => setExpectedMinutes(e.target.value)}
                  placeholder="e.g. 60"
                  className="h-9 w-full rounded-lg border border-zinc-300 bg-white px-3 text-sm text-zinc-900 outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setStep('ask')}
                  className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-zinc-300 bg-white px-4 text-xs font-semibold text-zinc-700 hover:bg-zinc-50"
                >
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex h-9 cursor-pointer items-center rounded-lg bg-blue-600 px-4 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  {submitting ? 'Starting...' : 'Start Overtime'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
