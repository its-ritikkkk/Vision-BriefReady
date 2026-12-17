import React from 'react';
import { DIMENSION_LABELS } from '../data/samples.js';
import {
  deriveSuggestedAcceptanceChecklist,
  recomputePendingQuestionsClient,
} from '../utils/syncAnalysis.js';

function getChecklistIndicator(status, checked) {
  if (status === 'Completed' || (checked && status === 'Completed')) return '[x] Completed';
  if (status === 'In Progress') return '[~] In Progress';
  return '[ ] Pending';
}

export default function PrintSummary({
  analysis,
  brief,
  checklist,
  approvedIds = [],
  docWorkspace = null,
}) {
  if (!analysis || !brief) return null;

  const approvedSet = new Set(approvedIds);
  const unresolvedItems = (analysis.items || []).filter(
    (i) => (i.status === 'unclear' || i.status === 'missing') && !approvedSet.has(i.id)
  );
  const clarifiedItems = (analysis.items || []).filter((i) => i.status === 'clarified');
  const { questions: liveQuestions } = recomputePendingQuestionsClient({
    items: analysis.items || [],
    questions: analysis.questions || [],
    approvedIds,
    negations: analysis.negations || [],
  });

  const overview = docWorkspace?.currentBrief?.overview || {};
  const latestVersion = docWorkspace?.versions?.[0] || null;
  const versionLabel = overview.versionLabel || latestVersion?.versionLabel || null;
  const lastUpdatedAt = overview.lastUpdatedAt || latestVersion?.createdAt || null;
  const generatedAt = overview.generatedAt || new Date().toISOString();

  const acceptanceList =
    docWorkspace?.currentBrief?.acceptanceChecklist?.length > 0
      ? docWorkspace.currentBrief.acceptanceChecklist
      : deriveSuggestedAcceptanceChecklist(analysis.items || [], approvedIds);

  const cleanSummary = String(brief.projectSummary || 'To be confirmed')
    .replace(
      /(\s*All identified requirements are confirmed or owner-approved\.?){2,}/gi,
      ' All identified requirements are confirmed or owner-approved.'
    )
    .trim();

  return (
    <div className="hidden print-only max-w-4xl mx-auto p-4 text-[#0F172A] space-y-4">
      {/* Header & Actual Documentation Version Metadata */}
      <div className="border-b-2 border-[#0B1F3A] pb-2.5 flex items-start justify-between gap-4 print-avoid-break">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#0B1F3A]">
            Vision — Project Documentation Brief
          </h1>
          <p className="text-[11px] text-[#475569] mt-0.5">
            {docWorkspace?.project?.name || 'Verified Project Brief'} · Unresolved details remain
            “To be confirmed” until owner approval.
          </p>
        </div>
        <div className="text-right text-[10px] text-[#334155] shrink-0">
          <div className="font-bold uppercase tracking-wider text-[#2563EB]">
            {versionLabel ? `Version ${versionLabel}` : 'Draft (Unversioned)'}
          </div>
          <div>Generated: {new Date(generatedAt).toLocaleString()}</div>
          {lastUpdatedAt && <div>Last Updated: {new Date(lastUpdatedAt).toLocaleString()}</div>}
        </div>
      </div>

      {/* Quick Table of Contents */}
      <div className="rounded border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-2 text-[10px] text-[#334155] print-avoid-break">
        <strong className="uppercase tracking-wider text-[#1E40AF] mr-2">Sections:</strong>
        1. Client Request &nbsp;·&nbsp; 2. Confirmed Brief & Summary &nbsp;·&nbsp; 3. Deliverables
        Checklist &nbsp;·&nbsp; 4. Acceptance Checklist &nbsp;·&nbsp; 5. Clarifications & Pending
        Questions &nbsp;·&nbsp; 6. Version Metadata
      </div>

      {/* 1. Original Request / Conversation Thread */}
      {analysis.isConversation && Array.isArray(analysis.messages) ? (
        <section className="print-avoid-break">
          <h2 className="print-heading text-[11px] font-bold uppercase tracking-wider text-[#1E40AF] mb-1.5">
            1. Client Conversation Thread
          </h2>
          <div className="space-y-1.5">
            {analysis.messages.map((m) => (
              <div key={m.id} className="border-l-4 border-[#2563EB] bg-[#EFF6FF] p-2 text-xs">
                <div className="text-[10px] font-bold text-[#1E40AF]">
                  {m.id} ({m.timestamp})
                </div>
                <p className="mt-0.5">{m.text}</p>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="print-avoid-break">
          <h2 className="print-heading text-[11px] font-bold uppercase tracking-wider text-[#1E40AF] mb-1.5">
            1. Original Client Request
          </h2>
          <blockquote className="border-l-4 border-[#2563EB] bg-[#EFF6FF] p-2.5 text-xs italic">
            {analysis.originalRequest}
          </blockquote>
        </section>
      )}

      {/* 2. Confirmed Brief & Synthesized Summary */}
      <section className="print-avoid-break">
        <h2 className="print-heading text-[11px] font-bold uppercase tracking-wider text-[#1E40AF] mb-1.5">
          2. Confirmed Project Brief
        </h2>
        <div className="border border-[#E2E8F0] rounded p-2 text-xs mb-2">
          <div className="text-[10px] font-bold uppercase text-[#64748B]">Project Summary</div>
          <div className="mt-0.5 leading-snug">{cleanSummary}</div>
        </div>
        <dl className="grid grid-cols-2 gap-1.5 text-xs">
          {[
            ['Scope & Pages', brief.confirmedScope],
            ['Features & Exclusions', brief.confirmedFeatures],
            ['Timeline & Deadline', brief.timeline],
            ['Budget & Pricing', brief.budget],
            ['Technology & Hosting', brief.technology],
            ['Content & Assets', brief.contentAndAssets],
            ['Definition of Done', brief.definitionOfDone],
          ].map(([label, val]) => (
            <div key={label} className="border border-[#E2E8F0] rounded p-2">
              <dt className="text-[10px] font-bold uppercase text-[#64748B]">{label}</dt>
              <dd className="mt-0.5">{val || 'To be confirmed'}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* 3. Deliverables Checklist */}
      <section className="print-avoid-break">
        <h2 className="print-heading text-[11px] font-bold uppercase tracking-wider text-[#1E40AF] mb-1.5">
          3. Deliverables Checklist
        </h2>
        {checklist.length > 0 ? (
          <table className="w-full border-collapse text-xs border border-[#E2E8F0]">
            <thead>
              <tr className="bg-[#EFF6FF] text-left text-[10px] uppercase text-[#1E40AF]">
                <th className="p-1.5 border border-[#E2E8F0] w-28">Status</th>
                <th className="p-1.5 border border-[#E2E8F0]">Deliverable</th>
                <th className="p-1.5 border border-[#E2E8F0] w-56">Source Evidence</th>
              </tr>
            </thead>
            <tbody>
              {checklist.map((c) => (
                <tr key={c.id} className="print-avoid-break">
                  <td className="p-1.5 border border-[#E2E8F0] font-semibold">
                    {getChecklistIndicator(c.status, c.checked)}
                  </td>
                  <td className="p-1.5 border border-[#E2E8F0]">{c.text}</td>
                  <td className="p-1.5 border border-[#E2E8F0] text-[#475569]">
                    {c.sourceQuote
                      ? `${c.sourceMessageId ? `${c.sourceMessageId}: ` : ''}"${c.sourceQuote}"`
                      : 'Owner brief'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-xs text-[#64748B]">To be confirmed — no verified deliverables yet.</p>
        )}
      </section>

      {/* 4. Acceptance Checklist */}
      <section className="print-avoid-break">
        <h2 className="print-heading text-[11px] font-bold uppercase tracking-wider text-[#1E40AF] mb-1.5">
          4. Acceptance Checklist
        </h2>
        {acceptanceList.length > 0 ? (
          <table className="w-full border-collapse text-xs border border-[#E2E8F0]">
            <thead>
              <tr className="bg-[#EFF6FF] text-left text-[10px] uppercase text-[#1E40AF]">
                <th className="p-1.5 border border-[#E2E8F0] w-28">Status</th>
                <th className="p-1.5 border border-[#E2E8F0] w-20">Req ID</th>
                <th className="p-1.5 border border-[#E2E8F0]">Acceptance Criterion</th>
                <th className="p-1.5 border border-[#E2E8F0] w-48">Verification Method</th>
              </tr>
            </thead>
            <tbody>
              {acceptanceList.map((a) => (
                <tr key={a.id} className="print-avoid-break">
                  <td className="p-1.5 border border-[#E2E8F0] font-semibold">
                    {getChecklistIndicator(a.status, a.status === 'Completed')}
                  </td>
                  <td className="p-1.5 border border-[#E2E8F0] font-mono">
                    {a.requirementCode || '—'}
                  </td>
                  <td className="p-1.5 border border-[#E2E8F0]">{a.criterion}</td>
                  <td className="p-1.5 border border-[#E2E8F0] text-[#475569]">
                    {a.verificationMethod || 'QA Review'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="text-xs text-[#64748B]">
            Pending — acceptance criteria are generated as requirements are confirmed.
          </p>
        )}
      </section>

      {/* 5. Approved Clarifications, Open Decisions & Pending Questions */}
      {clarifiedItems.length > 0 && (
        <section className="print-avoid-break">
          <h2 className="print-heading text-[11px] font-bold uppercase tracking-wider text-[#1E40AF] mb-1">
            5. Owner-Approved Client Clarifications
          </h2>
          <ul className="space-y-1 text-xs">
            {clarifiedItems.map((it) => (
              <li key={it.id}>
                <strong>[CLARIFIED]</strong> {it.id} · {it.title} — Client:{' '}
                <strong>{it.clarification?.answer}</strong> (Approved by{' '}
                {it.clarification?.approvedBy || 'Project Owner'})
              </li>
            ))}
          </ul>
        </section>
      )}

      {unresolvedItems.length > 0 && (
        <section className="print-avoid-break">
          <h2 className="print-heading text-[11px] font-bold uppercase tracking-wider text-[#1E40AF] mb-1">
            Pending Decisions ({unresolvedItems.length})
          </h2>
          <ul className="space-y-1 text-xs">
            {unresolvedItems.map((it) => (
              <li key={it.id}>
                <strong>[{it.status.toUpperCase()}]</strong> ({DIMENSION_LABELS[it.dimension]}) —{' '}
                {it.title}
                {it.quote ? ` (${it.sourceMessageId || 'MSG-001'}: "${it.quote}")` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="print-avoid-break">
        <h2 className="print-heading text-[11px] font-bold uppercase tracking-wider text-[#1E40AF] mb-1">
          Prioritized Questions for Client ({liveQuestions.length})
        </h2>
        {liveQuestions.length > 0 ? (
          <ol className="list-decimal pl-5 space-y-1 text-xs">
            {liveQuestions.map((q) => (
              <li key={q.id}>
                <strong>[{q.priority.toUpperCase()}]</strong> {q.question}
              </li>
            ))}
          </ol>
        ) : (
          <p className="text-xs text-[#047857]">
            None — all identified requirements are confirmed or clarified.
          </p>
        )}
      </section>

      {analysis.isConversation && analysis.supersededRequirements?.length > 0 && (
        <section className="print-avoid-break">
          <h2 className="print-heading text-[11px] font-bold uppercase tracking-wider text-[#1E40AF] mb-1">
            Superseded & Postponed Requirements
          </h2>
          <ul className="space-y-1 text-xs">
            {analysis.supersededRequirements.map((s) => (
              <li key={s.id}>
                <strong>[{(s.changeType || 'superseded').toUpperCase()}]</strong> {s.id} · {s.title}
                {s.changeExplanation ? ` — ${s.changeExplanation}` : ''}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* 6. Version History Metadata */}
      <section className="border-t border-[#CBD5E1] pt-2 text-[10px] text-[#475569] print-avoid-break">
        <strong>Documentation Version Metadata:</strong>{' '}
        {versionLabel ? `${versionLabel}` : 'Draft (Unversioned)'} · Generated:{' '}
        {new Date(generatedAt).toUTCString()}
        {lastUpdatedAt ? ` · Last Updated: ${new Date(lastUpdatedAt).toUTCString()}` : ''}
        {overview.changeSummary ? ` · Latest Change: ${overview.changeSummary}` : ''}
      </section>
    </div>
  );
}
