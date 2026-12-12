import React from 'react';
import { RotateCcw, ShieldCheck } from 'lucide-react';

const WORKFLOW_STEPS = [
  { id: 'paste', label: '1. Paste' },
  { id: 'analyze', label: '2. Analyze' },
  { id: 'review', label: '3. Review' },
  { id: 'clarify', label: '4. Clarify' },
  { id: 'export', label: '5. Export' },
];

export default function Header({ currentStep, hasAnalysis, onReset }) {
  const activeIdx = WORKFLOW_STEPS.findIndex((s) => s.id === currentStep);

  return (
    <header className="bg-[#0F2C33] text-[#F7F6F2] border-b border-[#1E434C] no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center gap-3.5">
          {/* Stylized Eye Mark inspired by Vision deck cover */}
          <svg
            width="42"
            height="28"
            viewBox="0 0 64 40"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            aria-hidden="true"
            className="shrink-0"
          >
            <path
              d="M16 7C25 2 39 2 48 7"
              stroke="#E5A952"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
            <path
              d="M4 20C13 9 23 5 32 5C41 5 51 9 60 20C51 31 41 35 32 35C23 35 13 31 4 20Z"
              fill="#F7F6F2"
            />
            <circle cx="32" cy="20" r="10.5" fill="#467C82" />
            <circle cx="32" cy="20" r="5" fill="#0F2C33" />
            <circle cx="36" cy="16" r="2.2" fill="#F7F6F2" />
            <path
              d="M18 33C28 38 42 36 52 28"
              stroke="#E5A952"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          </svg>

          <div>
            <div className="flex items-baseline gap-2.5">
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                Vision
              </h1>
              <span className="text-xs font-medium uppercase tracking-widest text-[#E5A952]">
                BriefReady
              </span>
            </div>
            <p className="text-xs text-[#B9CFD4]">
              Know what to build. Know what to ask.
            </p>
          </div>
        </div>

        {/* 5-step product workflow (Slide 5) */}
        <nav aria-label="Product workflow" className="flex flex-wrap items-center gap-1.5">
          {WORKFLOW_STEPS.map((step, idx) => {
            const isActive = idx === activeIdx;
            const isCompleted = idx < activeIdx;
            return (
              <span
                key={step.id}
                className={`px-2.5 py-1 rounded-full text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-[#E5A952] text-[#0F2C33] font-semibold'
                    : isCompleted
                      ? 'bg-[#1D4752] text-[#E6EEF0]'
                      : 'bg-[#163841] text-[#8FAEB6]'
                }`}
              >
                {step.label}
              </span>
            );
          })}
        </nav>

        <div className="flex items-center gap-3">
          <span
            className="inline-flex items-center gap-1.5 text-xs text-[#B9CFD4]"
            title="No accounts or backend database store your client messages. Drafts persist only in your browser."
          >
            <ShieldCheck className="w-3.5 h-3.5 text-[#E5A952]" />
            Local draft · No DB
          </span>

          {hasAnalysis && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-[#193F48] hover:bg-[#22515C] text-[#F7F6F2] border border-[#2C616E] transition-colors cursor-pointer"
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

