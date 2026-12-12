import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Download,
  HelpCircle,
  ListChecks,
  Plus,
  Printer,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { DIMENSION_LABELS } from '../data/samples.js';
import { formatBriefAsMarkdown, formatQuestionsForClient } from '../utils/markdown.js';

const BRIEF_FIELDS = [
  { key: 'projectSummary', label: 'Project Summary', rows: 2 },
  { key: 'confirmedScope', label: 'Scope & Pages', rows: 2 },
  { key: 'confirmedFeatures', label: 'Features & Exclusions', rows: 2 },
  { key: 'timeline', label: 'Timeline & Deadline', rows: 1 },
  { key: 'budget', label: 'Budget & Pricing', rows: 1 },
  { key: 'technology', label: 'Technology & Hosting', rows: 1 },
  { key: 'contentAndAssets', label: 'Content & Assets', rows: 1 },
  { key: 'definitionOfDone', label: 'Definition of Done', rows: 1 },
];

function StatusBadge({ status, approved }) {
  if (approved) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide bg-[#E6F4ED] text-[#156F4B]">
        Approved
      </span>
    );
  }
  if (status === 'confirmed') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide bg-[#E6F4ED] text-[#156F4B]">
        Confirmed
      </span>
    );
  }
  if (status === 'unclear') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide bg-[#FDF3DF] text-[#9E5B10]">
        Unclear
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide bg-[#FCECEC] text-[#9E2A2B]">
      Missing
    </span>
  );
}

