import React from 'react';
import { useStore } from '../../store';
import { Modal, Button } from '../shared/UI';

function fmt(iso: string): string {
  return new Date(iso).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

/** Shown when saveProjectToLibrary() detects the cloud copy of the current
 *  project was updated more recently than what this session last loaded or
 *  saved from — i.e. someone else (another tab, device, or teammate) saved
 *  changes in the meantime. Requires an explicit choice rather than silently
 *  overwriting or silently keeping stale local edits. */
export const ProjectSaveConflictModal: React.FC = () => {
  const { projectSaveConflict, dismissProjectSaveConflict, saveProjectToLibrary, loadProjectFromLibrary, project } = useStore();
  if (!projectSaveConflict) return null;

  const reload = async () => {
    dismissProjectSaveConflict();
    await loadProjectFromLibrary(project.meta.id);
  };
  const saveAnyway = async () => {
    dismissProjectSaveConflict();
    await saveProjectToLibrary(true);
  };

  return (
    <Modal open={true} onClose={dismissProjectSaveConflict} title="This project changed elsewhere" size="sm"
      footer={<>
        <Button variant="secondary" size="sm" onClick={reload}>Reload latest</Button>
        <Button variant="danger" size="sm" onClick={saveAnyway}>Save anyway (overwrite)</Button>
      </>}>
      <p className="text-sm text-gray-600">
        This project was updated elsewhere since you opened it — reload to see the
        latest before saving, or save anyway to overwrite it with your current changes.
      </p>
      <div className="mt-3 text-xs text-gray-400 space-y-1">
        <p>Your session opened this project at: <span className="font-medium text-gray-500">{fmt(projectSaveConflict.localUpdatedAt)}</span></p>
        <p>The cloud copy was last updated at: <span className="font-medium text-amber-600">{fmt(projectSaveConflict.cloudUpdatedAt)}</span></p>
      </div>
    </Modal>
  );
};
