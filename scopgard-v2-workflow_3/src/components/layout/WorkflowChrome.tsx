import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';
import { useStore } from '../../store';
import { useTabProgress } from './Navigation';
import {
  WORKFLOW_STEPS, TOTAL_WORKFLOW_STEPS, stepFor, isWorkflowStep,
  WORKSPACE_ITEMS,
} from '../../config/workflow';
import type { TabId } from '../../types';

interface Props {
  tabId: TabId;
  children: React.ReactNode;
}

export const WorkflowChrome: React.FC<Props> = ({ tabId, children }) => {
  if (isWorkflowStep(tabId)) return <StepChrome tabId={tabId}>{children}</StepChrome>;
  return <WorkspaceChrome tabId={tabId}>{children}</WorkspaceChrome>;
};

const StepChrome: React.FC<Props> = ({ tabId, children }) => {
  const { setTab } = useStore();
  const progress = useTabProgress();
  const [justSaved, setJustSaved] = useState(false);

  const step = stepFor(tabId)!;
  const idx = step.step - 1;
  const prevStep = idx > 0 ? WORKFLOW_STEPS[idx - 1] : null;
  const nextStep = idx < WORKFLOW_STEPS.length - 1 ? WORKFLOW_STEPS[idx + 1] : null;
  const percent = Math.round((step.step / TOTAL_WORKFLOW_STEPS) * 100);
  const isDone = step.pages.some(p => progress[p.id] === 'done' || progress[p.id] === 'always');
  const hasSubPages = step.pages.length > 1;

  const handleSaveAndContinue = () => {
    // The store already persists on every change (zustand `persist` +
    // IndexedDB write-through — see store/index.ts), so there's no separate
    // "commit" step here; this just gives the user a clear confirmation
    // before moving them forward.
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1200);
    if (nextStep) setTab(nextStep.pages[0].id);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Step progress bar */}
      <div className="flex-shrink-0 bg-white border-b border-gray-100 px-4 pt-3 pb-2.5">
        {prevStep && (
          <button
            onClick={() => setTab(prevStep.pages[0].id)}
            className="inline-flex items-center gap-1 text-xs font-medium text-navy-500 hover:text-navy-700 mb-1.5"
          >
            <ChevronLeft className="w-3.5 h-3.5" /> Back to {prevStep.label}
          </button>
        )}
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-sm font-bold text-gray-800 truncate">
              Step {step.step} of {TOTAL_WORKFLOW_STEPS} — {step.label}
            </h1>
            <p className="text-xs text-gray-500 mt-0.5">{step.description}</p>
          </div>
          {isDone && (
            <span className="flex-shrink-0 inline-flex items-center gap-1 text-xs font-medium text-teal-600 bg-teal-50 border border-teal-200 rounded-full px-2 py-0.5">
              <CheckCircle2 className="w-3.5 h-3.5" /> Complete
            </span>
          )}
        </div>
        <div className="h-1.5 w-full bg-gray-100 rounded-full overflow-hidden mt-2.5">
          <div className="h-full bg-teal-500 rounded-full transition-all duration-300" style={{ width: `${percent}%` }} />
        </div>

        {/* Sub-tabs — only rendered when this step groups more than one
            existing page (e.g. Scope Definition = Painting + Insulation).
            Switching here does NOT change the step index / progress bar;
            it's purely "which page within this step am I looking at". */}
        {hasSubPages && (
          <div className="flex gap-1 mt-2.5 -mb-px">
            {step.pages.map(p => (
              <button
                key={p.id}
                onClick={() => setTab(p.id)}
                className={`text-xs font-medium px-3 py-1.5 border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5
                  ${tabId === p.id ? 'border-navy-600 text-navy-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
              >
                {p.label}
                {(progress[p.id] === 'done') && <CheckCircle2 className="w-3 h-3 text-teal-500" />}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Step content */}
      <div className="flex-1 overflow-hidden min-h-0">{children}</div>

      {/* Previous / Save & Continue */}
      <div className="flex-shrink-0 bg-white border-t border-gray-100 px-4 py-2.5 flex items-center justify-between gap-3">
        <button
          onClick={() => prevStep && setTab(prevStep.pages[0].id)}
          disabled={!prevStep}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-gray-800 disabled:opacity-0 disabled:pointer-events-none px-3 py-2 rounded-lg hover:bg-gray-50"
        >
          <ChevronLeft className="w-4 h-4" /> Previous
        </button>

        <div className="flex items-center gap-2">
          {justSaved && <span className="text-xs font-medium text-teal-600">Saved</span>}
          {nextStep ? (
            <button
              onClick={handleSaveAndContinue}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-navy-700 hover:bg-navy-800 px-4 py-2 rounded-lg transition-colors"
            >
              Save &amp; Continue <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              onClick={handleSaveAndContinue}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 px-4 py-2 rounded-lg transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" /> Finish &amp; Save
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

const WorkspaceChrome: React.FC<Props> = ({ tabId, children }) => {
  const { setTab } = useStore();
  const progress = useTabProgress();
  const item = WORKSPACE_ITEMS.find(w => w.id === tabId);
  // Jump back into wherever the guided flow left off: first incomplete step,
  // or step 1 if everything's already done.
  const resumeStep = WORKFLOW_STEPS.find(s => !s.pages.some(p => progress[p.id] === 'done' || progress[p.id] === 'always')) ?? WORKFLOW_STEPS[0];

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <div className="flex-shrink-0 bg-white border-b border-gray-100 px-4 pt-3 pb-2.5">
        <button
          onClick={() => setTab(resumeStep.pages[0].id)}
          className="inline-flex items-center gap-1 text-xs font-medium text-navy-500 hover:text-navy-700 mb-1.5"
        >
          <ChevronLeft className="w-3.5 h-3.5" /> Back to workflow ({resumeStep.label})
        </button>
        <h1 className="text-sm font-bold text-gray-800">{item?.label ?? tabId}</h1>
      </div>
      <div className="flex-1 overflow-hidden min-h-0">{children}</div>
    </div>
  );
};
