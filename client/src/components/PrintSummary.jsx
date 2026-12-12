import React from 'react';
import { DIMENSION_LABELS } from '../data/samples.js';

export default function PrintSummary({ analysis, brief, checklist }) {
  if (!analysis || !brief) return null;

  const unresolvedItems = (analysis.items || []).filter(
    (i) => i.status === 'unclear' || i.status === 'missing'
  );

  return (
    <div className="hidden print-only max-w-4xl mx-auto p-6 text-[#0F172A] space-y-6">
      <div className="border-b-2 border-[#0B1F3A] pb-3 flex items-baseline justify-between">
        <div>
          <h1 className="font-display text-3xl font-bold text-[#0B1F3A]">Vision — Project Brief</h1>
          <p className="text-xs text-[#475569] mt-1">
            Verified requirement brief · Unresolved details marked “To be confirmed”
          </p>
        </div>
        <span className="text-xs font-bold uppercase tracking-wider text-[#2563EB]">
          BriefReady
        </span>
      </div>

      <section>
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E40AF] mb-2">
          Original Client Request
        </h2>
        <blockquote className="border-l-4 border-[#2563EB] bg-[#EFF6FF] p-3 text-sm italic">
          {analysis.originalRequest}
        </blockquote>
      </section>

      <section>
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E40AF] mb-2">
          Confirmed Brief
        </h2>
        <dl className="grid grid-cols-1 gap-2 text-sm">
          {[
            ['Project Summary', brief.projectSummary],
            ['Scope & Pages', brief.confirmedScope],
            ['Features & Exclusions', brief.confirmedFeatures],
            ['Timeline & Deadline', brief.timeline],
            ['Budget & Pricing', brief.budget],
            ['Technology & Hosting', brief.technology],
            ['Content & Assets', brief.contentAndAssets],
            ['Definition of Done', brief.definitionOfDone],
          ].map(([label, val]) => (
            <div key={label} className="border border-[#E2E8F0] rounded p-2.5">
              <dt className="text-[11px] font-bold uppercase text-[#64748B]">{label}</dt>
              <dd className="mt-0.5">{val || 'To be confirmed'}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E40AF] mb-2">
          Deliverables Checklist
        </h2>
        <ul className="list-disc pl-5 space-y-1 text-sm">
          {checklist.length > 0 ? (
            checklist.map((c) => (
              <li key={c.id}>
                [{c.checked ? 'x' : ' '}] {c.text}
                {c.sourceQuote ? ` — "${c.sourceQuote}"` : ''}
              </li>
            ))
          ) : (
            <li>To be confirmed — no verified deliverables approved yet.</li>
          )}
        </ul>
      </section>

      {unresolvedItems.length > 0 && (
        <section>
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E40AF] mb-2">
            Open & Unresolved Items
          </h2>
          <ul className="space-y-1 text-sm">
            {unresolvedItems.map((it) => (
              <li key={it.id}>
                <strong>[{it.status.toUpperCase()}]</strong> ({DIMENSION_LABELS[it.dimension]}) —{' '}
                {it.title}
                {it.quote ? ` ("${it.quote}")` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#1E40AF] mb-2">
          Prioritized Questions for Client
        </h2>
        <ol className="list-decimal pl-5 space-y-1.5 text-sm">
          {analysis.questions.map((q) => (
            <li key={q.id}>
              <strong>[{q.priority.toUpperCase()}]</strong> {q.question}
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
