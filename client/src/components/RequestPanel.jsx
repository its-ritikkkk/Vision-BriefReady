import React, { useState } from 'react';
import { Cpu, Eraser, FileText, Pencil, Search, Sparkles } from 'lucide-react';
import { SAMPLE_REQUESTS } from '../data/samples.js';

function HighlightedText({ text, selectedItem }) {
  const span = selectedItem?.quoteSpan;

  if (!span || span.start < 0 || span.end <= span.start || span.end > text.length) {
    return (
      <p className="font-display text-[19px] leading-relaxed text-[#0F172A] whitespace-pre-wrap break-words">
        {text}
      </p>
    );
  }

  const before = text.slice(0, span.start);
  const match = text.slice(span.start, span.end);
  const after = text.slice(span.end);

  return (
    <p className="font-display text-[19px] leading-relaxed text-[#0F172A] whitespace-pre-wrap break-words">
      {before}
      <mark className="bg-[#BFDBFE] text-[#0B1F3A] px-1.5 py-0.5 rounded-md font-semibold underline decoration-[#2563EB] decoration-2 underline-offset-4 shadow-2xs">
        {match}
      </mark>
      {after}
    </p>
  );
}

export default function RequestPanel({
  requestText,
  onChangeText,
  onAnalyze,
  isAnalyzing,
  analysis,
  selectedItem,
  error,
}) {
  const [isEditingSource, setIsEditingSource] = useState(!analysis);

  React.useEffect(() => {
    if (!analysis) {
      setIsEditingSource(true);
    } else {
      setIsEditingSource(false);
    }
  }, [analysis]);

  // Automatically reveal source highlighting when user selects a requirement card
  React.useEffect(() => {
    if (analysis && selectedItem) {
      setIsEditingSource(false);
    }
  }, [analysis, selectedItem]);

  const handleSampleSelect = (sampleText) => {
    onChangeText(sampleText);
    setIsEditingSource(true);
  };

  const handleKeyDown = (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      if (!isAnalyzing && requestText.trim().length >= 5) {
        onAnalyze();
      }
    }
  };

  return (
    <section
      aria-label="Original Client Request"
      className="bg-gradient-to-b from-[#EFF6FF] to-[#F8FAFC] border border-[#BFDBFE] rounded-2xl p-5 sm:p-6 flex flex-col gap-4 shadow-sm animate-fade-up"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#2563EB] text-white flex items-center justify-center shadow-xs">
            <FileText className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-xs font-bold uppercase tracking-widest text-[#0B1F3A]">
              Original Request
            </h2>
            <p className="text-[11px] text-[#64748B]">Client wording preserved verbatim</p>
          </div>
        </div>

        {analysis && (
          <button
            type="button"
            onClick={() => setIsEditingSource((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1E40AF] bg-white hover:bg-[#EFF6FF] px-3 py-1.5 rounded-lg border border-[#BFDBFE] shadow-2xs transition-all cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            {isEditingSource ? 'View Highlighted Source' : 'Edit / Add Answers'}
          </button>
        )}
      </div>

      {/* Three sample request pills */}
      {isEditingSource && (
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

      {isEditingSource || !analysis ? (
        <div className="flex flex-col gap-3">
          <div className="relative">
            <textarea
              value={requestText}
              onChange={(e) => onChangeText(e.target.value)}
              onKeyDown={handleKeyDown}
              rows={7}
              maxLength={8000}
              placeholder="Paste a client email, chat message, or project request here (e.g. 'Need a modern website for my store by next month.')..."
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
            disabled={isAnalyzing || requestText.trim().length < 5}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-bold shadow-md shadow-[#2563EB]/20 transition-all cursor-pointer"
          >
            <Sparkles className={`w-4 h-4 text-[#DBEAFE] ${isAnalyzing ? 'animate-spin' : ''}`} />
            {isAnalyzing
              ? 'Analyzing & Verifying Quotes...'
              : analysis
                ? 'Re-Analyze Updated Request'
                : 'Analyze Request'}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="bg-white border border-[#DBEAFE] rounded-xl p-5 min-h-[165px] shadow-xs">
            <HighlightedText text={analysis.originalRequest} selectedItem={selectedItem} />
          </div>

          {/* Source highlighting helper footer */}
          <div className="flex items-start gap-2 rounded-lg bg-white border border-[#E2E8F0] px-3 py-2 text-xs text-[#475569]">
            <Search className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#2563EB]" />
            {selectedItem ? (
              selectedItem.quoteVerified ? (
                <span>
                  Highlighting verified quote for <strong>{selectedItem.title}</strong>.
                </span>
              ) : (
                <span className="text-[#B45309]">
                  No verbatim quote exists in the original message for{' '}
                  <strong>{selectedItem.title}</strong>.
                </span>
              )
            ) : (
              <span>Select any requirement card on the right to highlight its source words.</span>
            )}
          </div>

          {/* Always-visible analyzer engine badge */}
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
