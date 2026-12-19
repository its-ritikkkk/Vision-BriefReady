import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  HelpCircle,
  Send,
  ShieldCheck,
} from 'lucide-react';
import VisionEyeMark from './VisionEyeMark.jsx';
import {
  fetchPublicClarificationSession,
  submitPublicClarificationResponses,
} from '../utils/api.js';

function PriorityTag({ priority }) {
  const styles =
    priority === 'High'
      ? 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]'
      : priority === 'Low'
        ? 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]'
        : 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]';
  return (
    <span className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${styles}`}>
      {priority} Priority
    </span>
  );
}

function QuestionInput({ question, value, onChange }) {
  const type = question.answerType;

  if (type === 'long_text') {
    return (
      <textarea
        rows={3}
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Type your detailed answer here..."
        className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
      />
    );
  }

  if (type === 'number') {
    return (
      <input
        type="number"
        min="0"
        step="any"
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Enter a numeric value..."
        className="w-full sm:w-64 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
      />
    );
  }

  if (type === 'date') {
    return (
      <input
        type="date"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        className="w-full sm:w-64 rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
      />
    );
  }

  if (type === 'yes_no') {
    return (
      <div className="flex gap-2.5">
        {['Yes', 'No'].map((opt) => {
          const active = value === opt;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => onChange(opt)}
              className={`px-5 py-2 rounded-xl border text-sm font-semibold transition-all cursor-pointer ${
                active
                  ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                  : 'bg-white text-[#0F172A] border-[#CBD5E1] hover:bg-[#EFF6FF]'
              }`}
            >
              {opt}
            </button>
          );
        })}
      </div>
    );
  }

  if (type === 'single_choice') {
    return (
      <div className="flex flex-col gap-2">
        {(question.options || []).map((opt) => {
          const active = value === opt;
          return (
            <label
              key={opt}
              className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                active
                  ? 'bg-[#EFF6FF] border-[#2563EB] text-[#0B1F3A] font-semibold'
                  : 'bg-white border-[#E2E8F0] text-[#0F172A] hover:bg-[#F8FAFC]'
              }`}
            >
              <input
                type="radio"
                name={`q-${question.id}`}
                checked={active}
                onChange={() => onChange(opt)}
                className="accent-[#2563EB]"
              />
              <span>{opt}</span>
            </label>
          );
        })}
      </div>
    );
  }

  if (type === 'multiple_choice') {
    const selected = Array.isArray(value) ? value : [];
    const toggle = (opt) => {
      if (selected.includes(opt)) {
        onChange(selected.filter((x) => x !== opt));
      } else {
        onChange([...selected, opt]);
      }
    };
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {(question.options || []).map((opt) => {
          const active = selected.includes(opt);
          return (
            <label
              key={opt}
              className={`flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm cursor-pointer transition-colors ${
                active
                  ? 'bg-[#EFF6FF] border-[#2563EB] text-[#0B1F3A] font-semibold'
                  : 'bg-white border-[#E2E8F0] text-[#0F172A] hover:bg-[#F8FAFC]'
              }`}
            >
              <input
                type="checkbox"
                id={`q-${question.id}-${opt}`}
                name={`q-${question.id}`}
                checked={active}
                onChange={() => toggle(opt)}
                className="accent-[#2563EB]"
              />
              <span>{opt}</span>
            </label>
          );
        })}
      </div>
    );
  }

  return (
    <input
      id={`q-${question.id}`}
      name={`q-${question.id}`}
      type="text"
      value={value || ''}
      onChange={(e) => onChange(e.target.value)}
      placeholder="Type your answer (or leave blank to answer later)..."
      aria-label={question.question}
      className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
    />
  );
}

