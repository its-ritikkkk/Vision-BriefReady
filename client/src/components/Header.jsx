import React from 'react';
import { Home, RotateCcw, ShieldCheck } from 'lucide-react';
import VisionEyeMark from './VisionEyeMark.jsx';

const WORKFLOW_STEPS = [
  { id: 'paste', label: '1. Paste', targetTab: null },
  { id: 'analyze', label: '2. Analyze', targetTab: null },
  { id: 'review', label: '3. Review', targetTab: 'audit' },
  { id: 'clarify', label: '4. Clarify', targetTab: 'questions' },
  { id: 'export', label: '5. Export', targetTab: 'questions' },
];

export default function Header({
  currentStep,
  hasAnalysis,
  onReset,
  onBackHome,
  onSelectWorkflowTab,
}) {
  const activeIdx = WORKFLOW_STEPS.findIndex((s) => s.id === currentStep);

  return (
    <header className="bg-white/95 backdrop-blur-md border-b border-[#E2E8F0] shadow-2xs sticky top-0 z-20 no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={onBackHome}
            className="flex items-center gap-3 text-left group cursor-pointer"
            title="Return to Vision overview"
          >
            <div className="p-1.5 rounded-xl bg-[#0B1F3A] group-hover:bg-[#163B6B] transition-colors">
              <VisionEyeMark size={34} />
            </div>
            <div>
              <div className="flex items-baseline gap-2">
                <h1 className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A] group-hover:text-[#2563EB] transition-colors">
                  Vision
                </h1>
                <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#2563EB]">
                  BriefReady
                </span>
              </div>
              <p className="text-xs text-[#64748B]">
                Know what to build. Know what to ask.
              </p>
            </div>
          </button>
        </div>

        {/* Interactive 5-step product workflow */}
        <nav
          aria-label="Product workflow"
          className="flex flex-wrap items-center gap-1 bg-[#F1F5F9] p-1 rounded-full border border-[#E2E8F0] self-start lg:self-auto"
        >
          {WORKFLOW_STEPS.map((step, idx) => {
            const isActive = idx === activeIdx;
            const isCompleted = idx < activeIdx;
            const canClick = hasAnalysis && step.targetTab;

            return (
              <button
                key={step.id}
                type="button"
                disabled={!canClick}
                onClick={() => canClick && onSelectWorkflowTab(step.targetTab)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-all ${
                  canClick ? 'cursor-pointer' : 'cursor-default'
                } ${
                  isActive
                    ? 'bg-[#2563EB] text-white font-semibold shadow-xs'
                    : isCompleted
                      ? 'bg-[#DBEAFE] text-[#1E40AF] hover:bg-[#BFDBFE]'
                      : 'text-[#64748B]'
                }`}
              >
                {step.label}
              </button>
            );
          })}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className="inline-flex items-center gap-1.5 text-xs text-[#475569] bg-[#F8FAFC] px-2.5 py-1.5 rounded-lg border border-[#E2E8F0]"
            title="No accounts or backend database store your client messages. Drafts persist only in your browser."
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#2563EB]" />
            Local draft · No DB
          </span>

          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white hover:bg-[#F8FAFC] text-[#0F172A] border border-[#CBD5E1] transition-colors cursor-pointer"
          >
            <Home className="w-3.5 h-3.5 text-[#2563EB]" />
            Overview
          </button>

          {hasAnalysis && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-xs transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              New Request
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
