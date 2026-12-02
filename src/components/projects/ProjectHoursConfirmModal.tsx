import React from 'react';
import ScheduleIcon from '@mui/icons-material/Schedule';
import CloseIcon from '@mui/icons-material/Close';
import type { ProjectHoursExceeded } from '../../utils/projectRules';

/**
 * CRM 3.81.0: the task hours do not fit in the project's estimated hours.
 * Admin / Project Manager / project lead: Yes = raise the project hours and save the task, No = cancel.
 * Anyone else: only an explanation (ask the Project Manager).
 */
interface ProjectHoursConfirmModalProps {
  info: ProjectHoursExceeded;
  saving?: boolean;
  onYes: () => void;
  onNo: () => void;
}

const ProjectHoursConfirmModal: React.FC<ProjectHoursConfirmModalProps> = ({ info, saving = false, onYes, onNo }) => {
  const row = (label: string, value: string, strong = false) => (
    <div className="flex items-center justify-between gap-3 py-1.5 text-xs">
      <span className="text-zinc-500">{label}</span>
      <span className={strong ? 'font-bold text-zinc-950' : 'font-medium text-zinc-900'}>{value}</span>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-zinc-950/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="project-hours-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-100 bg-amber-50 text-amber-600">
              <ScheduleIcon sx={{ fontSize: 20 }} />
            </span>
            <div>
              <h2 id="project-hours-title" className="m-0 text-base font-bold text-zinc-950">
                Task hours exceed the project hours
              </h2>
              <p className="m-0 text-xs text-zinc-500">The project's estimated hours are too low for this task.</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onNo}
            className="cursor-pointer rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
            aria-label="Close"
          >
            <CloseIcon sx={{ fontSize: 18 }} />
          </button>
        </div>

        <div className="mt-4 divide-y divide-zinc-100">
          {row('Project estimated hours', `${info.projectHours}h`)}
          {row('Other tasks in the project', `${info.otherTasksHours}h`)}
          {row('This task', `${info.taskHours}h`)}
          {row('New total', `${info.newTotal}h`, true)}
        </div>

        <p className="mt-4 mb-0 text-sm text-zinc-800">
          {info.canApprove
            ? `Total task hours exceed the project's estimated hours. Do you want to increase the project hours to ${info.newTotal}h?`
            : 'Total task hours exceed the project\'s estimated hours. Please ask your Project Manager to increase the project hours, or lower the task hours.'}
        </p>

        <div className="mt-5 flex items-center justify-end gap-2.5">
          {info.canApprove ? (
            <>
              <button
                type="button"
                onClick={onNo}
                disabled={saving}
                className="cursor-pointer rounded-lg border border-zinc-300 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 disabled:opacity-60"
              >
                No, cancel
              </button>
              <button
                type="button"
                onClick={onYes}
                disabled={saving}
                className="cursor-pointer rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800 disabled:opacity-60"
              >
                {saving ? 'Saving…' : `Yes, increase to ${info.newTotal}h`}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onNo}
              className="cursor-pointer rounded-lg bg-zinc-950 px-4 py-2 text-xs font-semibold text-white hover:bg-zinc-800"
            >
              OK
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ProjectHoursConfirmModal;