export default function ClientClarifyPage({ publicToken }) {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [clientName, setClientName] = useState('');
  const [answers, setAnswers] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [submittedInfo, setSubmittedInfo] = useState(null);

  const loadSession = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await fetchPublicClarificationSession(publicToken);
      setSession(data);
    } catch (err) {
      setLoadError(err.message || 'This clarification link is invalid or expired.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSession();
  }, [publicToken]);

  const unansweredQuestions = (session?.questions || []).filter((q) => !q.answered);
  const answeredQuestions = (session?.questions || []).filter((q) => q.answered);

  const currentFilledCount = unansweredQuestions.filter((q) => {
    const val = answers[q.id];
    if (q.answerType === 'multiple_choice') return Array.isArray(val) && val.length > 0;
    return val !== undefined && val !== null && String(val).trim().length > 0;
  }).length;

  const totalCount = session?.questions?.length || 0;
  const progressCount = answeredQuestions.length + currentFilledCount;
  const progressPct = totalCount > 0 ? Math.round((progressCount / totalCount) * 100) : 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting || currentFilledCount === 0) return;
    setSubmitError('');
    setSubmitting(true);

    try {
      const nonEmptyAnswers = {};
      for (const q of unansweredQuestions) {
        const val = answers[q.id];
        const hasVal =
          q.answerType === 'multiple_choice'
            ? Array.isArray(val) && val.length > 0
            : val !== undefined && val !== null && String(val).trim().length > 0;
        if (hasVal) {
          nonEmptyAnswers[q.id] = val;
        }
      }
      const res = await submitPublicClarificationResponses(publicToken, {
        clientName,
        answers: nonEmptyAnswers,
      });
      setSubmittedInfo({
        submittedCount: res.submittedCount,
        pendingCount: res.pendingClientCount ?? 0,
      });
      setAnswers({});
      await loadSession();
    } catch (err) {
      setSubmitError(err.message || 'Could not submit responses. Please check your answers.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      <header className="bg-white border-b border-[#E2E8F0]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-1.5 rounded-xl bg-[#0B1F3A]">
              <VisionEyeMark size={30} />
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <span className="font-display text-xl font-bold text-[#0B1F3A]">Vision</span>
                <span className="text-[11px] font-bold uppercase tracking-widest text-[#2563EB]">
                  Client Clarification
                </span>
              </div>
              <p className="text-[11px] text-[#64748B]">No login required · Secure response link</p>
            </div>
          </div>

          <span className="inline-flex items-center gap-1.5 text-xs text-[#475569] bg-[#F8FAFC] px-2.5 py-1.5 rounded-lg border border-[#E2E8F0]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB]" />
            Private session
          </span>
        </div>
      </header>

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-8">
        {loading && (
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-8 text-center text-sm text-[#64748B]">
            Loading clarification questions...
          </div>
        )}

        {!loading && loadError && (
          <div className="rounded-2xl bg-white border border-[#FECACA] p-8 text-center flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-full bg-[#FEF2F2] text-[#B91C1C] flex items-center justify-center">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="font-display text-2xl font-bold text-[#0F172A]">
              Clarification Link Unavailable
            </h1>
            <p className="text-sm text-[#475569] max-w-md">{loadError}</p>
          </div>
        )}

        {!loading && session && (
          <div className="flex flex-col gap-6">
            {/* Project Overview Card */}
            <section className="rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-xs flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="px-2.5 py-1 rounded-full bg-[#EFF6FF] border border-[#BFDBFE] text-xs font-semibold text-[#1E40AF]">
                  Project Clarification Request
                </span>
                <span className="text-xs text-[#64748B] flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />
                  Valid until {new Date(session.expiresAt).toLocaleDateString()}
                </span>
              </div>

              <div>
                <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0B1F3A]">
                  {session.projectName}
                </h1>
                {session.projectSummary && (
                  <p className="text-sm text-[#475569] mt-1">{session.projectSummary}</p>
                )}
              </div>

              <div className="rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] p-3.5 text-sm text-[#1E3A8A]">
                {session.welcomeMessage}
              </div>

              {/* Progress Bar */}
              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#0F172A]">
                    Progress: {progressCount} of {totalCount} question(s) completed
                  </span>
                  <span className="font-bold text-[#2563EB]">{progressPct}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#F1F5F9] overflow-hidden">
                  <div
                    className="h-full bg-[#2563EB] transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </section>

            {submittedInfo && (
              <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 flex items-start gap-3 text-sm text-[#047857]">
                <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                <div>
                  <strong>
                    Thank you! {submittedInfo.submittedCount} response(s) submitted for owner
                    review.
                  </strong>
                  <p className="text-xs mt-0.5">
                    {submittedInfo.pendingCount > 0
                      ? `${submittedInfo.pendingCount} unanswered question(s) remain Pending Client Response below—you can answer them later using this same link.`
                      : 'The project owner will review and approve your clarifications before updating the final project brief.'}
                  </p>
                </div>
              </div>
            )}

            {/* Pending Questions Form */}
            {unansweredQuestions.length > 0 ? (
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="rounded-2xl bg-white border border-[#E2E8F0] p-5 flex flex-col gap-1.5">
                  <label
                    htmlFor="client-name"
                    className="text-xs font-bold uppercase tracking-wider text-[#1E40AF]"
                  >
                    Your Name (Optional)
                  </label>
                  <input
                    id="client-name"
                    type="text"
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="e.g., Alex Morgan"
                    maxLength={80}
                    className="rounded-xl border border-[#CBD5E1] px-3.5 py-2 text-sm text-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB]"
                  />
                </div>

                {unansweredQuestions.map((q, idx) => (
                  <div
                    key={q.id}
                    className="rounded-2xl bg-white border border-[#E2E8F0] p-5 shadow-2xs flex flex-col gap-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#64748B]">
                        Question {idx + 1} · {q.questionCode}
                      </span>
                      <PriorityTag priority={q.priority} />
                    </div>

                    <h2 className="text-base font-bold text-[#0F172A]">{q.question}</h2>

                    {q.reason && (
                      <p className="text-xs text-[#475569] flex items-center gap-1.5">
                        <HelpCircle className="w-3.5 h-3.5 shrink-0 text-[#2563EB]" />
                        {q.reason}
                      </p>
                    )}

                    <QuestionInput
                      question={q}
                      value={answers[q.id]}
                      onChange={(val) =>
                        setAnswers((prev) => ({
                          ...prev,
                          [q.id]: val,
                        }))
                      }
                    />
                  </div>
                ))}

                {submitError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-4 py-3 text-xs font-medium text-[#B91C1C]"
                  >
                    {submitError}
                  </div>
                )}

                <p className="text-xs text-[#64748B]">
                  Answer the questions you know now. Unanswered questions stay{' '}
                  <strong>Pending Client Response</strong> so you can complete them later.
                </p>

                <button
                  type="submit"
                  disabled={submitting || currentFilledCount === 0}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-white text-sm font-bold shadow-md shadow-[#2563EB]/20 transition-all cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {submitting
                    ? 'Submitting Responses...'
                    : currentFilledCount > 0 && currentFilledCount < unansweredQuestions.length
                      ? `Submit ${currentFilledCount} of ${unansweredQuestions.length} Answer(s)`
                      : 'Submit Responses'}
                </button>
              </form>
            ) : (
              <div className="rounded-2xl bg-white border border-[#A7F3D0] p-6 text-center flex flex-col items-center gap-2">
                <CheckCircle2 className="w-8 h-8 text-[#047857]" />
                <h2 className="text-lg font-bold text-[#0F172A]">All Questions Answered</h2>
                <p className="text-xs text-[#475569] max-w-md">
                  Your responses are locked and awaiting review by the project owner. If they need
                  any follow-up clarification, new questions will appear on this same link.
                </p>
              </div>
            )}

            {/* Read-only Previously Submitted Answers */}
            {answeredQuestions.length > 0 && (
              <section className="flex flex-col gap-3 pt-2">
                <h3 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Submitted Responses (Read-Only)
                </h3>
                {answeredQuestions.map((q) => (
                  <div
                    key={q.id}
                    className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] p-4 flex flex-col gap-1.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-bold text-[#0F172A]">{q.question}</span>
                      <span className="px-2 py-0.5 rounded bg-white border border-[#CBD5E1] text-[10px] font-bold uppercase text-[#475569]">
                        {q.submittedAnswer?.status?.replace('_', ' ') || 'submitted'}
                      </span>
                    </div>
                    <div className="text-sm font-medium text-[#1E40AF]">
                      Answer: {q.submittedAnswer?.value}
                    </div>
                    {q.submittedAnswer?.rejectionReason && (
                      <div className="text-xs text-[#B91C1C]">
                        Reviewer note: {q.submittedAnswer.rejectionReason}
                      </div>
                    )}
                  </div>
                ))}
              </section>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
