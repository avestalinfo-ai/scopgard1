import React from 'react';
import { X, ChevronLeft, ChevronRight, CheckCircle2, ClipboardList, UsersRound } from 'lucide-react';
import { useStore } from '../../store';
import { SetupStep } from '../tabs/SetupStep';
import { TeamTab } from '../tabs/TeamTab';

// Scaled down to 2 steps: Setup and Assign Team. Define Scope / Manpower &
// Resources used to live here too, but each discipline (Painting first, see
// PaintingHub.tsx) now owns its own scope + team + resources internally as
// a real page — duplicating those steps in this popup as well would mean
// two different places to do the same thing. Flagged as an inference, not
// an explicit instruction — easy to expand back to more steps if that's
// not what's wanted.
const WIZARD_PAGES = [
  { label: 'Project Setup', icon: ClipboardList },
  { label: 'Assign Team', icon: UsersRound },
] as const;

export const GettingStartedWizard: React.FC = () => {
  const { gettingStartedOpen, gettingStartedStep, setGettingStartedStep, closeGettingStarted, setTab } = useStore();

  if (!gettingStartedOpen) return null;

  const step = Math.min(gettingStartedStep, WIZARD_PAGES.length - 1);
  const isLast = step === WIZARD_PAGES.length - 1;
  const isFirst = step === 0;

  const finish = () => {
    closeGettingStarted();
    setTab('painting');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={closeGettingStarted}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-4xl h-[80vh] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex-shrink-0 bg-navy-900 px-5 py-3.5">
          <div className="flex items-center justify-between mb-2.5">
            <div>
              <p className="text-sm font-bold text-white">Getting Started</p>
              <p className="text-xs text-navy-300 mt-0.5">Step {step + 1} of {WIZARD_PAGES.length} — {WIZARD_PAGES[step].label}</p>
            </div>
            <button onClick={closeGettingStarted} className="text-navy-300 hover:text-white p-1.5 rounded-lg hover:bg-white/10">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex items-center gap-1.5">
            {WIZARD_PAGES.map((p, i) => {
              const Icon = p.icon;
              const reached = i <= step;
              return (
                <button
                  key={p.label}
                  onClick={() => setGettingStartedStep(i)}
                  title={p.label}
                  className={`flex-1 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors
                    ${i === step ? 'bg-white/15 text-white' : reached ? 'text-navy-200 hover:bg-white/5' : 'text-navy-500 hover:bg-white/5'}`}
                >
                  <Icon className="w-3.5 h-3.5 flex-shrink-0" />
                  <span className="hidden sm:inline truncate">{p.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body — bounded height, each embedded page manages its own internal scroll */}
        <div className="flex-1 min-h-0 overflow-hidden bg-gray-50">
          {step === 0 && <SetupStep />}
          {step === 1 && <TeamTab />}
        </div>

        {/* Footer */}
        <div className="flex-shrink-0 bg-white border-t border-gray-100 px-4 py-2.5 flex items-center justify-between">
          <button
            onClick={() => setGettingStartedStep(step - 1)}
            disabled={isFirst}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-gray-600 hover:text-gray-800 disabled:opacity-0 disabled:pointer-events-none px-3 py-2 rounded-lg hover:bg-gray-50"
          >
            <ChevronLeft className="w-4 h-4" /> Back
          </button>
          {isLast ? (
            <button
              onClick={finish}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 px-4 py-2 rounded-lg transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" /> Finish — Go to Painting
            </button>
          ) : (
            <button
              onClick={() => setGettingStartedStep(step + 1)}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-white bg-navy-700 hover:bg-navy-800 px-4 py-2 rounded-lg transition-colors"
            >
              Next <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
