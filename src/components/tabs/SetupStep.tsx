import React from 'react';
import { ProjectSetupPanel } from '../shared/ProjectSetupPanel';

export const SetupStep: React.FC = () => {
  return (
    <div className="h-full overflow-y-auto p-3 space-y-3">
      <ProjectSetupPanel defaultOpen />
    </div>
  );
};
