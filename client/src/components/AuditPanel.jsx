import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  Copy,
  Download,
  FileCheck,
  GitBranch,
  HelpCircle,
  History,
  Link2,
  ListChecks,
  MessageSquareQuote,
  Plus,
  Printer,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { DIMENSION_LABELS } from '../data/samples.js';
import { formatBriefAsMarkdown, formatQuestionsForClient } from '../utils/markdown.js';
import {
  deriveSuggestedAcceptanceChecklist,
  recomputePendingQuestionsClient,
} from '../utils/syncAnalysis.js';
import ClarificationsPanel from './ClarificationsPanel.jsx';
import DocumentationPanel from './DocumentationPanel.jsx';

const BRIEF_FIELDS = [
  { key: 'projectSummary', label: 'Project Summary', rows: 2, wide: true },
  { key: 'confirmedScope', label: 'Scope & Pages', rows: 2, wide: true },
  { key: 'confirmedFeatures', label: 'Features & Exclusions', rows: 2, wide: true },
  { key: 'timeline', label: 'Timeline & Deadline', rows: 1, wide: false },
  { key: 'budget', label: 'Budget & Pricing', rows: 1, wide: false },
  { key: 'technology', label: 'Technology & Hosting', rows: 1, wide: false },
  { key: 'contentAndAssets', label: 'Content & Assets', rows: 1, wide: false },
  { key: 'definitionOfDone', label: 'Definition of Done', rows: 1, wide: true },
];

const CHANGE_BADGE_STYLES = {
  new: 'bg-[#EFF6FF] text-[#1D4ED8]',
  modified: 'bg-[#EEF2FF] text-[#4338CA]',
  contradictory: 'bg-[#FEF2F2] text-[#B91C1C]',
  deferred: 'bg-[#FFFBEB] text-[#B45309]',
  cancelled: 'bg-[#F1F5F9] text-[#475569]',
  superseded: 'bg-[#F1F5F9] text-[#475569]',
};

const TIMELINE_CATEGORY_STYLES = {
  initial: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  addition: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  modification: 'bg-[#EEF2FF] text-[#4338CA] border-[#C7D2FE]',
  deferral: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  cancellation: 'bg-[#F1F5F9] text-[#475569] border-[#CBD5E1]',
  contradiction: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
  clarification: 'bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]',
};

