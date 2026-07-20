import React, { useState } from 'react';
import termsMd from '../../legal/terms-and-conditions.md?raw';
import privacyMd from '../../legal/privacy-policy.md?raw';
import { CURRENT_TERMS_VERSION, CURRENT_PRIVACY_VERSION } from '../../data/legalVersions';
import { SimpleMarkdown } from './MarkdownViewer';

interface TermsGateModalProps {
  onAccept: () => void;
  /** true while a cloud accept_terms() call is in flight */
  submitting?: boolean;
}

export const TermsGateModal: React.FC<TermsGateModalProps> = ({ onAccept, submitting }) => {
  const [tab, setTab] = useState<'terms' | 'privacy'>('terms');
  const [checked, setChecked] = useState(false);

  return (
    <div className="fixed inset-0 z-[100] bg-navy-900/70 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[85vh] flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-100">
          <h2 className="text-base font-bold text-gray-800">Before you continue — Beta Terms &amp; Privacy</h2>
          <p className="text-xs text-gray-400 mt-0.5">
            You must read and accept these before using Scopgard's open beta.
          </p>
          <div className="flex gap-1.5 mt-3 text-xs">
            <button
              onClick={() => setTab('terms')}
              className={`px-3 py-1 rounded-full font-medium border ${tab === 'terms' ? 'bg-navy-700 text-white border-navy-700' : 'bg-white text-gray-500 border-gray-200'}`}
            >
              Terms &amp; Conditions
            </button>
            <button
              onClick={() => setTab('privacy')}
              className={`px-3 py-1 rounded-full font-medium border ${tab === 'privacy' ? 'bg-navy-700 text-white border-navy-700' : 'bg-white text-gray-500 border-gray-200'}`}
            >
              Privacy Policy
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-3">
          <SimpleMarkdown text={tab === 'terms' ? termsMd : privacyMd} />
        </div>

        <div className="px-6 py-4 border-t border-gray-100 bg-gray-50 space-y-3">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-gray-300 text-navy-700 focus:ring-navy-500"
            />
            <span className="text-xs text-gray-600">
              I have read and agree to the Scopgard Beta Testing Terms and Conditions
              (v{CURRENT_TERMS_VERSION}) and Privacy Policy (v{CURRENT_PRIVACY_VERSION}),
              including that data I enter is stored and not guaranteed
              confidential or persistent (Terms §2 &amp; §4), and that I'm
              responsible for my own obligations if I choose to enter real
              third-party personal data.
            </span>
          </label>
          <button
            onClick={onAccept}
            disabled={!checked || submitting}
            className="w-full py-2.5 rounded-xl bg-navy-700 hover:bg-navy-800 text-white font-semibold text-sm
                       transition-all disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
          >
            {submitting ? 'Saving…' : 'I Agree — Continue to Scopgard'}
          </button>
        </div>
      </div>
    </div>
  );
};
