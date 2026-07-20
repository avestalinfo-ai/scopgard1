import React, { useState } from 'react';
import { X, ChevronLeft, ChevronRight, CheckCircle2, ClipboardList, Layers, UsersRound, Construction } from 'lucide-react';
import { useStore } from '../../store';
import { useTabProgress } from '../layout/Navigation';
import { SetupStep } from '../tabs/SetupStep';
import { PaintingTab } from '../tabs/PaintingTab';
import { InsulationTab } from '../tabs/InsulationTab';
import { TeamTab } from '../tabs/TeamTab';
import { ResourcesTab } from '../tabs/ResourcesTab';

const WIZARD_PAGES = [
  { label: 'Project Setup', icon: ClipboardList },
  { label: 'Define Scope', icon: Layers },
  { label: 'Assign Team', icon: UsersRound },
  { label: 'Manpower & Resources', icon: Construction },
] as const;

export const GettingStartedWizard: React.FC = () => {
  const { gettingStartedOpen, gettingStartedStep, setGettingStartedStep, closeGettingStarted, setTab } = useStore();
  const progress = useTabProgress();
  const [scopeSub, setScopeSub] = useState<'painting' | 'insulation'>('painting');

  if (!gettingStartedOpen) return null;

  const step = gettingStartedStep;
  const isLast = step === WIZARD_PAGES.length - 1;
  const isFirst = step === 0;

  const finish = () => {
    closeGettingStarted();
    // "Load page for combining them" — land straight on Analysis & Summary,
    // the page that pulls Setup/Scope/Team/Resources together into charts.
    setTab('summary');
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" onClick={closeGettingStarted}>
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" />
      <div
        className="relative bg-white rounded-2xl shadow-2xl w-full max-w-5xl h-[85vh] flex flex-col overflow-hidden"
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
          {/* Step dots */}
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
          {step === 1 && (
            <div className="h-full flex flex-col overflow-hidden">
              <div className="flex-shrink-0 bg-white border-b border-gray-100 px-4 pt-2.5 pb-0 flex gap-1">
                {(['painting', 'insulation'] as const).map(s => (
                  <button
                    key={s}
                    onClick={() => setScopeSub(s)}
                    className={`text-xs font-medium px-3 py-2 border-b-2 whitespace-nowrap transition-colors flex items-center gap-1.5
                      ${scopeSub === s ? 'border-navy-600 text-navy-700' : 'border-transparent text-gray-500 hover:text-gray-700'}`}
                  >
                    {s === 'painting' ? 'Painting' : 'Insulation'}
                    {progress[s] === 'done' && <CheckCircle2 className="w-3 h-3 text-teal-500" />}
                  </button>
                ))}
              </div>
              <div className="flex-1 min-h-0 overflow-hidden">
                {scopeSub === 'painting' ? <PaintingTab /> : <InsulationTab />}
              </div>
            </div>
          )}
          {step === 2 && <TeamTab />}
          {step === 3 && <ResourcesTab />}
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
              <CheckCircle2 className="w-4 h-4" /> Finish — View Summary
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
