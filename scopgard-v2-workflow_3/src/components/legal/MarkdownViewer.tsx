import React from 'react';

/** Very small markdown-ish renderer — headers, blockquotes, lists, and
 *  paragraphs — enough for Scopgard's legal documents without pulling in a
 *  new dependency. Shared by TermsGateModal (acceptance flow) and
 *  LegalDocsModal (read-only viewer). */
export function SimpleMarkdown({ text }: { text: string }) {
  const lines = text.split('\n');
  const blocks: React.ReactNode[] = [];
  let listBuffer: string[] = [];

  function flushList() {
    if (listBuffer.length) {
      blocks.push(
        <ul key={`ul-${blocks.length}`} className="list-disc pl-5 space-y-1 my-2">
          {listBuffer.map((item, i) => <li key={i}>{item}</li>)}
        </ul>
      );
      listBuffer = [];
    }
  }

  lines.forEach((line, i) => {
    const trimmed = line.trim();
    if (trimmed.startsWith('# ')) { flushList(); blocks.push(<h1 key={i} className="text-lg font-bold mt-4 mb-2">{trimmed.slice(2)}</h1>); }
    else if (trimmed.startsWith('## ')) { flushList(); blocks.push(<h2 key={i} className="text-base font-semibold mt-4 mb-1.5">{trimmed.slice(3)}</h2>); }
    else if (trimmed.startsWith('> ')) { flushList(); blocks.push(<blockquote key={i} className="border-l-2 border-amber-400 bg-amber-50 pl-3 py-1.5 my-2 text-xs text-amber-800">{trimmed.slice(2).replace(/^⚠️\s*/, '⚠️ ')}</blockquote>); }
    else if (trimmed.startsWith('- ')) { listBuffer.push(trimmed.slice(2).replace(/\*\*(.+?)\*\*/g, '$1')); }
    else if (trimmed === '---') { flushList(); blocks.push(<hr key={i} className="my-3 border-gray-100" />); }
    else if (trimmed.length === 0) { flushList(); }
    else { flushList(); blocks.push(<p key={i} className="text-xs text-gray-600 leading-relaxed my-1.5">{trimmed.replace(/\*\*(.+?)\*\*/g, '$1')}</p>); }
  });
  flushList();
  return <>{blocks}</>;
}
