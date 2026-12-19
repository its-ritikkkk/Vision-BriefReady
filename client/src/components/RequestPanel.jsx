import React, { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Cpu,
  Eraser,
  FileText,
  MessageSquarePlus,
  MessagesSquare,
  Pencil,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { SAMPLE_CONVERSATIONS, SAMPLE_REQUESTS } from '../data/samples.js';

function HighlightedText({ text, quoteSpan, large = true }) {
  const baseClass = large
    ? 'font-display text-[19px] leading-relaxed text-[#0F172A] whitespace-pre-wrap break-words'
    : 'text-sm leading-relaxed text-[#0F172A] whitespace-pre-wrap break-words';

  if (
    !quoteSpan ||
    quoteSpan.start < 0 ||
    quoteSpan.end <= quoteSpan.start ||
    quoteSpan.end > text.length
  ) {
    return <p className={baseClass}>{text}</p>;
  }

  const before = text.slice(0, quoteSpan.start);
  const match = text.slice(quoteSpan.start, quoteSpan.end);
  const after = text.slice(quoteSpan.end);

  return (
    <p className={baseClass}>
      {before}
      <mark className="bg-[#BFDBFE] text-[#0B1F3A] px-1.5 py-0.5 rounded-md font-semibold underline decoration-[#2563EB] decoration-2 underline-offset-4 shadow-2xs">
        {match}
      </mark>
      {after}
    </p>
  );
}

export default function RequestPanel({
  inputMode,
  onChangeInputMode,
  requestText,
  onChangeText,
  messages,
  onAddMessage,
  onUpdateMessage,
  onDeleteMessage,
  onMoveMessage,
  onLoadSampleConversation,
  onAnalyze,
  isAnalyzing,
  analysis,
  selectedItem,
  selectedEvidence,
  error,
}) {
  const [isEditingSource, setIsEditingSource] = useState(!analysis);
  const messageRefs = useRef({});

  React.useEffect(() => {
    if (!analysis) {
      setIsEditingSource(true);
    } else {
      setIsEditingSource(false);
    }
  }, [analysis]);

  React.useEffect(() => {
    if (analysis && (selectedItem || selectedEvidence)) {
      setIsEditingSource(false);
    }
  }, [analysis, selectedItem, selectedEvidence]);

  React.useEffect(() => {
    const targetMsgId = selectedEvidence?.messageId || selectedItem?.sourceMessageId;
    if (!isEditingSource && targetMsgId && messageRefs.current[targetMsgId]) {
      messageRefs.current[targetMsgId].scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [isEditingSource, selectedEvidence, selectedItem]);

  const handleSampleSelect = (sampleText) => {
    onChangeText(sampleText);
    setIsEditingSource(true);
  };

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!isAnalyzing && canSubmit) {
        onAnalyze();
      }
    }
  };

  const hasEmptyThreadMsg = messages.some((m) => m.text.trim().length < 5);
  const canSubmit =
    inputMode === 'single'
      ? requestText.trim().length >= 5
      : messages.length >= 1 && !hasEmptyThreadMsg;

  const activeHighlightMsgId = selectedEvidence?.messageId || selectedItem?.sourceMessageId || null;

  return (
    <section
      aria-label="Original Client Request"
      className="bg-gradient-to-b from-[#EFF6FF] to-[#F8FAFC] border border-[#BFDBFE] rounded-2xl p-5 sm:p-6 flex flex-col gap-4 shadow-sm animate-fade-up"
    >
      {/* Header & Edit Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shadow-xs">
            {inputMode === 'thread' ? (
              <MessagesSquare className="w-4 h-4" />
            ) : (
              <FileText className="w-4 h-4" />
            )}
          </div>
          <div>
            <h2 className="text-xs font-bold uppercase tracking-widest text-[#0B1F3A]">
              {inputMode === 'thread' ? 'Client Conversation' : 'Original Request'}
            </h2>
            <p className="text-[11px] text-[#64748B]">
              {inputMode === 'thread'
                ? 'Chronological messages preserved with IDs'
                : 'Client wording preserved verbatim'}
            </p>
          </div>
        </div>

        {analysis && (
          <button
            type="button"
            onClick={() => setIsEditingSource((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E40AF] bg-white hover:bg-[#EFF6FF] px-3 py-1.5 rounded-lg border border-[#BFDBFE] shadow-2xs transition-all cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            {isEditingSource
              ? 'View Highlighted Source'
              : inputMode === 'thread'
                ? 'Edit / Add Message'
                : 'Edit / Add Answers'}
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      {isEditingSource && (
        <div className="inline-flex rounded-xl bg-white p-1 border border-[#CBD5E1] self-start">
          {[
            { id: 'single', label: 'Single Request', icon: FileText },
            { id: 'thread', label: `Conversation Thread (${messages.length})`, icon: MessagesSquare },
          ].map((modeOpt) => {
            const Icon = modeOpt.icon;
            const active = inputMode === modeOpt.id;
            return (
              <button
                key={modeOpt.id}
                type="button"
                disabled={isAnalyzing}
                onClick={() => onChangeInputMode(modeOpt.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 ${
                  active
                    ? 'bg-[#2563EB] text-white shadow-2xs'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {modeOpt.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Sample Pickers */}
      {isEditingSource && inputMode === 'single' && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[#475569]">
            Choose a sample or paste a client message:
          </span>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_REQUESTS.map((sample) => {
              const isSelected = requestText.trim() === sample.text.trim();
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handleSampleSelect(sample.text)}
                  className={`text-xs px-3 py-1.5 rounded-lg border font-medium transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-[#2563EB] text-white border-[#2563EB] shadow-xs'
                      : 'bg-white hover:bg-[#EFF6FF] text-[#0F172A] border-[#CBD5E1]'
                  }`}
                >
                  {sample.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {(isEditingSource || !analysis) && inputMode === 'thread' && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[#475569]">
            Load a sample conversation or build your own thread:
          </span>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_CONVERSATIONS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => {
                  onLoadSampleConversation(sample.messages);
                  setIsEditingSource(true);
                }}
                className="text-xs px-3 py-1.5 rounded-lg border font-medium bg-white hover:bg-[#EFF6FF] text-[#0F172A] border-[#CBD5E1] transition-all cursor-pointer"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Edit Views */}
      {isEditingSource || !analysis ? (
        inputMode === 'single' ? (
          <div className="flex flex-col gap-3">
            <div className="relative">
              <textarea
                id="single-request-input"
                name="requestText"
                value={requestText}
                onChange={(e) => onChangeText(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={7}
                maxLength={8000}
                placeholder="Paste a client email, chat message, or project request here (e.g. 'Need a modern website for my store by next month.')..."
                aria-label="Client project request"
                className="w-full rounded-xl bg-white border border-[#CBD5E1] p-4 pb-8 text-sm leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] shadow-inner focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] resize-y"
              />
              {requestText.length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeText('')}
                  className="absolute bottom-3 right-3 inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] hover:text-[#0F172A] bg-[#F8FAFC] hover:bg-[#F1F5F9] px-2 py-0.5 rounded border border-[#E2E8F0] cursor-pointer"
                  title="Clear text"
                >
                  <Eraser className="w-3 h-3" />
                  Clear
                </button>
              )}
            </div>

            <div className="flex items-center justify-between text-[11px] text-[#64748B]">
              <span>{requestText.length.toLocaleString()} / 8,000 chars</span>
              <span>Ctrl + Enter to analyze · Not stored on server</span>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            {messages.map((msg, idx) => {
              const msgCode = `MSG-${String(idx + 1).padStart(3, '0')}`;
              const trimmedLen = msg.text.trim().length;
              const isTooShort = trimmedLen > 0 && trimmedLen < 5;

              return (
                <div
                  key={msg.id}
                  className="rounded-xl bg-white border border-[#CBD5E1] p-3.5 flex flex-col gap-2 shadow-2xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md bg-[#EFF6FF] border border-[#BFDBFE] text-[11px] font-bold text-[#1E40AF]">
                        #{idx + 1} · {msgCode}
                      </span>
                      <input
                        id={`thread-msg-label-${msg.id}`}
                        name={`messageLabel-${msgCode}`}
                        type="text"
                        value={msg.timestamp}
                        onChange={(e) => onUpdateMessage(msg.id, { timestamp: e.target.value })}
                        placeholder={`Message ${idx + 1}`}
                        maxLength={40}
                        aria-label={`Timestamp or label for ${msgCode}`}
                        className="text-xs text-[#475569] bg-[#F8FAFC] border border-[#E2E8F0] rounded-md px-2 py-1 w-36 focus:outline-none focus:border-[#2563EB]"
                      />
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0 || isAnalyzing}
                        onClick={() => onMoveMessage(idx, -1)}
                        className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        title="Move message earlier"
                        aria-label={`Move ${msgCode} up`}
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === messages.length - 1 || isAnalyzing}
                        onClick={() => onMoveMessage(idx, 1)}
                        className="p-1 rounded-md text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        title="Move message later"
                        aria-label={`Move ${msgCode} down`}
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={messages.length <= 1 || isAnalyzing}
                        onClick={() => onDeleteMessage(msg.id)}
                        className="p-1 rounded-md text-[#64748B] hover:text-[#B91C1C] hover:bg-[#FEF2F2] disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed"
                        title={
                          messages.length <= 1
                            ? 'Keep at least one message'
                            : `Delete ${msgCode}`
                        }
                        aria-label={`Delete ${msgCode}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <textarea
                    id={`thread-msg-text-${msg.id}`}
                    name={`messageText-${msgCode}`}
                    value={msg.text}
                    onChange={(e) => onUpdateMessage(msg.id, { text: e.target.value })}
                    onKeyDown={handleKeyDown}
                    rows={3}
                    maxLength={8000}
                    placeholder={`Paste client message #${idx + 1}...`}
                    aria-label={`Content for ${msgCode}`}
                    className="w-full rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] p-2.5 text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/25 focus:border-[#2563EB] resize-y"
                  />

                  <div className="flex items-center justify-between text-[11px] text-[#64748B]">
                    <span className={isTooShort ? 'text-[#B91C1C] font-medium' : ''}>
                      {isTooShort
                        ? 'Minimum 5 characters required'
                        : `${msg.text.length} chars`}
                    </span>
                    <span>Chronological position {idx + 1}</span>
                  </div>
                </div>
              );
            })}

            <button
              type="button"
              disabled={isAnalyzing || messages.length >= 25}
              onClick={onAddMessage}
              className="inline-flex items-center justify-center gap-1.5 w-full py-2 rounded-xl border border-dashed border-[#93C5FD] bg-white/80 hover:bg-white text-xs font-semibold text-[#1E40AF] transition-colors cursor-pointer disabled:opacity-50"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
              Add Another Client Message ({messages.length}/25)
            </button>
          </div>
        )
      ) : null}

      {isEditingSource && (
        <>
          {error && (
            <div
              role="alert"
              className="rounded-xl bg-[#FEF2F2] border border-[#FECACA] px-3.5 py-2.5 text-xs font-medium text-[#B91C1C]"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={onAnalyze}
            disabled={isAnalyzing || !canSubmit}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold shadow-md shadow-[#2563EB]/20 transition-all cursor-pointer"
          >
            <Sparkles className={`w-4 h-4 text-[#DBEAFE] ${isAnalyzing ? 'animate-spin' : ''}`} />
            {isAnalyzing
              ? 'Analyzing & Verifying Evidence...'
              : inputMode === 'thread'
                ? `Analyze Conversation (${messages.length} ${messages.length === 1 ? 'message' : 'messages'})`
                : analysis
                  ? 'Re-Analyze Updated Request'
                  : 'Analyze Request'}
          </button>
        </>
      )}

      {/* Analyzed Source Evidence View */}
      {!isEditingSource && analysis && (
        <div className="flex flex-col gap-3">
          {analysis.isConversation && Array.isArray(analysis.messages) ? (
            <div className="flex flex-col gap-2.5 max-h-[460px] overflow-y-auto pr-1">
              {analysis.messages.map((msg) => {
                const isMsgHighlighted = activeHighlightMsgId === msg.id;
                const matchingEvidence = selectedEvidence?.messageId === msg.id
                  ? selectedEvidence
                  : selectedItem?.evidence?.find((ev) => ev.messageId === msg.id) ||
                    (selectedItem?.sourceMessageId === msg.id
                      ? { quoteSpan: selectedItem.quoteSpan }
                      : null);

                return (
                  <div
                    key={msg.id}
                    ref={(el) => {
                      messageRefs.current[msg.id] = el;
                    }}
                    className={`rounded-xl border p-3.5 transition-all ${
                      isMsgHighlighted
                        ? 'bg-white border-[#2563EB] ring-2 ring-[#2563EB]/25 shadow-sm'
                        : 'bg-white/90 border-[#DBEAFE]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="px-2 py-0.5 rounded bg-[#EFF6FF] border border-[#BFDBFE] text-[10px] font-bold uppercase tracking-wider text-[#1E40AF]">
                        {msg.id}
                      </span>
                      <span className="text-[11px] text-[#64748B]">{msg.timestamp}</span>
                    </div>
                    <HighlightedText
                      text={msg.text}
                      quoteSpan={matchingEvidence?.quoteSpan}
                      large={false}
                    />
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-white border border-[#DBEAFE] rounded-xl p-5 min-h-[165px] shadow-xs">
              <HighlightedText
                text={analysis.originalRequest}
                quoteSpan={selectedItem?.quoteSpan}
                large
              />
            </div>
          )}

          {/* Source highlighting helper footer */}
          <div className="flex items-start gap-2 rounded-lg bg-white border border-[#E2E8F0] px-3 py-2 text-xs text-[#475569]">
            <Search className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#2563EB]" />
            {selectedEvidence ? (
              <span>
                Highlighting verified quote in <strong>{selectedEvidence.messageId}</strong>.
              </span>
            ) : selectedItem ? (
              selectedItem.quoteVerified ? (
                <span>
                  Highlighting verified quote for <strong>{selectedItem.title}</strong>
                  {selectedItem.sourceMessageId ? ` (${selectedItem.sourceMessageId})` : ''}.
                </span>
              ) : (
                <span className="text-[#B45309]">
                  No verbatim quote exists in the original message for{' '}
                  <strong>{selectedItem.title}</strong>.
                </span>
              )
            ) : (
              <span>
                Select any requirement or evidence badge on the right to locate its exact source
                words.
              </span>
            )}
          </div>

          {analysis.metadata?.engine && (
            <div className="flex items-start gap-2 rounded-lg bg-white border border-[#E2E8F0] px-3 py-2 text-[11px] text-[#475569]">
              <Cpu className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#2563EB]" />
              <div>
                <span className="font-semibold text-[#0F172A]">Engine:</span>{' '}
                {analysis.metadata.engine}
                {analysis.metadata.notice ? ` — ${analysis.metadata.notice}` : ''}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
