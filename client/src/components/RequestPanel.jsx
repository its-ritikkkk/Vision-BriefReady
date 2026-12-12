import React, { useState } from 'react';
import { FileText, Pencil, Search, Sparkles } from 'lucide-react';
import { SAMPLE_REQUESTS } from '../data/samples.js';

function HighlightedText({ text, selectedItem }) {
  const span = selectedItem?.quoteSpan;

  if (!span || span.start < 0 || span.end <= span.start || span.end > text.length) {
    return (
      <p className="font-display text-lg leading-relaxed text-[#0F2C33] whitespace-pre-wrap break-words">
        {text}
      </p>
    );
  }

  const before = text.slice(0, span.start);
  const match = text.slice(span.start, span.end);
  const after = text.slice(span.end);

  return (
    <p className="font-display text-lg leading-relaxed text-[#0F2C33] whitespace-pre-wrap break-words">
      {before}
      <mark className="bg-[#E5A952]/55 text-[#0F2C33] px-1 py-0.5 rounded font-semibold underline decoration-[#0F2C33] decoration-2 underline-offset-4">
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
  const isShowingEditor = !analysis || isEditingSource;

  // Sync editing mode when analysis is reset
  React.useEffect(() => {
    if (!analysis) {
      setIsEditingSource(true);
    } else {
      setIsEditingSource(false);
    }
  }, [analysis]);

  const handleSampleSelect = (sampleText) => {
    onChangeText(sampleText);
    setIsEditingSource(true);
  };

  return (
    <section
      aria-label="Original Client Request"
      className="bg-[#E6EEF0] border border-[#C9D9DD] rounded-xl p-5 flex flex-col gap-4 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#19535F]" />
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#19535F]">
            Original Request
          </h2>
        </div>

        {analysis && (
          <button
            type="button"
            onClick={() => setIsEditingSource((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#19535F] hover:text-[#0F2C33] bg-white/75 hover:bg-white px-2.5 py-1 rounded-md border border-[#C2D4D9] transition-colors cursor-pointer"
          >
            <Pencil className="w-3 h-3" />
            {isEditingSource ? 'View Highlighted Source' : 'Edit / Add Client Answers'}
          </button>
        )}
      </div>

      {/* Three sample request pills (Slide 7) */}
      {isShowingEditor && (
        <div className="flex flex-col gap-2">
          <span className="text-xs font-medium text-[#4A5D62]">
            Try a sample request or paste your own message:
          </span>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_REQUESTS.map((sample) => {
              const isSelected = requestText.trim() === sample.text.trim();
              return (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => handleSampleSelect(sample.text)}
                  className={`text-xs px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F2C33] text-white border-[#0F2C33]'
                      : 'bg-white/80 hover:bg-white text-[#0F2C33] border-[#C2D4D9]'
                  }`}
                >
                  {sample.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {isShowingEditor ? (
        <div className="flex flex-col gap-3">
          <textarea
            value={requestText}
            onChange={(e) => onChangeText(e.target.value)}
            rows={7}
            maxLength={8000}
            placeholder="Paste a client email, chat message, or project request here (e.g. 'Need a modern website for my store by next month.')..."
            className="w-full rounded-lg bg-white border border-[#BFD2D7] p-3.5 text-sm text-[#0F2C33] placeholder:text-[#7D9196] focus:outline-none focus:ring-2 focus:ring-[#0F2C33]/30 focus:border-[#0F2C33] resize-y"
          />

          <div className="flex items-center justify-between text-xs text-[#4A5D62]">
            <span>{requestText.length} / 8,000 characters</span>
            <span>Sent only for analysis · Not stored on server</span>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg bg-[#FCECEC] border border-[#E5B8B8] px-3 py-2 text-xs text-[#8C2626]"
            >
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={onAnalyze}
            disabled={isAnalyzing || requestText.trim().length < 5}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#0F2C33] hover:bg-[#17414B] disabled:opacity-50 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-[#E5A952]" />
            {isAnalyzing ? 'Analyzing & Verifying Quotes...' : analysis ? 'Re-Analyze Updated Request' : 'Analyze Request'}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="bg-white/85 border border-[#CBDADF] rounded-lg p-4 min-h-[150px]">
            <HighlightedText text={analysis.originalRequest} selectedItem={selectedItem} />
          </div>

          {/* Source highlighting helper footer (Slide 6) */}
          <div className="flex items-start gap-2 text-xs text-[#4A5D62]">
            <Search className="w-3.5 h-3.5 mt-0.5 shrink-0 text-[#19535F]" />
            {selectedItem ? (
              selectedItem.quoteVerified ? (
                <span>
                  Highlighting verified quote for <strong>{selectedItem.title}</strong>.
                </span>
              ) : (
                <span className="text-[#9E5B10]">
                  No verbatim quote exists in the original message for{' '}
                  <strong>{selectedItem.title}</strong>.
                </span>
              )
            ) : (
              <span>Select any requirement on the right to locate its exact source words.</span>
            )}
          </div>

          {analysis.metadata?.notice && (
            <div className="rounded-lg bg-white/70 border border-[#CBDADF] px-3 py-2 text-xs text-[#4A5D62]">
              <strong>Analyzer mode:</strong> {analysis.metadata.engine} — {analysis.metadata.notice}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

