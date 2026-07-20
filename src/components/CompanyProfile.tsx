import React, { useRef, useState } from 'react';
import { useStore } from '../store';
import { Button } from './shared/UI';

export const CompanyProfilePanel: React.FC = () => {
  const { company, updateCompany, can } = useStore();
  const canEdit = can('editCompanyProfile');
  const fileRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) { alert('Please select an image file (PNG, JPG, SVG)'); return; }
    if (file.size > 2 * 1024 * 1024) { alert('Logo must be under 2MB'); return; }
    const reader = new FileReader();
    reader.onload = (ev) => {
      updateCompany({ logo: ev.target?.result as string });
    };
    reader.readAsDataURL(file);
  };

  const removeLogo = () => { updateCompany({ logo: null }); if (fileRef.current) fileRef.current.value = ''; };

  const handleSave = () => { setSaving(true); setTimeout(() => setSaving(false), 800); };

  return (
    <div className="space-y-4">
      {/* Logo upload */}
      <div>
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Company Logo</p>
        <div className="flex items-start gap-3">
          {/* Preview */}
          <div className="w-20 h-20 rounded-xl border-2 border-dashed border-gray-200 flex items-center justify-center bg-gray-50 flex-shrink-0 overflow-hidden">
            {company.logo ? (
              <img src={company.logo} alt="Company logo" className="w-full h-full object-contain p-1" />
            ) : (
              <svg className="w-8 h-8 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
              </svg>
            )}
          </div>
          <div className="flex-1 space-y-2">
            <input ref={fileRef} type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
            {canEdit ? (
              <>
                <Button variant="secondary" size="xs" onClick={() => fileRef.current?.click()}
                  icon={<svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/></svg>}
                >{company.logo ? 'Change Logo' : 'Upload Logo'}</Button>
                {company.logo && (
                  <button onClick={removeLogo} className="block text-xs text-red-400 hover:text-red-600">Remove logo</button>
                )}
                <p className="text-xs text-gray-400">PNG, JPG or SVG · Max 2MB</p>
              </>
            ) : (
              <p className="text-xs text-gray-400">No permission to edit company profile</p>
            )}
          </div>
        </div>
      </div>

      {/* Company fields */}
      <div>
        <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Company Details</p>
        <div className="space-y-2">
          {[
            { key: 'name',    label: 'Company Name',   placeholder: 'Avescor Limited' },
            { key: 'tagline', label: 'Tagline',         placeholder: 'Corrosion Engineering & Asset Integrity' },
            { key: 'address', label: 'Address',         placeholder: '14 Aba Road, Port Harcourt' },
            { key: 'phone',   label: 'Phone',           placeholder: '+234 803 000 0000' },
            { key: 'email',   label: 'Email',           placeholder: 'info@avescor.com.ng' },
            { key: 'website', label: 'Website',         placeholder: 'www.avescor.com.ng' },
            { key: 'rcNumber',label: 'RC Number',       placeholder: 'RC 1234567' },
          ].map(field => (
            <div key={field.key}>
              <label className="block text-xs text-gray-500 mb-0.5">{field.label}</label>
              <input
                value={(company as any)[field.key] ?? ''}
                onChange={e => canEdit && updateCompany({ [field.key]: e.target.value })}
                readOnly={!canEdit}
                placeholder={field.placeholder}
                className={`w-full border rounded-lg text-xs px-2.5 py-1.5 focus:outline-none focus:ring-2 focus:ring-navy-500 transition-all
                  ${canEdit ? 'border-gray-200 bg-white hover:border-gray-300' : 'border-gray-100 bg-gray-50 text-gray-500 cursor-default'}`}
              />
            </div>
          ))}
        </div>
      </div>

      {canEdit && (
        <Button variant="success" size="sm" loading={saving} onClick={handleSave} className="w-full justify-center">
          {saving ? 'Saved!' : 'Save Company Profile'}
        </Button>
      )}
    </div>
  );
};
