import React from 'react';
import { useStore } from '../../store';
import { Card, Button } from '../shared/UI';

export const BetaOnboardingChecklist: React.FC = () => {
  const {
    company, employees, projectLibrary, isCloudMode, betaOnboardingDismissed, dismissBetaOnboarding, can,
  } = useStore();

  if (betaOnboardingDismissed || !can('manageHR')) return null;

  const steps: { label: string; done: boolean; hint: string }[] = [
    { label: 'Set up your company profile', done: !!company?.name, hint: 'Settings → Company Profile' },
    { label: 'Connect Supabase for cloud sync', done: isCloudMode(), hint: 'See README_CLOUD.md' },
    { label: 'Add your team (with designations & reporting lines)', done: employees.length > 1, hint: 'HR → Employee Directory' },
    { label: 'Create or import your first project', done: projectLibrary.length > 0, hint: 'Dashboard → New Project' },
  ];
  const doneCount = steps.filter(s => s.done).length;
  const allDone = doneCount === steps.length;

  return (
    <Card className="bg-gradient-to-r from-navy-50 to-teal-50 border border-navy-100">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-bold text-navy-800">
            {allDone ? "You're all set 🎉" : 'Welcome to the Scopgard beta'}
          </p>
          <p className="text-xs text-navy-500 mt-0.5">
            {allDone
              ? "You've completed the setup checklist — dismiss this any time."
              : `${doneCount}/${steps.length} steps complete. Finish setup to get the most out of Scopgard.`}
          </p>
        </div>
        <Button size="xs" variant="ghost" onClick={dismissBetaOnboarding}>Dismiss</Button>
      </div>
      <div className="mt-3 space-y-1.5">
        {steps.map(s => (
          <div key={s.label} className="flex items-center gap-2 text-xs">
            <span className={`w-4 h-4 rounded-full flex items-center justify-center flex-shrink-0 text-[10px]
              ${s.done ? 'bg-teal-500 text-white' : 'bg-white border border-gray-300 text-transparent'}`}>✓</span>
            <span className={s.done ? 'text-gray-400 line-through' : 'text-gray-700 font-medium'}>{s.label}</span>
            {!s.done && <span className="text-gray-300">— {s.hint}</span>}
          </div>
        ))}
      </div>
    </Card>
  );
};
