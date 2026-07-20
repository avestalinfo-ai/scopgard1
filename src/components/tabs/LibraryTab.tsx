import React, { useEffect, useState } from 'react';
import { useStore } from '../../store';
import { InvoiceButton } from '../shared/InvoiceButton';
import { Card, Button, Badge, EmptyState, Modal, Input, SectionHeader, Divider } from '../shared/UI';
import { exportProject } from '../../lib/persistence/exportImport';
import { getProject } from '../../lib/persistence/projectService';
import { ImportProjectModal } from '../dashboard/ImportProjectModal';

const STATUS_COLOR: Record<string, string> = {
  draft: 'gray', review: 'amber', approved: 'green', submitted: 'blue',
};

export const LibraryTab: React.FC = () => {
  const {
    project, projectLibrary, snapshots, can,
    newProject, loadProjectFromLibrary, deleteProjectFromLibrary, duplicateProjectInLibrary,
    restoreSnapshot, deleteSnapshot, takeSnapshot, updateMeta,
    saveProjectToLibrary, loadSampleProject, loadBlankProject,
    refreshLibrary, refreshSnapshots,
    librarySearchQuery, libraryStatusFilter, setLibrarySearchQuery, setLibraryStatusFilter,
  } = useStore();

  const canEdit = can('editProjectLibrary');
  const canSnap = can('manageSnapshots');
  const canView = can('viewProjectLibrary');

  const [newProjectModal, setNewProjectModal] = useState(false);
  const [editMetaModal, setEditMetaModal] = useState(false);
  const [metaForm, setMetaForm] = useState({ name: project.meta.name, clientName: project.meta.clientName, projectNumber: project.meta.projectNumber, location: project.meta.location });
  const [snapLabel, setSnapLabel] = useState('');
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmLoadBlank, setConfirmLoadBlank] = useState(false);
  const [confirmLoadSample, setConfirmLoadSample] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [exportingId, setExportingId] = useState<string | null>(null);

  // The library list and snapshot history are now sourced from IndexedDB
  // (see store/index.ts's bootstrapPersistence) rather than kept in the
  // persisted localStorage blob. Refresh on mount so this tab always shows
  // what's actually saved, even if bootstrapPersistence ran before this
  // tab existed on screen.
  useEffect(() => {
    refreshLibrary();
    refreshSnapshots();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filteredLibrary = projectLibrary.filter((p) => {
    const q = librarySearchQuery.trim().toLowerCase();
    const matchesQuery = !q || p.name.toLowerCase().includes(q) || p.clientName.toLowerCase().includes(q) || p.projectNumber.toLowerCase().includes(q);
    const matchesStatus = libraryStatusFilter === 'all' || p.status === libraryStatusFilter;
    return matchesQuery && matchesStatus;
  });

  const handleDuplicate = async (id: string, name: string) => {
    await duplicateProjectInLibrary(id, `${name} (Copy)`);
  };

  const handleExportProject = async (id: string) => {
    setExportingId(id);
    try {
      const full = await getProject(id);
      if (full) exportProject(full);
    } finally {
      setExportingId(null);
    }
  };

  const openEditMeta = () => {
    setMetaForm({ name: project.meta.name, clientName: project.meta.clientName, projectNumber: project.meta.projectNumber, location: project.meta.location });
    setEditMetaModal(true);
  };
  const saveMeta = () => { updateMeta(metaForm); saveProjectToLibrary(); setEditMetaModal(false); };

  const handleNewProject = () => { newProject(); setNewProjectModal(false); };

  const handleSnapshot = () => {
    if (!snapLabel.trim()) return;
    takeSnapshot(snapLabel.trim());
    setSnapLabel('');
  };

  const formatDate = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  return (
    <div className="p-4 space-y-5 h-full overflow-y-auto">
      {/* Current project info bar */}
      <Card>
        <div className="flex items-start justify-between gap-4">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <Badge color="navy" dot>Current Project</Badge>
              <Badge color={STATUS_COLOR[project.meta.status]}>{project.meta.status}</Badge>
            </div>
            <h2 className="text-base font-bold text-gray-800">{project.meta.name}</h2>
            <p className="text-sm text-gray-500 mt-0.5">{project.meta.clientName} · {project.meta.projectNumber}</p>
            <p className="text-xs text-gray-400 mt-0.5">{project.meta.location}</p>
          </div>
          <div className="flex flex-col items-end gap-2">
            {canEdit && (
              <Button variant="secondary" size="sm" onClick={openEditMeta}
                icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></svg>}
              >Edit Details</Button>
            )}
            {canEdit && (
              <Button variant="success" size="sm" onClick={() => saveProjectToLibrary()}
                icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" /></svg>}
              >Save to Library</Button>
            )}
          </div>
        </div>
      </Card>

      <div className="grid lg:grid-cols-2 gap-5">
        {/* Snapshot history */}
        <Card noPad>
          <div className="px-4 pt-4 pb-2">
            <SectionHeader
              title="Snapshot History"
              subtitle={`${snapshots.filter(s => s.projectId === project.meta.id).length} snapshots for this project`}
              icon={<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
            />
            {canSnap && (
              <div className="flex gap-2 mb-3">
                <input
                  value={snapLabel}
                  onChange={e => setSnapLabel(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSnapshot()}
                  placeholder="Snapshot label…"
                  className="flex-1 border border-gray-200 rounded-lg text-sm px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500 placeholder-gray-400"
                />
                <Button variant="primary" size="sm" onClick={handleSnapshot} disabled={!snapLabel.trim()}>
                  Save
                </Button>
              </div>
            )}
          </div>

          {/* Quick Start — Blank / Sample Project */}
          <div className="px-4 pb-3 space-y-1.5">
            <p className="px-0 pt-1 pb-1 text-xs font-semibold text-gray-400 uppercase tracking-wider">Quick Start</p>
            <div className="flex items-center gap-3 py-2 px-3 rounded-lg border border-gray-100 bg-gray-50">
              <div className="w-8 h-8 rounded-lg bg-gray-200 flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 13h6m-3-3v6m-9 1V7a2 2 0 012-2h6l2 2h6a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2z" /></svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-800">Blank Project</p>
                <p className="text-xs text-gray-400">Every tab starts empty — build up from scratch</p>
              </div>
              {canEdit && <Button variant="ghost" size="xs" onClick={() => setConfirmLoadBlank(true)}>Restore</Button>}
            </div>
            <div className="flex items-center gap-3 py-2 px-3 rounded-lg border border-navy-100 bg-navy-50">
              <div className="w-8 h-8 rounded-lg bg-navy-600 flex items-center justify-center flex-shrink-0">
                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-gray-800">Sample Project</p>
                <p className="text-xs text-gray-400">Bonny Terminal Tank Farm — fully populated demo data</p>
              </div>
              {canEdit && <Button variant="ghost" size="xs" onClick={() => setConfirmLoadSample(true)}>Restore</Button>}
            </div>
          </div>

          <Divider />

          {snapshots.filter(s => s.projectId === project.meta.id).length === 0 ? (
            <EmptyState
              title="No snapshots yet"
              description="Snapshots freeze the current state so you can compare scenarios."
              icon={<svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>}
            />
          ) : (
            <div className="divide-y divide-gray-50 px-4 pb-3">
              {snapshots.filter(s => s.projectId === project.meta.id).map(snap => (
                <div key={snap.id} className="flex items-center gap-3 py-2.5">
                  <div className="w-8 h-8 rounded-lg bg-navy-50 flex items-center justify-center flex-shrink-0">
                    <svg className="w-4 h-4 text-navy-500" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{snap.label}</p>
                    <p className="text-xs text-gray-400">{formatDate(snap.createdAt)} · by {snap.createdBy}</p>
                  </div>
                  <div className="flex items-center gap-1.5 flex-shrink-0">
                    {can('viewSnapshots') && (
                      <Button variant="ghost" size="xs" onClick={() => restoreSnapshot(snap.id)}>Restore</Button>
                    )}
                    {canSnap && (
                      <button onClick={() => deleteSnapshot(snap.id)} className="p-1.5 text-gray-300 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" /></svg>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        {/* Project library */}
        <Card noPad>
          <div className="px-4 pt-4 pb-2">
            <SectionHeader
              title="Project Library"
              subtitle={`${projectLibrary.length} saved projects`}
              icon={<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" /></svg>}
              action={
                <div className="flex gap-1.5">
                  {canEdit && (
                    <Button variant="secondary" size="xs" onClick={() => setImportModalOpen(true)}
                      icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-8-4V4m0 0L8 8m4-4l4 4"/></svg>}
                    >Import</Button>
                  )}
                  {canEdit && (
                    <Button variant="primary" size="xs" onClick={() => setNewProjectModal(true)}
                      icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" /></svg>}
                    >New Project</Button>
                  )}
                </div>
              }
            />
            {/* Search & status filter — projectLibrary is now a live query
                against IndexedDB (see refreshLibrary), so this always
                reflects what's actually saved, not a stale in-memory list. */}
            {projectLibrary.length > 0 && (
              <div className="flex gap-2 mt-1 mb-2">
                <input
                  value={librarySearchQuery}
                  onChange={e => setLibrarySearchQuery(e.target.value)}
                  placeholder="Search by name, client, or project #…"
                  className="flex-1 border border-gray-200 rounded-lg text-xs px-3 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500 placeholder-gray-400"
                />
                <select
                  value={libraryStatusFilter}
                  onChange={e => setLibraryStatusFilter(e.target.value)}
                  className="border border-gray-200 rounded-lg text-xs px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500"
                >
                  <option value="all">All statuses</option>
                  {(['draft','review','approved','submitted'] as const).map(s => (
                    <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {projectLibrary.length === 0 ? (
            <EmptyState
              title="No projects in library"
              description="Save the current project to the library to build your project history."
              icon={<svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" /></svg>}
            />
          ) : filteredLibrary.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-gray-400 text-center py-6">No projects match your search.</p>
          ) : (
            <div className="divide-y divide-gray-50 px-4 pb-3">
              {filteredLibrary.map(proj => {
                const isActive = proj.id === project.meta.id;
                return (
                  <div key={proj.id} className={`flex items-center gap-3 py-2.5 ${isActive ? 'bg-navy-50 -mx-4 px-4 rounded' : ''}`}>
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${isActive ? 'bg-navy-600' : 'bg-gray-100'}`}>
                      <svg className={`w-4 h-4 ${isActive ? 'text-white' : 'text-gray-400'}`} fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-medium text-gray-800 truncate">{proj.name}</p>
                        {isActive && <Badge color="navy">Active</Badge>}
                      </div>
                      <p className="text-xs text-gray-400">{proj.clientName} · Updated {formatDate(proj.updatedAt)}</p>
                    </div>
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <Badge color={STATUS_COLOR[proj.status]}>{proj.status}</Badge>
                      {canView && !isActive && (
                        <Button variant="ghost" size="xs" onClick={() => loadProjectFromLibrary(proj.id)}>Open</Button>
                      )}
                      {canEdit && (
                        <button onClick={() => handleDuplicate(proj.id, proj.name)} title="Duplicate"
                          className="p-1.5 text-gray-300 hover:text-navy-600 rounded-lg hover:bg-navy-50 transition-colors">
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" /></svg>
                        </button>
                      )}
                      <button onClick={() => handleExportProject(proj.id)} disabled={exportingId === proj.id} title="Export .scopgard"
                        className="p-1.5 text-gray-300 hover:text-navy-600 rounded-lg hover:bg-navy-50 transition-colors disabled:opacity-40">
                        <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>
                      </button>
                      {canEdit && (
                        <button
                          onClick={() => setConfirmDelete(proj.id)}
                          className="p-1.5 text-gray-300 hover:text-red-500 rounded-lg hover:bg-red-50 transition-colors"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      <ImportProjectModal open={importModalOpen} onClose={() => setImportModalOpen(false)} />

      {/* Export section */}
      {/* Export & Invoice section */}
      <Card>
        <SectionHeader
          title="Export & Invoices"
          subtitle="Download PDFs, invoices, or raw data"
          icon={<svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></svg>}
        />

        {/* Per-section invoices */}
        {can('viewInvoice') && (
          <div className="mb-4">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Per-Section Invoices</p>
            <div className="grid grid-cols-2 gap-2">
              <InvoiceButton section="painting"   label="🎨 Painting Invoice"   size="sm" variant="secondary" />
              <InvoiceButton section="insulation" label="🌡 Insulation Invoice"  size="sm" variant="secondary" />
              <InvoiceButton section="resources"  label="👥 Resources Invoice"  size="sm" variant="secondary" />
              <InvoiceButton section="additional" label="📦 Additional Invoice"  size="sm" variant="secondary" />
            </div>
            <div className="mt-2">
              <InvoiceButton section="full" label="📄 Full Project Invoice (All Sections)" size="sm" variant="primary" />
            </div>
          </div>
        )}

        {/* Data export */}
        <div>
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Data Export</p>
          <div className="flex flex-wrap gap-2">
            {can('exportJSON') && (
              <Button
                variant="secondary" size="sm"
                icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" /></svg>}
                onClick={() => {
                  const filename = `Scopgard_${project.meta.projectNumber}_${new Date().toISOString().slice(0, 10)}.json`;
                  const blob = new Blob([JSON.stringify(project, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a'); a.href = url; a.download = filename; a.click();
                  URL.revokeObjectURL(url);
                }}
              >Export JSON</Button>
            )}
          </div>
        </div>
      </Card>

      {/* New project modal */}
      <Modal open={newProjectModal} onClose={() => setNewProjectModal(false)} title="Start New Project" size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setNewProjectModal(false)}>Cancel</Button>
            <Button variant="danger" onClick={handleNewProject}>Yes, Start New</Button>
          </>
        }
      >
        <div className="py-2 space-y-3">
          <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl">
            <p className="text-sm font-medium text-amber-800">⚠ This will replace the current project with fresh sample data.</p>
            <p className="text-xs text-amber-600 mt-1">Save a snapshot or export JSON first if you want to keep current work.</p>
          </div>
          <p className="text-sm text-gray-600">The current project <strong>{project.meta.name}</strong> will be cleared. All unsaved changes will be lost.</p>
        </div>
      </Modal>

      {/* Edit meta modal */}
      <Modal open={editMetaModal} onClose={() => setEditMetaModal(false)} title="Edit Project Details" size="md"
        footer={<><Button variant="ghost" onClick={() => setEditMetaModal(false)}>Cancel</Button><Button variant="primary" onClick={saveMeta}>Save Details</Button></>}
      >
        <div className="space-y-3">
          <Input label="Project Name" value={metaForm.name} onChange={e => setMetaForm(f => ({ ...f, name: e.target.value }))} />
          <Input label="Client Name" value={metaForm.clientName} onChange={e => setMetaForm(f => ({ ...f, clientName: e.target.value }))} />
          <Input label="Project Number" value={metaForm.projectNumber} onChange={e => setMetaForm(f => ({ ...f, projectNumber: e.target.value }))} />
          <Input label="Location" value={metaForm.location} onChange={e => setMetaForm(f => ({ ...f, location: e.target.value }))} />
        </div>
      </Modal>

      {/* Confirm load blank project */}
      <Modal open={confirmLoadBlank} onClose={() => setConfirmLoadBlank(false)} title="Load Blank Project" size="sm"
        footer={<><Button variant="ghost" onClick={() => setConfirmLoadBlank(false)}>Cancel</Button><Button variant="danger" onClick={() => { loadBlankProject(); setConfirmLoadBlank(false); }}>Yes, Load Blank</Button></>}
      >
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl mb-3">
          <p className="text-sm font-medium text-amber-800">⚠ This will replace the current project with an empty template.</p>
        </div>
        <p className="text-sm text-gray-600">All tabs will be cleared. Save a snapshot or export JSON first if you want to keep current work.</p>
      </Modal>

      {/* Confirm load sample project */}
      <Modal open={confirmLoadSample} onClose={() => setConfirmLoadSample(false)} title="Load Sample Project" size="sm"
        footer={<><Button variant="ghost" onClick={() => setConfirmLoadSample(false)}>Cancel</Button><Button variant="primary" onClick={() => { loadSampleProject(); setConfirmLoadSample(false); }}>Yes, Load Sample</Button></>}
      >
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl mb-3">
          <p className="text-sm font-medium text-amber-800">⚠ This will replace the current project with the Bonny Terminal Tank Farm demo data.</p>
        </div>
        <p className="text-sm text-gray-600">All tabs will be populated with example data. Save a snapshot or export JSON first if you want to keep current work.</p>
      </Modal>

      {/* Confirm delete modal */}
      <Modal open={!!confirmDelete} onClose={() => setConfirmDelete(null)} title="Delete Project" size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmDelete(null)}>Cancel</Button>
            <Button variant="danger" onClick={() => { if (confirmDelete) deleteProjectFromLibrary(confirmDelete); setConfirmDelete(null); }}>Delete</Button>
          </>
        }
      >
        <p className="text-sm text-gray-600">Are you sure you want to remove this project from the library? This cannot be undone.</p>
      </Modal>
    </div>
  );
};