function PriorityBadge({ priority }) {
  if (priority === 'blocker') {
    return (
      <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide bg-[#FCECEC] text-[#9E2A2B]">
        Blocker
      </span>
    );
  }
  if (priority === 'polish') {
    return (
      <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide bg-[#E6EEF0] text-[#19535F]">
        Polish
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded text-[11px] font-bold uppercase tracking-wide bg-[#FDF3DF] text-[#9E5B10]">
      Important
    </span>
  );
}

export default function AuditPanel({
  analysis,
  activeTab,
  onTabChange,
  selectedItemId,
  onSelectItem,
  approvedIds,
  onToggleApproveItem,
  brief,
  onChangeBriefField,
  checklist,
  onToggleChecklist,
  onUpdateChecklistText,
  onAddChecklistItem,
  onRemoveChecklistItem,
  reviewApproved,
  onToggleReviewApproved,
}) {
  const [dimensionFilter, setDimensionFilter] = useState('all');
  const [newChecklistText, setNewChecklistText] = useState('');
  const [copiedState, setCopiedState] = useState('');

  if (!analysis) {
    return (
      <section className="bg-white border border-[#D4DFE2] rounded-xl p-8 flex flex-col items-center justify-center text-center min-h-[420px] shadow-xs">
        <div className="w-12 h-12 rounded-full bg-[#E6EEF0] flex items-center justify-center mb-4">
          <ListChecks className="w-6 h-6 text-[#0F2C33]" />
        </div>
        <h2 className="font-display text-xl font-bold text-[#0F2C33] mb-2">
          A brief should never invent a commitment.
        </h2>
        <p className="text-sm text-[#4A5D62] max-w-md mb-6">
          Paste a client message on the left or choose one of the three sample requests to
          separate confirmed requirements from unclear wording and missing decisions.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left max-w-lg w-full">
          <div className="p-3 rounded-lg bg-[#F7F6F2] border border-[#E2E8EA]">
            <div className="text-xs font-bold text-[#0F2C33] mb-1">01 Evidence</div>
            <div className="text-xs text-[#4A5D62]">
              Every confirmed or unclear item cites an exact phrase.
            </div>
          </div>
          <div className="p-3 rounded-lg bg-[#F7F6F2] border border-[#E2E8EA]">
            <div className="text-xs font-bold text-[#0F2C33] mb-1">02 Gaps</div>
            <div className="text-xs text-[#4A5D62]">
              Rules check 6 dimensions for missing decisions.
            </div>
          </div>
          <div className="p-3 rounded-lg bg-[#F7F6F2] border border-[#E2E8EA]">
            <div className="text-xs font-bold text-[#0F2C33] mb-1">03 Questions</div>
            <div className="text-xs text-[#4A5D62]">
              Blocker questions come before polish details.
            </div>
          </div>
        </div>
      </section>
    );
  }

  const copyText = async (key, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedState(key);
      setTimeout(() => setCopiedState(''), 2000);
    } catch {
      setCopiedState('');
    }
  };

  const handleAddDeliverable = (e) => {
    e.preventDefault();
    const trimmed = newChecklistText.trim();
    if (!trimmed) return;
    onAddChecklistItem(trimmed);
    setNewChecklistText('');
  };

  const handleDownloadMarkdown = () => {
    const md = formatBriefAsMarkdown({
      originalRequest: analysis.originalRequest,
      brief,
      checklist,
      items: analysis.items,
      questions: analysis.questions,
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vision-project-brief.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const statusOrder = { confirmed: 0, unclear: 1, missing: 2 };
  const filteredItems = analysis.items
    .filter((item) => dimensionFilter === 'all' || item.dimension === dimensionFilter)
    .slice()
    .sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);

  const counts = {
    confirmed: analysis.items.filter((i) => i.status === 'confirmed' || approvedIds.includes(i.id)).length,
    unclear: analysis.items.filter((i) => i.status === 'unclear' && !approvedIds.includes(i.id)).length,
    missing: analysis.items.filter((i) => i.status === 'missing').length,
  };

  const unresolvedFieldCount = BRIEF_FIELDS.filter(
    (f) => (brief[f.key] || '').trim().toLowerCase() === 'to be confirmed'
  ).length;

  return (
    <section className="bg-white border border-[#D4DFE2] rounded-xl shadow-xs flex flex-col">
      {/* Tab Navigation */}
      <div className="border-b border-[#E2E8EA] px-4 pt-3 flex flex-wrap items-center justify-between gap-2 no-print">
        <div className="flex gap-1">
          {[
            { id: 'audit', label: 'Requirement Audit' },
            { id: 'brief', label: 'Brief & Checklist' },
            { id: 'questions', label: `Client Questions (${analysis.questions.length})` },
          ].map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-t-lg border-b-2 transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0F2C33] text-[#0F2C33] bg-[#F7F6F2]/70'
                    : 'border-transparent text-[#4A5D62] hover:text-[#0F2C33]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 pb-2 text-xs">
          <span className="px-2 py-0.5 rounded-full bg-[#E6F4ED] text-[#156F4B] font-semibold">
            {counts.confirmed} Confirmed
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#FDF3DF] text-[#9E5B10] font-semibold">
            {counts.unclear} Unclear
          </span>
          <span className="px-2 py-0.5 rounded-full bg-[#FCECEC] text-[#9E2A2B] font-semibold">
            {counts.missing} Missing
          </span>
        </div>
      </div>

      {/* Tab 1: Requirement Audit */}
      {activeTab === 'audit' && (
        <div className="p-5 flex flex-col gap-4">
          {analysis.metadata?.rejectedQuotesCount > 0 && (
            <div className="flex items-start gap-2 rounded-lg bg-[#FDF3DF] border border-[#E5A952] p-3 text-xs text-[#7D460A]">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Exact quote check:</strong> Rejected{' '}
                {analysis.metadata.rejectedQuotesCount} unverified quote(s) not found verbatim in
                the client message and kept them out of confirmed requirements.
              </span>
            </div>
          )}

          {/* Dimension Filter */}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setDimensionFilter('all')}
              className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                dimensionFilter === 'all'
                  ? 'bg-[#0F2C33] text-white'
                  : 'bg-[#F7F6F2] text-[#4A5D62] hover:text-[#0F2C33]'
              }`}
            >
              All 6 Dimensions
            </button>
            {Object.entries(DIMENSION_LABELS).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDimensionFilter(key)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                  dimensionFilter === key
                    ? 'bg-[#0F2C33] text-white'
                    : 'bg-[#F7F6F2] text-[#4A5D62] hover:text-[#0F2C33]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Audit Cards */}
          <div className="flex flex-col gap-2.5">
            {filteredItems.map((item) => {
              const isSelected = item.id === selectedItemId;
              const isApproved = approvedIds.includes(item.id);

              return (
                <div
                  key={item.id}
                  onClick={() => onSelectItem(item)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectItem(item);
                    }
                  }}
                  className={`rounded-lg border p-3.5 transition-all cursor-pointer ${
                    isSelected
                      ? 'border-[#0F2C33] ring-2 ring-[#E5A952]/50 bg-[#F7F6F2]'
                      : 'border-[#E2E8EA] hover:border-[#BFD2D7] bg-white'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <div className="flex items-center gap-2">
                      <StatusBadge status={item.status} approved={isApproved} />
                      <span className="text-[11px] font-medium uppercase tracking-wide text-[#4A5D62]">
                        {DIMENSION_LABELS[item.dimension] || item.dimension}
                      </span>
                      {item.negated && (
                        <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#E6EEF0] text-[#0F2C33]">
                          Excluded by client
                        </span>
                      )}
                    </div>

                    {item.status === 'unclear' && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleApproveItem(item);
                        }}
                        className={`text-xs px-2.5 py-1 rounded border font-medium transition-colors cursor-pointer ${
                          isApproved
                            ? 'bg-[#156F4B] text-white border-[#156F4B]'
                            : 'bg-white hover:bg-[#F7F6F2] text-[#0F2C33] border-[#BFD2D7]'
                        }`}
                      >
                        {isApproved ? 'Approved for Brief ✓' : 'Approve to Brief'}
                      </button>
                    )}
                  </div>

                  <h3 className="text-sm font-semibold text-[#0F2C33]">{item.title}</h3>
                  {item.detail && <p className="text-xs text-[#4A5D62] mt-0.5">{item.detail}</p>}

                  {item.quote && (
                    <div className="mt-2 text-xs text-[#19535F] bg-[#E6EEF0]/70 rounded px-2.5 py-1.5 border border-[#D4E2E6]">
                      <span className="font-semibold">Source quote:</span> “{item.quote}”
                    </div>
                  )}

                  {item.verificationNote && (
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#9E5B10]">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                      <span>{item.verificationNote}</span>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Tab 2: Editable Brief & Deliverables Checklist */}
      {activeTab === 'brief' && (
        <div className="p-5 flex flex-col gap-6">
          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#F7F6F2] border border-[#E2E8EA] rounded-lg px-3.5 py-2.5 text-xs">
            <span className="text-[#0F2C33]">
              Only confirmed details are populated. Unresolved fields stay{' '}
              <strong>“To be confirmed”</strong> until you or the client confirm them.
            </span>
            <span className="font-semibold text-[#9E5B10]">
              {unresolvedFieldCount} field(s) To be confirmed
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3.5">
            {BRIEF_FIELDS.map((field) => {
              const val = brief[field.key] ?? 'To be confirmed';
              const isUnresolved = val.trim().toLowerCase() === 'to be confirmed';

              return (
                <div key={field.key} className="flex flex-col gap-1">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor={`brief-${field.key}`}
                      className="text-xs font-bold uppercase tracking-wider text-[#19535F]"
                    >
                      {field.label}
                    </label>
                    {isUnresolved && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#FDF3DF] text-[#9E5B10]">
                        To be confirmed
                      </span>
                    )}
                  </div>
                  {field.rows > 1 ? (
                    <textarea
                      id={`brief-${field.key}`}
                      rows={field.rows}
                      value={val}
                      onChange={(e) => onChangeBriefField(field.key, e.target.value)}
                      className={`w-full rounded-lg border px-3 py-2 text-sm text-[#0F2C33] focus:outline-none focus:ring-2 focus:ring-[#0F2C33]/25 ${
                        isUnresolved
                          ? 'bg-[#FDF3DF]/35 border-[#E5C996]'
                          : 'bg-white border-[#CBDADF]'
                      }`}
                    />
                  ) : (
                    <input
                      id={`brief-${field.key}`}
                      type="text"
                      value={val}
                      onChange={(e) => onChangeBriefField(field.key, e.target.value)}
                      className={`w-full rounded-lg border px-3 py-2 text-sm text-[#0F2C33] focus:outline-none focus:ring-2 focus:ring-[#0F2C33]/25 ${
                        isUnresolved
                          ? 'bg-[#FDF3DF]/35 border-[#E5C996]'
                          : 'bg-white border-[#CBDADF]'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Deliverables Checklist */}
          <div className="border-t border-[#E2E8EA] pt-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#19535F]">
                Deliverables Checklist (Verified & Approved Only)
              </h3>
              <span className="text-xs text-[#4A5D62]">
                {checklist.filter((c) => c.checked).length} / {checklist.length} active
              </span>
            </div>

            {checklist.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#BFD2D7] p-4 text-xs text-[#4A5D62]">
                No verified deliverables yet. Confirm or approve requirements in the Requirement
                Audit tab, or add an explicit deliverable below.
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {checklist.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-2.5 rounded-lg border border-[#E2E8EA] bg-[#F7F6F2]/60 p-2.5"
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={() => onToggleChecklist(item.id)}
                      className="mt-1 h-4 w-4 accent-[#0F2C33] cursor-pointer"
                      aria-label={`Toggle deliverable ${item.text}`}
                    />
                    <div className="flex-1 flex flex-col gap-1">
                      <input
                        type="text"
                        value={item.text}
                        onChange={(e) => onUpdateChecklistText(item.id, e.target.value)}
                        className="w-full bg-transparent text-sm font-medium text-[#0F2C33] focus:outline-none focus:bg-white focus:px-1.5 rounded"
                      />
                      {item.sourceQuote && (
                        <span className="text-[11px] text-[#4A5D62]">
                          Source: “{item.sourceQuote}”
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => onRemoveChecklistItem(item.id)}
                      className="text-[#7D9196] hover:text-[#9E2A2B] p-1 cursor-pointer"
                      title="Remove deliverable"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handleAddDeliverable} className="flex gap-2 mt-1">
              <input
                type="text"
                value={newChecklistText}
                onChange={(e) => setNewChecklistText(e.target.value)}
                placeholder="Add a confirmed deliverable..."
                className="flex-1 rounded-lg border border-[#CBDADF] px-3 py-1.5 text-sm text-[#0F2C33] focus:outline-none focus:ring-2 focus:ring-[#0F2C33]/25"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#0F2C33] text-white text-xs font-semibold hover:bg-[#17414B] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Tab 3: Prioritized Client Questions & Export */}
      {activeTab === 'questions' && (
        <div className="p-5 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0F2C33]">
                Prioritized Questions for the Client
              </h3>
              <p className="text-xs text-[#4A5D62]">
                Blocker questions appear first so you settle scope and timeline before visual polish.
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                copyText('questions', formatQuestionsForClient(analysis.questions))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F2C33] hover:bg-[#17414B] text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {copiedState === 'questions' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#E5A952]" />
                  Copied Message
                </>
              ) : (
                <>
                  <ClipboardCopy className="w-3.5 h-3.5" />
                  Copy Questions for Client
                </>
              )}
            </button>
          </div>

          <ol className="flex flex-col gap-2.5">
            {analysis.questions.map((q, idx) => (
              <li
                key={q.id}
                className="rounded-lg border border-[#E2E8EA] bg-[#F7F6F2]/50 p-3.5 flex flex-col gap-1.5"
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-[#4A5D62]">#{idx + 1}</span>
                  <PriorityBadge priority={q.priority} />
                  <span className="text-[11px] font-medium uppercase tracking-wide text-[#4A5D62]">
                    {DIMENSION_LABELS[q.dimension] || q.dimension}
                  </span>
                </div>
                <p className="text-sm font-medium text-[#0F2C33]">{q.question}</p>
                {q.reason && (
                  <p className="text-xs text-[#4A5D62] flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 shrink-0 text-[#19535F]" />
                    {q.reason}
                  </p>
                )}
              </li>
            ))}
          </ol>

          {/* Human Review Gate before Export (Slide 5 & 10) */}
          <div className="border-t border-[#E2E8EA] pt-5 flex flex-col gap-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#19535F]">
              Review & Export Brief
            </h3>

            <label className="flex items-start gap-2.5 rounded-lg bg-[#E6EEF0]/70 border border-[#C9D9DD] p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={reviewApproved}
                onChange={(e) => onToggleReviewApproved(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#0F2C33] cursor-pointer"
              />
              <span className="text-xs text-[#0F2C33]">
                <strong>Human review confirmation:</strong> I have checked the confirmed
                requirements, “To be confirmed” fields, and deliverables checklist before exporting.
              </span>
            </label>

            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                disabled={!reviewApproved}
                onClick={() =>
                  copyText(
                    'markdown',
                    formatBriefAsMarkdown({
                      originalRequest: analysis.originalRequest,
                      brief,
                      checklist,
                      items: analysis.items,
                      questions: analysis.questions,
                    })
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F2C33] hover:bg-[#17414B] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {copiedState === 'markdown' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-[#E5A952]" />
                    Copied Markdown Brief
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="w-4 h-4" />
                    Copy Markdown Brief
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={!reviewApproved}
                onClick={handleDownloadMarkdown}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#F7F6F2] disabled:opacity-45 disabled:cursor-not-allowed text-[#0F2C33] border border-[#BFD2D7] text-xs font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                Download .md
              </button>

              <button
                type="button"
                disabled={!reviewApproved}
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-[#F7F6F2] disabled:opacity-45 disabled:cursor-not-allowed text-[#0F2C33] border border-[#BFD2D7] text-xs font-semibold transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

