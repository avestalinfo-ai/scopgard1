import React, { useState } from 'react';
import termsMd from '../../legal/terms-and-conditions.md?raw';
import privacyMd from '../../legal/privacy-policy.md?raw';
import dpaMd from '../../legal/company-data-processing-agreement.md?raw';
import { SimpleMarkdown } from './MarkdownViewer';

type DocKey = 'terms' | 'privacy' | 'dpa';

const DOCS: Record<DocKey, { label: string; text: string }> = {
  terms:   { label: 'Terms & Conditions', text: termsMd },
  privacy: { label: 'Privacy Policy',     text: privacyMd },
  dpa:     { label: 'Data Processing Agreement', text: dpaMd },
};

interface LegalDocsModalProps {
  initialDoc?: DocKey;
  onClose: () => void;
}

/** Read-only viewer for the three legal documents — no acceptance
 *  checkbox, no blocking. Distinct from TermsGateModal, which is the
 *  gate a signed-in user must clear before using the app at all. This is
 *  just "let me read that again" access, surfaced from Preferences. */
export const LegalDocsModal: React.FC<LegalDocsModalProps> = ({ initialDoc = 'terms', onClose }) => {
  const [doc, setDoc] = useState<DocKey>(initialDoc);

  return (
    <div className="fixed inset-0 z-[100] bg-navy-900/70 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-gray-100 flex items-start justify-between">
          <div>
            <h2 className="text-base font-bold text-gray-800">Legal Documents</h2>
            <div className="flex gap-1.5 mt-3 text-xs">
              {(Object.keys(DOCS) as DocKey[]).map((key) => (
                <button
                  key={key}
                  onClick={() => setDoc(key)}
                  className={`px-3 py-1 rounded-full font-medium border ${doc === key ? 'bg-navy-700 text-white border-navy-700' : 'bg-white text-gray-500 border-gray-200'}`}
                >
                  {DOCS[key].label}
                </button>
              ))}
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1 -mt-1 -mr-1">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12"/></svg>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-3">
          <SimpleMarkdown text={DOCS[doc].text} />
        </div>

        {doc === 'dpa' && (
          <div className="px-6 py-3 border-t border-gray-100 bg-gray-50 text-xs text-gray-500">
            To request or execute this agreement for your company, contact{' '}
            <a href="mailto:info@avescor.com.ng" className="text-navy-700 font-medium hover:underline">
              info@avescor.com.ng
            </a>.
          </div>
        )}
      </div>
    </div>
  );
};
