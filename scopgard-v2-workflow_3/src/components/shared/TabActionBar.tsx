import React, { useState } from 'react';
import { useStore } from '../../store';
import { Button, Modal } from './UI';
import type { TabId } from '../../types';

interface Props {
  tab: TabId;
  itemLabel?: string; // e.g. "painting items" — used in the confirm copy
}

// Reset / Save Template / Load Template controls, shown at the top of a tab's
// input panel (via PanelLabel's `right` slot). Reset clears just this tab's
// data back to blank; Save Template stores the current tab's data for reuse;
// Load Template appends a previously-saved template back in.
export const TabActionBar: React.FC<Props> = ({ tab, itemLabel = 'items' }) => {
  const { can, resetTab, saveTabTemplate, loadTabTemplate, deleteTabTemplate, tabTemplates } = useStore();
  const canEdit = can('editCalculations');
  const [confirmReset, setConfirmReset] = useState(false);
  const [saveModal, setSaveModal] = useState(false);
  const [templateName, setTemplateName] = useState('');
  const [loadOpen, setLoadOpen] = useState(false);

  const myTemplates = tabTemplates.filter(t => t.tab === tab);

  if (!canEdit) return null;

  const handleSave = () => {
    if (!templateName.trim()) return;
    saveTabTemplate(tab, templateName.trim());
    setTemplateName('');
    setSaveModal(false);
  };

  return (
    <div className="flex items-center gap-1.5">
      {/* Load Template */}
      <div className="relative">
        <button onClick={() => setLoadOpen(v => !v)}
          className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-gray-500 hover:text-navy-700 hover:bg-gray-100 rounded-lg transition-colors">
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" /></svg>
          Templates {myTemplates.length > 0 && `(${myTemplates.length})`}
        </button>
        {loadOpen && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setLoadOpen(false)} />
            <div className="absolute right-0 top-full mt-1 w-56 bg-white border border-gray-200 rounded-xl shadow-xl z-20 py-1 max-h-64 overflow-y-auto">
              {myTemplates.length === 0 ? (
                <p className="px-3 py-2 text-xs text-gray-400">No saved templates for this tab yet.</p>
              ) : myTemplates.map(t => (
                <div key={t.id} className="flex items-center justify-between px-3 py-1.5 hover:bg-gray-50 group">
                  <button onClick={() => { loadTabTemplate(t.id); setLoadOpen(false); }}
                    className="flex-1 text-left text-xs text-gray-700 truncate">{t.label}</button>
                  <button onClick={() => deleteTabTemplate(t.id)}
                    className="opacity-0 group-hover:opacity-100 p-0.5 text-gray-300 hover:text-red-500 transition-opacity">
                    <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                  </button>
                </div>
              ))}
            </div>
          </>
        )}
      </div>

      {/* Save Template */}
      <button onClick={() => setSaveModal(true)}
        className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-gray-500 hover:text-navy-700 hover:bg-gray-100 rounded-lg transition-colors">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" /></svg>
        Save Template
      </button>

      {/* Reset */}
      <button onClick={() => setConfirmReset(true)}
        className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" /></svg>
        Reset
      </button>

      {/* Confirm reset modal */}
      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset This Tab" size="sm"
        footer={<><Button variant="ghost" onClick={() => setConfirmReset(false)}>Cancel</Button><Button variant="danger" onClick={() => { resetTab(tab); setConfirmReset(false); }}>Yes, Reset</Button></>}
      >
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl mb-3">
          <p className="text-sm font-medium text-amber-800">⚠ This clears all {itemLabel} on this tab back to a blank page.</p>
        </div>
        <p className="text-sm text-gray-600">Consider saving a template first if you want to reuse this data later. Other tabs are not affected.</p>
      </Modal>

      {/* Save template modal */}
      <Modal open={saveModal} onClose={() => setSaveModal(false)} title="Save as Template" size="sm"
        footer={<><Button variant="ghost" onClick={() => setSaveModal(false)}>Cancel</Button><Button variant="primary" onClick={handleSave} disabled={!templateName.trim()}>Save</Button></>}
      >
        <div className="space-y-2">
          <p className="text-sm text-gray-600">Save the current {itemLabel} on this tab as a reusable template you can load into any project later.</p>
          <input value={templateName} onChange={e => setTemplateName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleSave()}
            placeholder="Template name…" autoFocus
            className="w-full border border-gray-200 rounded-lg text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500" />
        </div>
      </Modal>
    </div>
  );
};
