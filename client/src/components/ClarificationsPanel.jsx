import React, { useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  ClipboardCopy,
  ExternalLink,
  History,
  Link2,
  MessageSquarePlus,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
  XCircle,
} from 'lucide-react';
import { DIMENSION_LABELS } from '../data/samples.js';

const ANSWER_TYPE_LABELS = {
  short_text: 'Short text',
  long_text: 'Long text',
  single_choice: 'Single choice',
  multiple_choice: 'Multiple choice',
  yes_no: 'Yes / No',
  number: 'Number',
  date: 'Date',
};

const SESSION_BADGE_STYLES = {
  active: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  submitted: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
  completed: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
  expired: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
};

const RESPONSE_BADGE_STYLES = {
  pending_review: 'bg-[#FFFBEB] text-[#B45309]',
  approved: 'bg-[#ECFDF5] text-[#047857]',
  rejected: 'bg-[#FEF2F2] text-[#B91C1C]',
};

export default function ClarificationsPanel({
  analysis,
  brief,
  clarificationState,
  onGenerateDraftQuestions,
  onCreateSession,
  onRefreshDashboard,
  onReviewResponse,
  onRequestFollowUp,
  onExpireSession,
}) {
  const {
    projectId,
    dashboard,
    publicUrls = {},
    isLoading,
    error,
    notice,
  } = clarificationState;

  const [isBuilderOpen, setIsBuilderOpen] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [projectDescription, setProjectDescription] = useState('');
  const [welcomeMessage, setWelcomeMessage] = useState(
    'Hi! Please confirm the details below so we can finalize your project scope and timeline.'
  );
  const [expiresInDays, setExpiresInDays] = useState(7);
  const [draftQuestions, setDraftQuestions] = useState([]);
  const [builderError, setBuilderError] = useState('');
  const [copiedUrl, setCopiedUrl] = useState('');

  // Review action UI state
  const [confirmApproveTarget, setConfirmApproveTarget] = useState(null);
  const [approverName, setApproverName] = useState('Project Owner');
  const [rejectTargetId, setRejectTargetId] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [followUpTarget, setFollowUpTarget] = useState(null);
  const [followUpText, setFollowUpText] = useState('');
  const [followUpType, setFollowUpType] = useState('short_text');
  const [followUpPriority, setFollowUpPriority] = useState('High');

  const localUnresolvedCount = (analysis?.items || []).filter(
    (it) =>
      (it.status === 'unclear' || it.status === 'missing') &&
      it.changeType !== 'deferred' &&
      it.changeType !== 'cancelled' &&
      it.changeType !== 'superseded'
  ).length;

  const stats = dashboard?.stats || {
    unresolvedRequirements: localUnresolvedCount,
    clarifiedRequirements: 0,
    questionsShared: 0,
    questionsAnswered: 0,
    awaitingApproval: 0,
    approvedCount: 0,
    rejectedCount: 0,
  };

  const handleOpenBuilder = async () => {
    setBuilderError('');
    const defaultName =
      dashboard?.project?.name ||
      (brief?.projectSummary && brief.projectSummary !== 'To be confirmed'
        ? brief.projectSummary.slice(0, 70)
        : 'Client Project Scope');
    setProjectName(defaultName);
    setProjectDescription(
      dashboard?.project?.description ||
        analysis?.projectSummary ||
        'Clarifying open requirements before development begins.'
    );

    try {
      const generated = await onGenerateDraftQuestions();
      setDraftQuestions(
        (generated || []).map((q, idx) => ({
          ...q,
          localId: `draft-${Date.now()}-${idx}`,
          optionsText: (q.options || []).join(' | '),
        }))
      );
      setIsBuilderOpen(true);
    } catch (err) {
      setBuilderError(err.message || 'Could not generate clarification questions.');
    }
  };

  const handleUpdateDraftQuestion = (localId, patch) => {
    setDraftQuestions((prev) =>
      prev.map((q) => (q.localId === localId ? { ...q, ...patch } : q))
    );
  };

  const handleRemoveDraftQuestion = (localId) => {
    setDraftQuestions((prev) => prev.filter((q) => q.localId !== localId));
  };

  const availableRequirements = React.useMemo(() => {
    if (Array.isArray(analysis?.items) && analysis.items.length > 0) {
      return analysis.items.map((it) => ({
        code: it.id,
        title: it.title,
        status: it.status,
        dimension: it.dimension,
        quote: it.quote || '',
      }));
    }
    if (Array.isArray(dashboard?.requirements) && dashboard.requirements.length > 0) {
      return dashboard.requirements.map((r) => ({
        code: r.requirementCode,
        title: r.title,
        status: r.currentStatus,
        dimension: r.dimension,
        quote: r.originalSourceText || '',
      }));
    }
    return [];
  }, [analysis?.items, dashboard?.requirements]);

  const handleAddCustomQuestion = () => {
    setDraftQuestions((prev) => [
      ...prev,
      {
        localId: `custom-${Date.now()}-${prev.length + 1}`,
        requirementCode: 'GENERAL',
        dimension: 'scope',
        originalSourceText: 'Added directly by project owner',
        question: '',
        reason: 'Clarifies an open project decision.',
        priority: 'Medium',
        answerType: 'short_text',
        optionsText: '',
      },
    ]);
  };

  const handleChangeDraftRequirement = (localId, nextCode) => {
    const req = availableRequirements.find((r) => r.code === nextCode);
    if (!req) {
      handleUpdateDraftQuestion(localId, {
        requirementCode: 'GENERAL',
        originalSourceText: 'Added directly by project owner',
      });
      return;
    }
    handleUpdateDraftQuestion(localId, {
      requirementCode: req.code,
      dimension: req.dimension || 'scope',
      originalSourceText: req.quote || req.title || 'Not specified in original request',
    });
  };

  const handleSubmitSession = async (e) => {
    e.preventDefault();
    setBuilderError('');

    if (draftQuestions.length === 0) {
      setBuilderError('Please include at least one clarification question.');
      return;
    }

    const prepared = draftQuestions.map((q) => ({
      requirementCode: q.requirementCode,
      dimension: q.dimension,
      originalSourceText: q.originalSourceText,
      question: q.question,
      reason: q.reason,
      priority: q.priority,
      answerType: q.answerType,
      options:
        q.answerType === 'single_choice' || q.answerType === 'multiple_choice'
          ? (q.optionsText.includes('|') ? q.optionsText.split('|') : q.optionsText.split(','))
              .map((s) => s.trim())
              .filter(Boolean)
          : [],
    }));

    try {
      await onCreateSession({
        projectName,
        projectDescription,
        welcomeMessage,
        expiresInDays,
        questions: prepared,
      });
      setIsBuilderOpen(false);
    } catch (err) {
      setBuilderError(err.message || 'Failed to create clarification link.');
    }
  };

  const copyLink = async (sessionId, url) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(sessionId);
      setTimeout(() => setCopiedUrl(''), 2000);
    } catch {
      setCopiedUrl('');
    }
  };

  const handleConfirmApprove = async () => {
    if (!confirmApproveTarget) return;
    await onReviewResponse({
      sessionId: confirmApproveTarget.sessionId,
      responseId: confirmApproveTarget.id,
      decision: 'approve',
      approverName,
    });
    setConfirmApproveTarget(null);
  };

  const handleSubmitReject = async (resp) => {
    await onReviewResponse({
      sessionId: resp.sessionId,
      responseId: resp.id,
      decision: 'reject',
      reason: rejectReason,
    });
    setRejectTargetId(null);
    setRejectReason('');
  };

  const handleSubmitFollowUp = async (e) => {
    e.preventDefault();
    if (!followUpTarget || !followUpText.trim()) return;
    await onRequestFollowUp({
      sessionId: followUpTarget.sessionId,
      requirementId: followUpTarget.requirementId,
      question: followUpText.trim(),
      priority: followUpPriority,
      answerType: followUpType,
      reason: `Follow-up regarding ${followUpTarget.requirementCode}: ${followUpTarget.requirementTitle}`,
    });
    setFollowUpTarget(null);
    setFollowUpText('');
  };

  const activeSession = dashboard?.sessions?.[0] || null;
  const activePublicUrl = activeSession ? publicUrls[activeSession.id] : '';

  return (
    <div className="p-5 flex flex-col gap-5">
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-[#0F172A]">Client Clarifications</h3>
          <p className="text-xs text-[#64748B]">
            Share unresolved questions via a private client link and approve answers before updating
            your brief.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {projectId && (
            <button
              type="button"
              disabled={isLoading}
              onClick={onRefreshDashboard}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-[#F8FAFC] text-[#0F172A] border border-[#CBD5E1] text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-[#2563EB] ${isLoading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          )}
          <button
            type="button"
            disabled={isLoading || localUnresolvedCount === 0}
            onClick={handleOpenBuilder}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            Generate Client Clarification Link
          </button>
        </div>
      </div>

      {/* Metrics Strip (Requirement 2) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
        {[
          { label: 'Unresolved', value: stats.unresolvedRequirements, tone: 'text-[#B45309]' },
          { label: 'Shared', value: stats.questionsShared, tone: 'text-[#1D4ED8]' },
          { label: 'Answered', value: stats.questionsAnswered, tone: 'text-[#0F172A]' },
          { label: 'Awaiting Review', value: stats.awaitingApproval, tone: 'text-[#B45309]' },
          {
            label: 'Approved / Rejected',
            value: `${stats.approvedCount} / ${stats.rejectedCount}`,
            tone: 'text-[#047857]',
          },
        ].map((metric) => (
          <div
            key={metric.label}
            className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3 py-2.5"
          >
            <div className="text-[11px] font-medium text-[#64748B]">{metric.label}</div>
            <div className={`text-lg font-bold mt-0.5 ${metric.tone}`}>{metric.value}</div>
          </div>
        ))}
      </div>

      {/* Owner Notification Banner */}
      {stats.awaitingApproval > 0 && (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] px-4 py-3 text-xs text-[#1E3A8A]">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-[#2563EB] shrink-0" />
            <span>
              <strong>{stats.awaitingApproval} client response(s)</strong> submitted and awaiting
              your review before updating the brief.
            </span>
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] px-3.5 py-2.5 text-xs font-medium text-[#047857]">
          {notice}
        </div>
      )}

      {(error || builderError) && (
        <div
          role="alert"
          className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C] flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{builderError || error}</span>
        </div>
      )}

      {/* Question Review & Link Builder */}
      {isBuilderOpen && (
        <form
          onSubmit={handleSubmitSession}
          className="rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-4 sm:p-5 flex flex-col gap-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-bold text-[#0B1F3A]">
              Review & Edit Questions Before Sharing
            </h4>
            <button
              type="button"
              onClick={() => setIsBuilderOpen(false)}
              className="text-xs font-semibold text-[#64748B] hover:text-[#0F172A] cursor-pointer"
            >
              Cancel
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2 flex flex-col gap-1">
              <label
                htmlFor="clarify-project-name"
                className="text-[11px] font-bold uppercase text-[#1E40AF]"
              >
                Project Name (Shown to Client)
              </label>
              <input
                id="clarify-project-name"
                name="projectName"
                type="text"
                required
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="rounded-xl bg-white border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A]"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label
                htmlFor="clarify-link-expiry"
                className="text-[11px] font-bold uppercase text-[#1E40AF]"
              >
                Link Expiry
              </label>
              <select
                id="clarify-link-expiry"
                name="expiresInDays"
                value={expiresInDays}
                onChange={(e) => setExpiresInDays(Number(e.target.value))}
                className="rounded-xl bg-white border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A]"
              >
                <option value={3}>3 days</option>
                <option value={7}>7 days</option>
                <option value={14}>14 days</option>
              </select>
            </div>

            <div className="sm:col-span-3 flex flex-col gap-1">
              <label
                htmlFor="clarify-welcome-msg"
                className="text-[11px] font-bold uppercase text-[#1E40AF]"
              >
                Welcome Message for Client
              </label>
              <input
                id="clarify-welcome-msg"
                name="welcomeMessage"
                type="text"
                value={welcomeMessage}
                onChange={(e) => setWelcomeMessage(e.target.value)}
                className="rounded-xl bg-white border border-[#CBD5E1] px-3 py-2 text-sm text-[#0F172A]"
              />
            </div>
          </div>

          <div className="flex flex-col gap-3">
            {draftQuestions.map((q, idx) => (
              <div
                key={q.localId}
                className="rounded-xl bg-white border border-[#DBEAFE] p-3.5 flex flex-col gap-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-bold text-[#1E40AF]">Q-{idx + 1}</span>
                    <select
                      id={`draft-req-${q.localId}`}
                      name={`draft-req-${idx}`}
                      value={q.requirementCode || 'GENERAL'}
                      onChange={(e) => handleChangeDraftRequirement(q.localId, e.target.value)}
                      aria-label={`Target requirement for question ${idx + 1}`}
                      className="rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] px-2 py-1 text-[11px] font-semibold text-[#0F172A] max-w-[260px]"
                    >
                      <option value="GENERAL">New / General Clarification</option>
                      {availableRequirements.map((req) => (
                        <option key={req.code} value={req.code}>
                          {req.code} — {req.title.slice(0, 40)} ({req.status})
                        </option>
                      ))}
                    </select>
                    <span className="text-[#64748B]">
                      {DIMENSION_LABELS[q.dimension] || q.dimension}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveDraftQuestion(q.localId)}
                    className="text-[#94A3B8] hover:text-[#B91C1C] p-1 cursor-pointer"
                    title="Remove question"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <input
                  id={`draft-q-text-${q.localId}`}
                  name={`draft-q-text-${idx}`}
                  type="text"
                  required
                  value={q.question}
                  onChange={(e) =>
                    handleUpdateDraftQuestion(q.localId, { question: e.target.value })
                  }
                  placeholder="Clarification question for client..."
                  aria-label={`Question ${idx + 1} text`}
                  className="rounded-lg border border-[#CBD5E1] px-3 py-2 text-sm font-medium text-[#0F172A]"
                />

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <select
                    id={`draft-q-priority-${q.localId}`}
                    name={`draft-q-priority-${idx}`}
                    value={q.priority}
                    onChange={(e) =>
                      handleUpdateDraftQuestion(q.localId, { priority: e.target.value })
                    }
                    className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0F172A]"
                    aria-label="Priority"
                  >
                    <option value="High">High Priority</option>
                    <option value="Medium">Medium Priority</option>
                    <option value="Low">Low Priority</option>
                  </select>

                  <select
                    id={`draft-q-type-${q.localId}`}
                    name={`draft-q-type-${idx}`}
                    value={q.answerType}
                    onChange={(e) =>
                      handleUpdateDraftQuestion(q.localId, { answerType: e.target.value })
                    }
                    className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#0F172A]"
                    aria-label="Answer type"
                  >
                    {Object.entries(ANSWER_TYPE_LABELS).map(([val, label]) => (
                      <option key={val} value={val}>
                        {label}
                      </option>
                    ))}
                  </select>

                  <input
                    id={`draft-q-reason-${q.localId}`}
                    name={`draft-q-reason-${idx}`}
                    type="text"
                    value={q.reason}
                    onChange={(e) =>
                      handleUpdateDraftQuestion(q.localId, { reason: e.target.value })
                    }
                    placeholder="Why needed (shown to client)"
                    aria-label={`Reason for question ${idx + 1}`}
                    className="rounded-lg border border-[#CBD5E1] px-2.5 py-1.5 text-xs text-[#475569]"
                  />
                </div>

                {(q.answerType === 'single_choice' || q.answerType === 'multiple_choice') && (
                  <input
                    id={`draft-q-opts-${q.localId}`}
                    name={`draft-q-opts-${idx}`}
                    type="text"
                    value={q.optionsText}
                    onChange={(e) =>
                      handleUpdateDraftQuestion(q.localId, { optionsText: e.target.value })
                    }
                    placeholder="Options separated by | (e.g. Option A | Option B | Option C)"
                    aria-label={`Options for question ${idx + 1}`}
                    className="rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] px-3 py-1.5 text-xs text-[#0F172A]"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={handleAddCustomQuestion}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-[#BFDBFE] text-xs font-semibold text-[#1E40AF] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Custom Question
            </button>

            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-sm cursor-pointer disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              Create Secure Public Link
            </button>
          </div>
        </form>
      )}

      {/* Active / Existing Clarification Sessions */}
      {dashboard?.sessions?.length > 0 ? (
        <div className="flex flex-col gap-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#1E40AF]">
            Shared Clarification Links
          </h4>
          {dashboard.sessions.map((sess) => {
            const url = publicUrls[sess.id] || '';
            const badgeStyle = SESSION_BADGE_STYLES[sess.status] || SESSION_BADGE_STYLES.active;
            return (
              <div
                key={sess.id}
                className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 flex flex-col gap-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md border text-[11px] font-bold uppercase ${badgeStyle}`}
                    >
                      {sess.status}
                    </span>
                    <span className="text-xs font-semibold text-[#0F172A]">
                      {sess.projectName}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#64748B] flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Expires {new Date(sess.expiresAt).toLocaleDateString()}
                  </span>
                </div>

                {url && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      id={`clarify-share-url-${sess.id}`}
                      name={`shareUrl-${sess.id}`}
                      type="text"
                      readOnly
                      value={url}
                      aria-label="Shareable client clarification URL"
                      className="flex-1 min-w-[200px] rounded-lg bg-white border border-[#CBD5E1] px-2.5 py-1.5 text-xs font-mono text-[#0F172A]"
                    />
                    <button
                      type="button"
                      onClick={() => copyLink(sess.id, url)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
                    >
                      {copiedUrl === sess.id ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          Copied
                        </>
                      ) : (
                        <>
                          <ClipboardCopy className="w-3.5 h-3.5" />
                          Copy Link
                        </>
                      )}
                    </button>
                    <a
                      href={url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-[#CBD5E1] text-xs font-semibold text-[#0F172A] hover:bg-[#EFF6FF]"
                    >
                      <ExternalLink className="w-3.5 h-3.5 text-[#2563EB]" />
                      Open
                    </a>
                    {sess.status !== 'expired' && (
                      <button
                        type="button"
                        onClick={() => onExpireSession(sess.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#FECACA] text-xs font-semibold text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                      >
                        Expire
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        !isBuilderOpen && (
          <div className="rounded-xl border border-dashed border-[#CBD5E1] p-6 text-center text-xs text-[#64748B]">
            No clarification links shared yet. Click{' '}
            <strong>Generate Client Clarification Link</strong> above to review questions and share
            a private link with your client.
          </div>
        )
      )}

      {/* Owner Review & Approval Queue */}
      {dashboard?.responses?.length > 0 && (
        <div className="border-t border-[#E2E8F0] pt-5 flex flex-col gap-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#1E40AF]">
            Client Responses & Owner Approval ({dashboard.responses.length})
          </h4>

          {dashboard.responses.map((resp) => {
            const respBadge =
              RESPONSE_BADGE_STYLES[resp.status] || RESPONSE_BADGE_STYLES.pending_review;
            return (
              <div
                key={resp.id}
                className="rounded-xl border border-[#E2E8F0] bg-white p-4 flex flex-col gap-2.5 shadow-2xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase ${respBadge}`}
                    >
                      {resp.status.replace('_', ' ')}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#F1F5F9] font-mono text-[11px] font-bold text-[#475569]">
                      {resp.requirementCode}
                    </span>
                    <span className="text-[11px] font-semibold text-[#64748B]">
                      Priority: {resp.priority}
                    </span>
                  </div>
                  <span className="text-[11px] text-[#64748B]">
                    {resp.clientName ? `${resp.clientName} · ` : ''}
                    {new Date(resp.submittedAt).toLocaleString()}
                  </span>
                </div>

                <div className="text-xs text-[#475569]">
                  <strong>Original Unresolved Requirement:</strong> {resp.requirementTitle}
                </div>
                {resp.originalSourceText && (
                  <div className="text-xs text-[#1E3A8A] bg-[#EFF6FF] rounded-lg px-3 py-1.5 border border-[#DBEAFE]">
                    <strong>Original Source Text:</strong> “{resp.originalSourceText}”
                  </div>
                )}

                <div className="text-xs text-[#0F172A]">
                  <strong>Question Asked ({resp.questionCode}):</strong> {resp.question}
                </div>

                <div className="rounded-lg bg-[#F8FAFC] border border-[#CBD5E1] px-3 py-2.5 text-sm font-semibold text-[#0F172A]">
                  <span className="text-[11px] font-bold uppercase text-[#2563EB] block mb-0.5">
                    Client Clarification Response
                  </span>
                  {resp.answerValue}
                </div>

                {resp.status === 'rejected' && resp.rejectionReason && (
                  <div className="text-xs text-[#B91C1C]">
                    <strong>Rejection reason:</strong> {resp.rejectionReason}
                  </div>
                )}

                {/* Actions */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {resp.status !== 'approved' && (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => setConfirmApproveTarget(resp)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Approve & Update Brief
                    </button>
                  )}

                  {resp.status === 'pending_review' && (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => {
                        setRejectTargetId(resp.id);
                        setRejectReason('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#FEF2F2] text-[#B91C1C] border border-[#FECACA] text-xs font-semibold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      Reject
                    </button>
                  )}

                  {activePublicUrl && (
                    <button
                      type="button"
                      disabled={isLoading}
                      onClick={() => {
                        setFollowUpTarget(resp);
                        setFollowUpText('');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#EFF6FF] text-[#1E40AF] border border-[#BFDBFE] text-xs font-semibold cursor-pointer"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      Request Further Clarification
                    </button>
                  )}
                </div>

                {/* Inline Rejection Reason Box */}
                {rejectTargetId === resp.id && (
                  <div className="mt-2 rounded-xl bg-[#FEF2F2]/60 border border-[#FECACA] p-3 flex flex-col gap-2">
                    <input
                      id={`clarify-reject-reason-${resp.id}`}
                      name="rejectReason"
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="Optional rejection reason (original requirement stays unchanged)..."
                      aria-label="Optional rejection reason"
                      className="rounded-lg bg-white border border-[#FECACA] px-3 py-1.5 text-xs text-[#0F172A]"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleSubmitReject(resp)}
                        className="px-3 py-1.5 rounded-lg bg-[#B91C1C] text-white text-xs font-semibold cursor-pointer"
                      >
                        Confirm Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => setRejectTargetId(null)}
                        className="px-3 py-1.5 rounded-lg bg-white border border-[#CBD5E1] text-xs font-semibold text-[#475569] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Follow-Up Form */}
                {followUpTarget?.id === resp.id && (
                  <form
                    onSubmit={handleSubmitFollowUp}
                    className="mt-2 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] p-3 flex flex-col gap-2"
                  >
                    <div className="text-xs font-bold text-[#1E40AF]">
                      Send Follow-Up Question via Same Clarification Link
                    </div>
                    <input
                      id={`clarify-followup-text-${resp.id}`}
                      name="followUpText"
                      type="text"
                      required
                      value={followUpText}
                      onChange={(e) => setFollowUpText(e.target.value)}
                      placeholder="Ask a follow-up question for the client..."
                      aria-label="Follow-up question text"
                      className="rounded-lg bg-white border border-[#CBD5E1] px-3 py-1.5 text-xs text-[#0F172A]"
                    />
                    <div className="flex flex-wrap gap-2">
                      <select
                        id={`clarify-followup-priority-${resp.id}`}
                        name="followUpPriority"
                        value={followUpPriority}
                        onChange={(e) => setFollowUpPriority(e.target.value)}
                        aria-label="Follow-up question priority"
                        className="rounded-lg bg-white border border-[#CBD5E1] px-2.5 py-1 text-xs"
                      >
                        <option value="High">High</option>
                        <option value="Medium">Medium</option>
                        <option value="Low">Low</option>
                      </select>
                      <select
                        id={`clarify-followup-type-${resp.id}`}
                        name="followUpType"
                        value={followUpType}
                        onChange={(e) => setFollowUpType(e.target.value)}
                        aria-label="Follow-up answer type"
                        className="rounded-lg bg-white border border-[#CBD5E1] px-2.5 py-1 text-xs"
                      >
                        {Object.entries(ANSWER_TYPE_LABELS).map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="submit"
                        className="px-3 py-1 rounded-lg bg-[#2563EB] text-white text-xs font-semibold cursor-pointer"
                      >
                        Send Follow-Up
                      </button>
                      <button
                        type="button"
                        onClick={() => setFollowUpTarget(null)}
                        className="px-3 py-1 rounded-lg bg-white border border-[#CBD5E1] text-xs font-semibold text-[#475569] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Confirmation Dialog before Approving Response */}
      {confirmApproveTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#0B1F3A]/45 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <div className="max-w-md w-full rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-xl flex flex-col gap-3">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
              <ShieldAlert className="w-5 h-5 text-[#2563EB]" />
              Approve Client Clarification?
            </div>
            <p className="text-xs text-[#475569] leading-relaxed">
              This will mark <strong>{confirmApproveTarget.requirementCode}</strong> as{' '}
              <strong>Clarified</strong> and update the draft brief while preserving the original
              source text.
            </p>
            <div className="rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 text-xs text-[#0F172A]">
              <strong>Approved answer:</strong> {confirmApproveTarget.answerValue}
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="clarify-approver-name" className="text-[11px] font-bold uppercase text-[#64748B]">
                Approved By
              </label>
              <input
                id="clarify-approver-name"
                name="approverName"
                type="text"
                value={approverName}
                onChange={(e) => setApproverName(e.target.value)}
                className="rounded-lg border border-[#CBD5E1] px-3 py-1.5 text-xs text-[#0F172A]"
              />
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setConfirmApproveTarget(null)}
                className="px-3.5 py-2 rounded-xl bg-white border border-[#CBD5E1] text-xs font-semibold text-[#475569] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmApprove}
                className="px-4 py-2 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Approval
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Approval History */}
      {dashboard?.history?.length > 0 && (
        <div className="border-t border-[#E2E8F0] pt-4 flex flex-col gap-2">
          <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B] flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[#2563EB]" />
            Approval & Clarification History
          </h4>
          <ul className="space-y-1.5">
            {dashboard.history.map((h) => (
              <li
                key={h.id}
                className="text-xs text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-lg px-3 py-2 flex flex-wrap items-center justify-between gap-2"
              >
                <span>
                  <strong className="uppercase text-[#0F172A]">{h.action.replace(/_/g, ' ')}</strong>{' '}
                  · {h.requirementCode} — {h.note}
                </span>
                <span className="text-[11px] text-[#64748B]">
                  {h.actor} · {new Date(h.createdAt).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
