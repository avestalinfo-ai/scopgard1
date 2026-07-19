import React, { useState, useRef } from 'react';
import { Upload, X, AlertCircle } from 'lucide-react';
import { parseImportedFile, ImportValidationError } from '../../lib/persistence/exportImport';
import { saveProject } from '../../lib/persistence/projectService';
import { useStore } from '../../store';

export const ImportProjectModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  const [errors, setErrors] = useState<string[] | null>(null);
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const refreshLibrary = useStore((s) => s.refreshLibrary);

  if (!open) return null;

  const handleFile = async (file: File) => {
    setErrors(null);
    setImporting(true);
    try {
      if (!file.name.endsWith('.scopgard') && !file.name.endsWith('.estcope') && !file.name.endsWith('.json')) {
        throw new ImportValidationError(['Expected a .scopgard or .json file.']);
      }
      const project = await parseImportedFile(file);
      await saveProject(project, { takeSnapshot: true, snapshotLabel: 'Imported' });
      await refreshLibrary();
      onClose();
    } catch (err) {
      if (err instanceof ImportValidationError) {
        setErrors(err.issues);
      } else {
        setErrors([err instanceof Error ? err.message : 'Import failed for an unknown reason.']);
      }
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-navy-900">Import Project</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600">
            <X size={18} />
          </button>
        </div>

        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const file = e.dataTransfer.files?.[0];
            if (file) handleFile(file);
          }}
          className="border-2 border-dashed border-gray-200 rounded-xl p-8 text-center cursor-pointer hover:border-teal-400 transition-colors"
        >
          <Upload className="mx-auto text-gray-400 mb-2" size={28} />
          <p className="text-sm text-gray-600">
            {importing ? 'Validating and importing…' : 'Drop a .scopgard or .json file here, or click to browse'}
          </p>
          <input
            ref={fileInputRef}
            type="file"
            accept=".scopgard,.estcope,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleFile(file);
            }}
          />
        </div>

        {errors && (
          <div className="mt-4 bg-red-50 border border-red-200 rounded-xl p-3">
            <div className="flex items-center gap-2 text-red-700 text-sm font-medium mb-1">
              <AlertCircle size={15} /> Couldn't import this file
            </div>
            <ul className="text-xs text-red-600 space-y-0.5 pl-5 list-disc">
              {errors.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
          </div>
        )}

        <p className="text-xs text-gray-400 mt-4">
          Imported projects are always saved as a new project — they won't overwrite anything existing, even if
          the file was originally exported from this same project.
        </p>
      </div>
    </div>
  );
};
