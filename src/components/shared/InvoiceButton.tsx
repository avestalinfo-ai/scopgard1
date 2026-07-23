import React, { useState } from 'react';
import { useStore } from '../../store';
import { useApp } from '../../context/AppContext';
import type { InvoiceSection } from '../../utils/invoiceGenerator';
import { Button, Modal } from '../shared/UI';

interface InvoiceButtonProps {
  section: InvoiceSection;
  label?: string;
  variant?: 'primary' | 'secondary' | 'ghost';
  size?: 'xs' | 'sm' | 'md';
}

export const InvoiceButton: React.FC<InvoiceButtonProps> = ({
  section, label, variant = 'secondary', size = 'sm'
}) => {
  const { project, company, whatIf, can } = useStore();
  const { currencyConfig, displayMode } = useApp();
  const [loading, setLoading] = useState(false);
  const [preview, setPreview] = useState(false);

  if (!can('viewInvoice')) return null;

  // Display Mode drives which document this button actually produces:
  // "Quotation" hides the Overhead/Profit/Contingency breakdown (client
  // shouldn't see margin structure) while everything else — line items,
  // subtotals, final total — stays the same as a full Invoice. Any other
  // Display Mode (Summary/Detailed/Invoice) still generates a normal
  // Invoice; Summary/Detailed only affect what's shown on-screen, not PDFs.
  const docMode: 'invoice' | 'quotation' = displayMode === 'quotation' ? 'quotation' : 'invoice';
  const docWord = docMode === 'quotation' ? 'Quotation' : 'Invoice';

  const sectionLabels: Record<InvoiceSection, string> = {
    painting:   `Painting ${docWord}`,
    insulation: `Insulation ${docWord}`,
    resources:  `Resources ${docWord}`,
    additional: `Additional Works ${docWord}`,
    full:       `Full Project ${docWord}`,
  };

  const handleGenerate = async () => {
    setLoading(true);
    try {
      const { generateInvoice } = await import('../../utils/invoiceGenerator');
      generateInvoice(section, project, company, whatIf, currencyConfig.symbol, docMode);
    } catch (err) {
      console.error('Invoice generation failed:', err);
      alert('Invoice generation failed. Check console for details.');
    } finally {
      setLoading(false);
      setPreview(false);
    }
  };

  return (
    <>
      <Button
        variant={variant}
        size={size}
        loading={loading}
        onClick={() => setPreview(true)}
        icon={!loading ? (
          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
          </svg>
        ) : undefined}
      >
        {label ?? sectionLabels[section]}
      </Button>

      <Modal
        open={preview}
        onClose={() => setPreview(false)}
        title={sectionLabels[section]}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPreview(false)}>Cancel</Button>
            <Button variant="primary" loading={loading} onClick={handleGenerate}
              icon={<svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>}
            >
              Download PDF
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Company logo preview */}
          <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl border border-gray-100">
            {company.logo ? (
              <img src={company.logo} alt="Logo" className="w-12 h-12 object-contain rounded-lg border border-gray-200 bg-white p-1" />
            ) : (
              <div className="w-12 h-12 rounded-lg border border-dashed border-gray-300 flex items-center justify-center bg-white">
                <svg className="w-6 h-6 text-gray-300" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1} d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" /></svg>
              </div>
            )}
            <div>
              <p className="text-sm font-semibold text-gray-800">{company.name}</p>
              <p className="text-xs text-gray-500">{company.tagline}</p>
              {!company.logo && (
                <p className="text-xs text-amber-600 mt-1">⚠ No logo — add one in Setup → Company Profile</p>
              )}
            </div>
          </div>

          {/* Invoice summary */}
          <div className="space-y-2">
            {[
              ['Invoice Type', sectionLabels[section]],
              ['Project', project.meta.name],
              ['Client', project.meta.clientName],
              ['Reference', project.meta.projectNumber],
              ['Currency', `${currencyConfig.symbol} ${currencyConfig.code}`],
            ].map(([k, v]) => (
              <div key={k} className="flex gap-2">
                <span className="text-xs text-gray-400 w-24 flex-shrink-0">{k}</span>
                <span className="text-xs font-medium text-gray-700">{v}</span>
              </div>
            ))}
          </div>

          <div className="p-2.5 bg-blue-50 rounded-lg border border-blue-100">
            <p className="text-xs text-blue-700">The PDF will be downloaded to your device automatically.</p>
          </div>
        </div>
      </Modal>
    </>
  );
};

// ─── INVOICE TOOLBAR — renders a row of invoice buttons for a section ──────────
interface InvoiceToolbarProps {
  section: InvoiceSection;
}

export const InvoiceToolbar: React.FC<InvoiceToolbarProps> = ({ section }) => {
  const { can } = useStore();
  if (!can('viewInvoice')) return null;

  return (
    <div className="flex items-center gap-2 px-3.5 py-2 bg-amber-50 border-t border-amber-100">
      <svg className="w-3.5 h-3.5 text-amber-600 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 14l6-6m-5.5.5h.01m4.99 5h.01M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16l3.5-2 3.5 2 3.5-2 3.5 2z" />
      </svg>
      <span className="text-xs text-amber-700 font-medium flex-1">Generate invoice for this section</span>
      <InvoiceButton section={section} size="xs" variant="ghost" label="Invoice PDF" />
    </div>
  );
};