function StatusBadge({ status, approved }) {
  if (status === 'clarified') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide bg-[#DBEAFE] text-[#1E40AF]">
        Clarified
      </span>
    );
  }
  if (approved) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide bg-[#ECFDF5] text-[#047857]">
        Approved
      </span>
    );
  }
  if (status === 'confirmed') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide bg-[#ECFDF5] text-[#047857]">
        Confirmed
      </span>
    );
  }
  if (status === 'unclear') {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide bg-[#FFFBEB] text-[#B45309]">
        Unclear
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide bg-[#FEF2F2] text-[#B91C1C]">
      Missing
    </span>
  );
}

function PriorityBadge({ priority }) {
  if (priority === 'blocker') {
    return (
      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide bg-[#FEF2F2] text-[#B91C1C]">
        Blocker
      </span>
    );
  }
  if (priority === 'polish') {
    return (
      <span className="px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide bg-[#EFF6FF] text-[#1D4ED8]">
        Polish
      </span>
    );
  }
  return (
    <span className="px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide bg-[#FFFBEB] text-[#B45309]">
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
  onSelectEvidence,
  approvedIds,
  onToggleApproveItem,
  brief,
  onChangeBriefField,
  checklist,
  onToggleChecklist,
  onChangeChecklistStatus,
  onUpdateChecklistText,
  onAddChecklistItem,
  onRemoveChecklistItem,
  reviewApproved,
  onToggleReviewApproved,
  clarificationState,
  onGenerateDraftQuestions,
  onCreateClarificationSession,
  onRefreshClarificationDashboard,
  onReviewClarificationResponse,
  onRequestFollowUpClarification,
  onExpireClarificationSession,
  docState,
  onGenerateBrief,
  onExportPdf,
  onExportMarkdown,
  onViewVersion,
  onCompareVersions,
  onRestoreVersion,
  onUpdateDeliverable,
  onAddDeliverable,
  onUpdateAcceptance,
  onAddAcceptance,
}) {
  const [dimensionFilter, setDimensionFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [questionFormat, setQuestionFormat] = useState('email');
  const [newChecklistText, setNewChecklistText] = useState('');
  const [copiedState, setCopiedState] = useState('');

  if (!analysis) {
    return (
      <section className="bg-white border border-[#E2E8F0] rounded-2xl p-8 sm:p-10 flex flex-col items-center justify-center text-center min-h-[440px] shadow-sm animate-fade-up">
        <div className="w-14 h-14 rounded-2xl bg-[#EFF6FF] border border-[#BFDBFE] text-[#2563EB] flex items-center justify-center mb-5 shadow-xs">
          <ListChecks className="w-7 h-7" />
        </div>
        <h2 className="font-display text-2xl font-bold text-[#0F172A] mb-2">
          A brief should never invent a commitment.
        </h2>
        <p className="text-sm text-[#475569] max-w-md mb-7 leading-relaxed">
          Paste a single request or switch to <strong>Conversation Thread</strong> to analyze
          multiple chronological client messages with full requirement evolution and source evidence.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 text-left max-w-xl w-full">
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="text-xs font-bold text-[#2563EB] mb-1">01 Evidence</div>
            <div className="text-xs text-[#475569] leading-relaxed">
              Every confirmed or unclear item cites an exact quote and source message ID.
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="text-xs font-bold text-[#2563EB] mb-1">02 Evolution</div>
            <div className="text-xs text-[#475569] leading-relaxed">
              Tracks additions, modifications, contradictions, and postponed features.
            </div>
          </div>
          <div className="p-4 rounded-xl bg-[#F8FAFC] border border-[#E2E8F0]">
            <div className="text-xs font-bold text-[#2563EB] mb-1">03 Questions</div>
            <div className="text-xs text-[#475569] leading-relaxed">
              Blocker questions come before visual and polish details.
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

  const activeAcceptanceChecklist =
    docState?.workspace?.currentBrief?.acceptanceChecklist?.length > 0
      ? docState.workspace.currentBrief.acceptanceChecklist
      : deriveSuggestedAcceptanceChecklist(analysis?.items || [], approvedIds);

  const handleDownloadMarkdown = () => {
    const md = formatBriefAsMarkdown({
      originalRequest: analysis.originalRequest,
      isConversation: analysis.isConversation,
      messages: analysis.messages,
      brief,
      checklist,
      acceptanceChecklist: activeAcceptanceChecklist,
      docWorkspace: docState?.workspace,
      items: analysis.items,
      approvedIds,
      contradictions: analysis.contradictions,
      supersededRequirements: analysis.supersededRequirements,
      timeline: analysis.timeline,
      questions: liveQuestions,
    });
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'vision-project-brief.md';
    a.click();
    URL.revokeObjectURL(url);
  };

  const isSupersededLike = (item) =>
    item.changeType === 'superseded' ||
    item.changeType === 'deferred' ||
    item.changeType === 'cancelled';

  const statusOrder = { confirmed: 0, clarified: 1, unclear: 2, missing: 3 };
  const filteredItems = analysis.items
    .filter((item) => dimensionFilter === 'all' || item.dimension === dimensionFilter)
    .filter((item) => {
      if (statusFilter === 'all') return true;
      if (statusFilter === 'new') return item.changeType === 'new';
      if (statusFilter === 'modified') return item.changeType === 'modified';
      if (statusFilter === 'contradictory') return item.changeType === 'contradictory';
      if (statusFilter === 'superseded') return isSupersededLike(item);
      if (statusFilter === 'clarified') return item.status === 'clarified';
      const effectiveStatus = approvedIds.includes(item.id) ? 'confirmed' : item.status;
      return effectiveStatus === statusFilter;
    })
    .slice()
    .sort((a, b) => (statusOrder[a.status] ?? 2) - (statusOrder[b.status] ?? 2));

  const { questions: liveQuestions, counts: syncedCounts } = recomputePendingQuestionsClient({
    items: analysis.items || [],
    questions: analysis.questions || [],
    approvedIds,
    negations: analysis.negations || [],
  });

  const counts = {
    ...syncedCounts,
    newItems: analysis.items.filter((i) => i.changeType === 'new').length,
  };

  const awaitingApprovalCount = clarificationState?.dashboard?.stats?.awaitingApproval || 0;

  const unresolvedFieldCount = BRIEF_FIELDS.filter(
    (f) => (brief[f.key] || '').trim().toLowerCase() === 'to be confirmed'
  ).length;
  const resolvedFieldCount = BRIEF_FIELDS.length - unresolvedFieldCount;
  const readinessPct = Math.round((resolvedFieldCount / BRIEF_FIELDS.length) * 100);

  const toggleStatusFilter = (target) => {
    onTabChange('audit');
    setStatusFilter((prev) => (prev === target ? 'all' : target));
  };

  const tabs = [
    { id: 'audit', label: 'Requirement Audit', icon: ListChecks },
    ...(analysis.isConversation
      ? [{ id: 'timeline', label: 'Timeline & Evolution', icon: History }]
      : []),
    { id: 'brief', label: 'Brief & Checklist', icon: FileCheck },
    {
      id: 'clarifications',
      label:
        awaitingApprovalCount > 0
          ? `Client Clarifications (${awaitingApprovalCount})`
          : 'Client Clarifications',
      icon: Link2,
    },
    {
      id: 'documentation',
      label: docState?.workspace?.versions?.length
        ? `Project Documentation (v${docState.workspace.versions[0].versionNumber})`
        : 'Project Documentation',
      icon: BookOpen,
    },
    {
      id: 'questions',
      label: `Questions (${liveQuestions.length})`,
      icon: MessageSquareQuote,
    },
  ];

  return (
    <section className="bg-white border border-[#E2E8F0] rounded-2xl shadow-sm flex flex-col animate-fade-up no-print">
      {/* Tab Navigation & Interactive Status Summary Bar */}
      <div className="border-b border-[#E2E8F0] px-5 pt-4 pb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5 bg-[#F1F5F9] p-1 rounded-xl border border-[#E2E8F0]">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#DBEAFE]' : ''}`} />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => toggleStatusFilter('confirmed')}
            className={`px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${
              statusFilter === 'confirmed'
                ? 'bg-[#047857] text-white ring-2 ring-[#047857]/25'
                : 'bg-[#ECFDF5] text-[#047857] hover:bg-[#D1FAE5]'
            }`}
            title="Filter by Confirmed items"
          >
            {counts.confirmed} Confirmed
          </button>
          <button
            type="button"
            onClick={() => toggleStatusFilter('unclear')}
            className={`px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${
              statusFilter === 'unclear'
                ? 'bg-[#B45309] text-white ring-2 ring-[#B45309]/25'
                : 'bg-[#FFFBEB] text-[#B45309] hover:bg-[#FEF3C7]'
            }`}
            title="Filter by Unclear items"
          >
            {counts.unclear} Unclear
          </button>
          <button
            type="button"
            onClick={() => toggleStatusFilter('missing')}
            className={`px-2.5 py-1 rounded-full font-semibold transition-all cursor-pointer ${
              statusFilter === 'missing'
                ? 'bg-[#B91C1C] text-white ring-2 ring-[#B91C1C]/25'
                : 'bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]'
            }`}
            title="Filter by Missing items"
          >
            {counts.missing} Missing
          </button>
        </div>
      </div>

      {/* Tab 1: Requirement Audit */}
      {activeTab === 'audit' && (
        <div className="p-5 flex flex-col gap-4">
          {/* Consolidated Project Summary for Multi-Message Conversations */}
          {analysis.isConversation && (
            <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] p-4 flex flex-col gap-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#1E40AF]">
                  Consolidated Summary ({analysis.messages?.length || 1} messages)
                </span>
                <div className="flex flex-wrap gap-1.5 text-[11px]">
                  {counts.newItems > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleStatusFilter('new')}
                      className="px-2 py-0.5 rounded-md bg-white border border-[#BFDBFE] text-[#1D4ED8] font-semibold cursor-pointer"
                    >
                      {counts.newItems} New
                    </button>
                  )}
                  {counts.modified > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleStatusFilter('modified')}
                      className="px-2 py-0.5 rounded-md bg-white border border-[#C7D2FE] text-[#4338CA] font-semibold cursor-pointer"
                    >
                      {counts.modified} Modified
                    </button>
                  )}
                  {counts.contradictory > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleStatusFilter('contradictory')}
                      className="px-2 py-0.5 rounded-md bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] font-semibold cursor-pointer"
                    >
                      {counts.contradictory} Conflict
                    </button>
                  )}
                  {counts.superseded > 0 && (
                    <button
                      type="button"
                      onClick={() => toggleStatusFilter('superseded')}
                      className="px-2 py-0.5 rounded-md bg-white border border-[#CBD5E1] text-[#475569] font-semibold cursor-pointer"
                    >
                      {counts.superseded} Deferred / Cancelled
                    </button>
                  )}
                </div>
              </div>
              <p className="text-sm font-medium text-[#0F172A]">
                {analysis.projectSummary || brief.projectSummary}
              </p>
            </div>
          )}

          {analysis.metadata?.rejectedQuotesCount > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl bg-[#FFFBEB] border border-[#FDE68A] p-3.5 text-xs text-[#92400E]">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                <strong>Exact quote check:</strong> Rejected{' '}
                {analysis.metadata.rejectedQuotesCount} unverified quote(s) not found verbatim in
                the referenced client message and kept them out of confirmed requirements.
              </span>
            </div>
          )}

          {/* Dimension Filter */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setDimensionFilter('all')}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  dimensionFilter === 'all'
                    ? 'bg-[#0B1F3A] text-white'
                    : 'bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                All 6 Dimensions
              </button>
              {Object.entries(DIMENSION_LABELS).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setDimensionFilter(key)}
                  className={`px-3 py-1 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    dimensionFilter === key
                      ? 'bg-[#0B1F3A] text-white'
                      : 'bg-[#F1F5F9] text-[#475569] hover:text-[#0F172A]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {statusFilter !== 'all' && (
              <button
                type="button"
                onClick={() => setStatusFilter('all')}
                className="text-xs font-semibold text-[#2563EB] hover:underline cursor-pointer"
              >
                Clear status filter ({statusFilter})
              </button>
            )}
          </div>

          {/* Audit Cards */}
          {filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#CBD5E1] p-6 text-center text-xs text-[#64748B]">
              No items match the current dimension/status filter.
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {filteredItems.map((item) => {
                const isSelected = item.id === selectedItemId;
                const isApproved = approvedIds.includes(item.id);
                const showChangeBadge =
                  item.changeType &&
                  item.changeType !== item.status &&
                  item.changeType !== 'missing' &&
                  item.changeType !== 'unclear';

                const accentBorder =
                  item.status === 'clarified'
                    ? 'border-l-4 border-l-[#2563EB]'
                    : isApproved || item.status === 'confirmed'
                      ? 'border-l-4 border-l-[#059669]'
                      : item.changeType === 'contradictory' || item.status === 'missing'
                        ? 'border-l-4 border-l-[#DC2626]'
                        : 'border-l-4 border-l-[#D97706]';

                const evidenceList =
                  Array.isArray(item.evidence) && item.evidence.length > 0
                    ? item.evidence
                    : item.quote
                      ? [
                          {
                            messageId: item.sourceMessageId || 'MSG-001',
                            quote: item.quote,
                            quoteSpan: item.quoteSpan,
                          },
                        ]
                      : [];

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
                    className={`rounded-xl border p-4 transition-all cursor-pointer ${accentBorder} ${
                      isSelected
                        ? 'border-[#2563EB] ring-2 ring-[#2563EB]/20 bg-[#EFF6FF]/45'
                        : 'border-[#E2E8F0] hover:border-[#93C5FD] bg-white hover:shadow-xs'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-mono font-bold text-[#64748B]">
                          {item.id}
                        </span>
                        <StatusBadge status={item.status} approved={isApproved} />
                        {showChangeBadge && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wide ${
                              CHANGE_BADGE_STYLES[item.changeType] ||
                              'bg-[#EFF6FF] text-[#1D4ED8]'
                            }`}
                          >
                            {item.changeType}
                          </span>
                        )}
                        <span className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                          {DIMENSION_LABELS[item.dimension] || item.dimension}
                        </span>
                        {item.negated && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-[#F1F5F9] text-[#475569]">
                            Not in active scope
                          </span>
                        )}
                      </div>

                      {item.status === 'unclear' && !isSupersededLike(item) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleApproveItem(item);
                          }}
                          className={`text-xs px-3 py-1 rounded-lg border font-semibold transition-colors cursor-pointer ${
                            isApproved
                              ? 'bg-[#047857] text-white border-[#047857]'
                              : 'bg-white hover:bg-[#EFF6FF] text-[#1E40AF] border-[#BFDBFE]'
                          }`}
                        >
                          {isApproved ? 'Approved for Brief ✓' : 'Approve to Brief'}
                        </button>
                      )}
                    </div>

                    <h3 className="text-sm font-bold text-[#0F172A]">{item.title}</h3>
                    {item.detail && <p className="text-xs text-[#475569] mt-0.5">{item.detail}</p>}

                    {/* Change History / Previous Value */}
                    {(item.previousValue || item.changeExplanation) && (
                      <div className="mt-2 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2 text-xs text-[#334155] flex flex-col gap-0.5">
                        {item.previousValue && (
                          <div>
                            <span className="font-semibold text-[#0F172A]">Previous value:</span>{' '}
                            {item.previousValue}
                          </div>
                        )}
                        {item.changeExplanation && (
                          <div>
                            <span className="font-semibold text-[#0F172A]">Evolution:</span>{' '}
                            {item.changeExplanation}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Clickable Source Evidence */}
                    {evidenceList.length > 0 && (
                      <div className="mt-2.5 flex flex-col gap-1.5">
                        {evidenceList.map((ev, evIdx) => (
                          <button
                            key={`${item.id}-ev-${evIdx}`}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectItem(item);
                              onSelectEvidence(ev);
                            }}
                            className="text-left text-xs text-[#1E3A8A] bg-[#EFF6FF] hover:bg-[#DBEAFE]/70 rounded-lg px-3 py-1.5 border border-[#DBEAFE] transition-colors cursor-pointer flex items-start gap-2"
                            title={`Highlight quote in ${ev.messageId}`}
                          >
                            <span className="shrink-0 px-1.5 py-0.5 rounded bg-white border border-[#BFDBFE] text-[10px] font-bold text-[#1E40AF]">
                              {ev.messageId}
                            </span>
                            <span>“{ev.quote}”</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Owner-Approved Clarification Evidence (Requirement 7) */}
                    {item.clarification && (
                      <div className="mt-2.5 rounded-lg bg-[#ECFDF5] border border-[#A7F3D0] px-3 py-2 text-xs text-[#065F46] flex flex-col gap-1">
                        <div>
                          <span className="font-bold uppercase tracking-wide text-[10px]">
                            Client Clarification:
                          </span>{' '}
                          <span className="font-semibold text-[#0F172A]">
                            {item.clarification.answer}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#047857]">
                          <strong>Owner-approved</strong> by {item.clarification.approvedBy}
                          {item.clarification.approvedAt
                            ? ` on ${new Date(item.clarification.approvedAt).toLocaleString()}`
                            : ''}
                        </div>
                      </div>
                    )}

                    {item.verificationNote && (
                      <div className="mt-2 flex items-center gap-1.5 text-[11px] font-medium text-[#B45309]">
                        <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                        <span>{item.verificationNote}</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Conversation Timeline & Scope Evolution */}
      {activeTab === 'timeline' && analysis.isConversation && (
        <div className="p-5 flex flex-col gap-6">
          <div>
            <h3 className="text-base font-bold text-[#0F172A] flex items-center gap-2">
              <History className="w-4 h-4 text-[#2563EB]" />
              Conversation Timeline
            </h3>
            <p className="text-xs text-[#64748B] mt-0.5">
              Chronological scope evolution across messages. Click any step to view its source message.
            </p>
          </div>

          <ol className="relative border-l-2 border-[#BFDBFE] ml-3 space-y-4">
            {(analysis.timeline || []).map((ev) => {
              const badgeStyle =
                TIMELINE_CATEGORY_STYLES[ev.category] || TIMELINE_CATEGORY_STYLES.addition;
              return (
                <li key={`tl-${ev.step}`} className="ml-5">
                  <span className="absolute -left-[9px] mt-1.5 w-4 h-4 rounded-full bg-[#2563EB] border-2 border-white shadow-2xs" />
                  <button
                    type="button"
                    onClick={() =>
                      onSelectEvidence({ messageId: ev.messageId, quoteSpan: null })
                    }
                    className="w-full text-left rounded-xl border border-[#E2E8F0] hover:border-[#93C5FD] bg-[#F8FAFC] hover:bg-white p-3.5 transition-all cursor-pointer"
                  >
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-[11px] font-bold text-[#64748B]">
                        STEP {ev.step}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[10px] font-bold text-[#1E40AF]">
                        {ev.messageId}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${badgeStyle}`}
                      >
                        {ev.category}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-[#0F172A]">{ev.title}</div>
                    {ev.detail && <p className="text-xs text-[#475569] mt-0.5">{ev.detail}</p>}
                  </button>
                </li>
              );
            })}
          </ol>

          {/* Contradictions Section */}
          <div className="border-t border-[#E2E8F0] pt-4 flex flex-col gap-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#B91C1C] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" />
              Contradictions & Conflicts ({analysis.contradictions?.length || 0})
            </h4>
            {analysis.contradictions?.length > 0 ? (
              analysis.contradictions.map((c) => (
                <div
                  key={c.id}
                  className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] p-3 text-xs text-[#7F1D1D]"
                >
                  <div className="font-bold">
                    {c.id} · {c.title}
                  </div>
                  <div className="mt-0.5">{c.changeExplanation || c.detail}</div>
                </div>
              ))
            ) : (
              <p className="text-xs text-[#64748B]">No unresolved cross-message contradictions detected.</p>
            )}
          </div>

          {/* Superseded / Deferred Section */}
          <div className="border-t border-[#E2E8F0] pt-4 flex flex-col gap-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#475569] flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5 text-[#2563EB]" />
              Superseded, Cancelled & Postponed ({analysis.supersededRequirements?.length || 0})
            </h4>
            {analysis.supersededRequirements?.length > 0 ? (
              analysis.supersededRequirements.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-3 text-xs text-[#334155]"
                >
                  <div className="flex items-center gap-2 font-bold text-[#0F172A]">
                    <span>
                      {s.id} · {s.title}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-[#FFFBEB] text-[#B45309] text-[10px] uppercase">
                      {s.changeType}
                    </span>
                  </div>
                  {s.previousValue && (
                    <div className="mt-1">
                      <strong>Previous:</strong> {s.previousValue}
                    </div>
                  )}
                  <div className="mt-0.5">{s.changeExplanation || s.detail}</div>
                </div>
              ))
            ) : (
              <p className="text-xs text-[#64748B]">
                No requirements were cancelled or postponed across the thread.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Editable Brief & Deliverables Checklist */}
      {activeTab === 'brief' && (
        <div className="p-5 flex flex-col gap-6">
          <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] p-4 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#1E3A8A]">
                Brief Readiness: {resolvedFieldCount} of {BRIEF_FIELDS.length} fields confirmed (
                {readinessPct}%)
              </span>
              <span className="font-bold text-[#B45309] px-2.5 py-0.5 rounded-full bg-[#FFFBEB] border border-[#FDE68A]">
                {unresolvedFieldCount} To be confirmed
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-white border border-[#DBEAFE] overflow-hidden">
              <div
                className="h-full bg-[#2563EB] transition-all duration-300"
                style={{ width: `${readinessPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {BRIEF_FIELDS.map((field) => {
              const val = brief[field.key] ?? 'To be confirmed';
              const isUnresolved = val.trim().toLowerCase() === 'to be confirmed';

              return (
                <div
                  key={field.key}
                  className={`flex flex-col gap-1.5 ${field.wide ? 'sm:col-span-2' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`brief-${field.key}`}
                      className="text-xs font-bold uppercase tracking-wider text-[#1E40AF]"
                    >
                      {field.label}
                    </label>
                    {isUnresolved && (
                      <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded bg-[#FFFBEB] text-[#B45309]">
                        To be confirmed
                      </span>
                    )}
                  </div>
                  {field.rows > 1 ? (
                    <textarea
                      id={`brief-${field.key}`}
                      name={`brief-${field.key}`}
                      rows={field.rows}
                      value={val}
                      onChange={(e) => onChangeBriefField(field.key, e.target.value)}
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 ${
                        isUnresolved
                          ? 'bg-[#FFFBEB]/55 border-[#FDE68A]'
                          : 'bg-white border-[#CBD5E1]'
                      }`}
                    />
                  ) : (
                    <input
                      id={`brief-${field.key}`}
                      name={`brief-${field.key}`}
                      type="text"
                      value={val}
                      onChange={(e) => onChangeBriefField(field.key, e.target.value)}
                      className={`w-full rounded-xl border px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 ${
                        isUnresolved
                          ? 'bg-[#FFFBEB]/55 border-[#FDE68A]'
                          : 'bg-white border-[#CBD5E1]'
                      }`}
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* Deliverables Checklist */}
          <div className="border-t border-[#E2E8F0] pt-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E40AF]">
                Active Deliverables Checklist (Verified & Approved Only)
              </h3>
              <span className="text-xs font-medium text-[#64748B]">
                {checklist.filter((c) => c.status === 'Completed' || c.checked).length} /{' '}
                {checklist.length} completed
              </span>
            </div>

            {checklist.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#CBD5E1] p-4 text-xs text-[#64748B]">
                No verified deliverables yet. Confirm or approve requirements in the Requirement
                Audit tab, or add an explicit deliverable below.
              </div>
            ) : (
              <ul className="flex flex-col gap-2">
                {checklist.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-start gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3"
                  >
                    <input
                      id={`audit-deliv-check-${item.id}`}
                      name={`deliverableCheck-${item.id}`}
                      type="checkbox"
                      checked={item.checked}
                      onChange={() => onToggleChecklist(item.id)}
                      className="mt-1 h-4 w-4 accent-[#2563EB] cursor-pointer"
                      aria-label={`Toggle deliverable ${item.text}`}
                    />
                    <div className="flex-1 flex flex-col gap-1">
                      <input
                        id={`audit-deliv-text-${item.id}`}
                        name={`deliverableText-${item.id}`}
                        type="text"
                        value={item.text}
                        onChange={(e) => onUpdateChecklistText(item.id, e.target.value)}
                        aria-label={`Edit deliverable ${item.text}`}
                        className="w-full bg-transparent text-sm font-semibold text-[#0F172A] focus:outline-none focus:bg-white focus:px-2 py-0.5 rounded"
                      />
                      {item.sourceQuote && (
                        <span className="text-[11px] text-[#64748B]">
                          Source{item.sourceMessageId ? ` (${item.sourceMessageId})` : ''}: “
                          {item.sourceQuote}”
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      {onChangeChecklistStatus && (
                        <select
                          id={`audit-deliv-status-${item.id}`}
                          name={`deliverableStatus-${item.id}`}
                          value={item.status || (item.checked ? 'Completed' : 'Pending')}
                          onChange={(e) => onChangeChecklistStatus(item.id, e.target.value)}
                          aria-label={`Status for deliverable ${item.text}`}
                          className="rounded-lg bg-white border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold text-[#0F172A]"
                        >
                          <option value="Pending">Pending</option>
                          <option value="In Progress">In Progress</option>
                          <option value="Completed">Completed</option>
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() => onRemoveChecklistItem(item.id)}
                        className="text-[#94A3B8] hover:text-[#B91C1C] p-1 cursor-pointer"
                        title="Remove deliverable"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handleAddDeliverable} className="flex gap-2 mt-1">
              <input
                id="audit-new-deliverable"
                name="newDeliverable"
                type="text"
                value={newChecklistText}
                onChange={(e) => setNewChecklistText(e.target.value)}
                placeholder="Add a confirmed deliverable..."
                aria-label="Add a confirmed deliverable"
                className="flex-1 rounded-xl border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] text-white text-xs font-semibold hover:bg-[#1D4ED8] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Tab 4: Client Clarifications & Approval Dashboard */}
      {activeTab === 'clarifications' && (
        <ClarificationsPanel
          analysis={analysis}
          brief={brief}
          clarificationState={clarificationState}
          onGenerateDraftQuestions={onGenerateDraftQuestions}
          onCreateSession={onCreateClarificationSession}
          onRefreshDashboard={onRefreshClarificationDashboard}
          onReviewResponse={onReviewClarificationResponse}
          onRequestFollowUp={onRequestFollowUpClarification}
          onExpireSession={onExpireClarificationSession}
        />
      )}

      {/* Tab 5: Project Documentation, Export & Version History */}
      {activeTab === 'documentation' && (
        <DocumentationPanel
          analysis={analysis}
          brief={brief}
          docState={docState}
          onGenerateBrief={onGenerateBrief}
          onExportPdf={onExportPdf}
          onExportMarkdown={onExportMarkdown}
          onViewVersion={onViewVersion}
          onCompareVersions={onCompareVersions}
          onRestoreVersion={onRestoreVersion}
          onUpdateDeliverable={onUpdateDeliverable}
          onAddDeliverable={onAddDeliverable}
          onUpdateAcceptance={onUpdateAcceptance}
          onAddAcceptance={onAddAcceptance}
        />
      )}

      {/* Tab 6: Prioritized Client Questions & Export */}
      {activeTab === 'questions' && (
        <div className="p-5 flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[#0F172A]">
                Prioritized Questions for the Client
              </h3>
              <p className="text-xs text-[#64748B]">
                Blocker questions appear first so scope and timeline settle before visual polish.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-lg bg-[#F1F5F9] p-0.5 border border-[#E2E8F0] text-xs">
                {[
                  { id: 'email', label: 'Email' },
                  { id: 'chat', label: 'Short Chat' },
                ].map((fmt) => (
                  <button
                    key={fmt.id}
                    type="button"
                    onClick={() => setQuestionFormat(fmt.id)}
                    className={`px-2.5 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      questionFormat === fmt.id
                        ? 'bg-white text-[#0F172A] shadow-2xs'
                        : 'text-[#64748B] hover:text-[#0F172A]'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={liveQuestions.length === 0}
                onClick={() =>
                  copyText(
                    'questions',
                    formatQuestionsForClient(liveQuestions, questionFormat)
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
              >
                {copiedState === 'questions' ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    Copied ({questionFormat === 'email' ? 'Email' : 'Chat'})
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="w-3.5 h-3.5" />
                    Copy Questions
                  </>
                )}
              </button>
            </div>
          </div>

          {liveQuestions.length === 0 ? (
            <div className="rounded-xl border border-[#A7F3D0] bg-[#ECFDF5] p-5 text-sm text-[#047857] flex items-center gap-2.5">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <span>
                No pending clarification questions — all project requirements are confirmed or clarified.
              </span>
            </div>
          ) : (
          <ol className="flex flex-col gap-3">
            {liveQuestions.map((q, idx) => (
              <li
                key={q.id}
                className="group rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] hover:bg-white hover:border-[#BFDBFE] p-4 flex flex-col gap-1.5 transition-colors"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-[#64748B]">#{idx + 1}</span>
                    <PriorityBadge priority={q.priority} />
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-[#64748B]">
                      {DIMENSION_LABELS[q.dimension] || q.dimension}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => copyText(q.id, q.question)}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] hover:text-[#2563EB] opacity-80 group-hover:opacity-100 cursor-pointer"
                    title="Copy this question"
                  >
                    {copiedState === q.id ? (
                      <>
                        <Check className="w-3 h-3 text-[#047857]" />
                        <span className="text-[#047857]">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                </div>
                <p className="text-sm font-semibold text-[#0F172A]">{q.question}</p>
                {q.reason && (
                  <p className="text-xs text-[#475569] flex items-center gap-1.5">
                    <HelpCircle className="w-3.5 h-3.5 shrink-0 text-[#2563EB]" />
                    {q.reason}
                  </p>
                )}
                </li>
              ))}
            </ol>
          )}

          {/* Human Review Gate before Export */}
          <div className="border-t border-[#E2E8F0] pt-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#1E40AF]">
                Review & Export Brief
              </h3>
              {!reviewApproved && (
                <span className="text-[11px] text-[#64748B]">
                  Confirm review below to unlock exports
                </span>
              )}
            </div>

            <label className="flex items-start gap-2.5 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] p-3.5 cursor-pointer">
              <input
                id="audit-review-approved"
                name="reviewApproved"
                type="checkbox"
                checked={reviewApproved}
                onChange={(e) => onToggleReviewApproved(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#2563EB] cursor-pointer"
              />
              <span className="text-xs text-[#0F172A] leading-relaxed">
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
                      isConversation: analysis.isConversation,
                      messages: analysis.messages,
                      brief,
                      checklist,
                      acceptanceChecklist: activeAcceptanceChecklist,
                      docWorkspace: docState?.workspace,
                      items: analysis.items,
                      approvedIds,
                      contradictions: analysis.contradictions,
                      supersededRequirements: analysis.supersededRequirements,
                      timeline: analysis.timeline,
                      questions: liveQuestions,
                    })
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {copiedState === 'markdown' ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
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
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-[#EFF6FF] disabled:opacity-45 disabled:cursor-not-allowed text-[#0F172A] border border-[#CBD5E1] text-xs font-semibold transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#2563EB]" />
                Download .md
              </button>

              <button
                type="button"
                disabled={!reviewApproved}
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-[#EFF6FF] disabled:opacity-45 disabled:cursor-not-allowed text-[#0F172A] border border-[#CBD5E1] text-xs font-semibold transition-colors cursor-pointer"
              >
                <Printer className="w-4 h-4 text-[#2563EB]" />
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
