import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  FileCheck2,
  HelpCircle,
  Layers,
  Lock,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import VisionEyeMark from './VisionEyeMark.jsx';
import { DIMENSION_LABELS, SAMPLE_REQUESTS } from '../data/samples.js';

const PREVIEW_HIGHLIGHTS = {
  confirmed: {
    label: 'Confirmed',
    badgeClass: 'bg-[#ECFDF5] text-[#047857] border-[#A7F3D0]',
    summary: 'Website for a store',
    detail: 'Backed by exact phrase in client message',
  },
  unclear: {
    label: 'Unclear',
    badgeClass: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    summary: '“modern”; “next month”',
    detail: 'Flagged as subjective style & relative date',
  },
  missing: {
    label: 'Missing',
    badgeClass: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    summary: 'Budget, pages, payment needs',
    detail: 'Kept as "To be confirmed" until answered',
  },
};

export default function LandingPage({ onEnterWorkspace, onTrySample, hasSavedDraft }) {
  const [previewFocus, setPreviewFocus] = useState('confirmed');

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] text-[#0F172A]">
      {/* Top Navbar */}
      <header className="bg-white/90 text-[#0F172A] border-b border-[#E2E8F0] sticky top-0 z-30 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-1.5 rounded-xl bg-[#0B1F3A] shadow-xs">
              <VisionEyeMark size={34} />
            </div>
            <div className="flex items-baseline gap-2">
              <span className="font-display text-2xl font-bold tracking-tight text-[#0B1F3A]">
                Vision
              </span>
              <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#2563EB]">
                BriefReady
              </span>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-sm font-medium text-[#475569]">
            <a href="#approach" className="hover:text-[#2563EB] transition-colors">
              How It Works
            </a>
            <a href="#dimensions" className="hover:text-[#2563EB] transition-colors">
              6 Dimensions
            </a>
            <a href="#workflow" className="hover:text-[#2563EB] transition-colors">
              Workflow
            </a>
            <a href="#trust" className="hover:text-[#2563EB] transition-colors">
              Responsible Design
            </a>
          </nav>

          <button
            type="button"
            onClick={() => onEnterWorkspace()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs sm:text-sm font-semibold shadow-sm shadow-[#2563EB]/20 transition-all cursor-pointer"
          >
            {hasSavedDraft ? 'Resume Workspace' : 'Open Workspace'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#0B1F3A] via-[#102A4C] to-[#163B6B] text-white pt-16 pb-20 sm:pt-20 sm:pb-24">
        {/* Subtle architectural dot pattern + ambient blue glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage: 'radial-gradient(#93C5FD 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 right-0 w-[540px] h-[540px] rounded-full bg-[#3B82F6]/20 blur-3xl"
        />

        <div className="relative max-w-7xl mx-auto px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Copy */}
          <div className="lg:col-span-6 flex flex-col gap-6 animate-fade-up">
            <div className="inline-flex items-center gap-2 self-start px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-medium text-[#DBEAFE] backdrop-blur-xs">
              <Sparkles className="w-3.5 h-3.5 text-[#60A5FA]" />
              Evidence-backed requirement audit · Zero silent assumptions
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-bold leading-[1.06] tracking-tight text-white">
              Know what to build.
              <br />
              <span className="text-[#93C5FD]">Know what to ask.</span>
            </h1>

            <p className="text-base sm:text-lg text-[#CBD5E1] leading-relaxed max-w-xl">
              Turn messy client emails and chat requests into an auditable, editable project
              brief—separating{' '}
              <strong className="text-white font-semibold">confirmed requirements</strong> from{' '}
              <strong className="text-white font-semibold">unclear wording</strong> and{' '}
              <strong className="text-white font-semibold">missing decisions</strong> before work
              begins.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={() => onEnterWorkspace()}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold shadow-lg shadow-black/25 transition-all cursor-pointer"
              >
                {hasSavedDraft ? 'Continue Your Draft' : 'Launch Brief Workspace'}
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onTrySample(SAMPLE_REQUESTS[0].text)}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 text-white border border-white/20 text-sm font-semibold transition-all cursor-pointer"
              >
                <Eye className="w-4 h-4 text-[#93C5FD]" />
                Try Sample Request
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-[#BFDBFE]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#60A5FA]" />
                No account required
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#60A5FA]" />
                Exact quote check
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#60A5FA]" />
                Markdown & PDF export
              </span>
            </div>
          </div>

          {/* Right Interactive Product Preview */}
          <div className="lg:col-span-6 animate-fade-up">
            <div className="rounded-2xl bg-white text-[#0F172A] p-5 sm:p-6 shadow-2xl shadow-black/40 border border-white/20">
              <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-3 mb-4">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-[#2563EB]" />
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#1E40AF]">
                    Live Evidence Preview
                  </span>
                </div>
                <span className="text-[11px] text-[#64748B]">Click a finding to trace</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-6 rounded-xl bg-[#EFF6FF] border border-[#BFDBFE] p-4 flex flex-col justify-between">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[#1E40AF] mb-2">
                      Original Request
                    </div>
                    <p className="font-display text-lg leading-relaxed text-[#0F172A]">
                      Need a{' '}
                      <span
                        className={`px-1 rounded transition-colors ${
                          previewFocus === 'unclear'
                            ? 'bg-[#FDE68A]/75 font-semibold underline decoration-[#B45309] decoration-2'
                            : ''
                        }`}
                      >
                        modern
                      </span>{' '}
                      <span
                        className={`px-1 rounded transition-colors ${
                          previewFocus === 'confirmed'
                            ? 'bg-[#BFDBFE] font-semibold underline decoration-[#1D4ED8] decoration-2'
                            : ''
                        }`}
                      >
                        website for my store
                      </span>{' '}
                      <span
                        className={`px-1 rounded transition-colors ${
                          previewFocus === 'unclear'
                            ? 'bg-[#FDE68A]/75 font-semibold underline decoration-[#B45309] decoration-2'
                            : ''
                        }`}
                      >
                        by next month
                      </span>
                      .
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onTrySample(SAMPLE_REQUESTS[0].text)}
                    className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#1D4ED8] hover:text-[#1E3A8A] cursor-pointer"
                  >
                    Open this example in workspace
                    <ArrowRight className="w-3 h-3" />
                  </button>
                </div>

                <div className="sm:col-span-6 flex flex-col gap-2.5">
                  {Object.entries(PREVIEW_HIGHLIGHTS).map(([key, item]) => {
                    const active = previewFocus === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setPreviewFocus(key)}
                        className={`text-left rounded-xl p-3 border transition-all cursor-pointer ${
                          active
                            ? 'bg-white border-[#2563EB] shadow-sm ring-2 ring-[#2563EB]/20'
                            : 'bg-[#F8FAFC] border-[#E2E8F0] hover:bg-white'
                        }`}
                      >
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border mb-1 ${item.badgeClass}`}
                        >
                          {item.label}
                        </span>
                        <div className="text-sm font-bold text-[#0F172A]">{item.summary}</div>
                        <div className="text-[11px] text-[#64748B] mt-0.5">{item.detail}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3-Pillar Approach */}
      <section id="approach" className="py-16 sm:py-20 max-w-7xl mx-auto px-5 sm:px-8 w-full">
        <div className="max-w-2xl mb-10">
          <span className="text-xs font-bold uppercase tracking-widest text-[#2563EB]">
            The Approach
          </span>
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#0F172A] mt-1.5">
            A brief should never invent a commitment.
          </h2>
          <p className="text-sm sm:text-base text-[#475569] mt-2.5">
            Vision pairs structured Gemini extraction with deterministic verification rules and
            human review—so nothing unproven enters your scope.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[
            {
              num: '01',
              title: 'Evidence-First Audit',
              desc: 'Every confirmed or unclear item links to an exact verbatim quote in the client message. Absent or fabricated quotes are rejected by the backend.',
              icon: FileCheck2,
            },
            {
              num: '02',
              title: 'Six-Dimension Gap Rules',
              desc: 'Deterministic checks audit Scope, Features, Timeline, Budget, Technology, and Content/Assets—surfacing vague words, negations, and conflicts.',
              icon: Sparkles,
            },
            {
              num: '03',
              title: 'Prioritized Client Questions',
              desc: 'Blocker questions (scope, deadlines, budget) appear before important setup and visual polish questions—ready to copy for Email or Chat.',
              icon: HelpCircle,
            },
          ].map((pillar) => {
            const Icon = pillar.icon;
            return (
              <div
                key={pillar.num}
                className="rounded-2xl bg-white border border-[#E2E8F0] p-6 shadow-xs hover:shadow-md hover:border-[#93C5FD] transition-all flex flex-col gap-3"
              >
                <div className="flex items-center justify-between">
                  <span className="font-display text-2xl font-bold text-[#2563EB]">
                    {pillar.num}
                  </span>
                  <div className="w-9 h-9 rounded-lg bg-[#EFF6FF] flex items-center justify-center text-[#2563EB]">
                    <Icon className="w-4 h-4" />
                  </div>
                </div>
                <h3 className="text-lg font-bold text-[#0F172A]">{pillar.title}</h3>
                <p className="text-sm text-[#475569] leading-relaxed">{pillar.desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 6 Scoping Dimensions Strip */}
      <section id="dimensions" className="pb-16 max-w-7xl mx-auto px-5 sm:px-8 w-full">
        <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#2563EB]">
              <Layers className="w-4 h-4" />
              Six Audited Scoping Dimensions
            </div>
            <span className="text-xs text-[#64748B]">
              Every missing dimension stays marked “To be confirmed”
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {Object.entries(DIMENSION_LABELS).map(([key, label]) => (
              <div
                key={key}
                className="rounded-xl bg-[#F8FAFC] border border-[#E2E8F0] px-3.5 py-3 text-center"
              >
                <div className="text-xs font-bold text-[#0F172A]">{label}</div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 5-Step Workflow */}
      <section id="workflow" className="bg-[#EFF6FF]/75 border-y border-[#DBEAFE] py-16">
        <div className="max-w-7xl mx-auto px-5 sm:px-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <span className="text-xs font-bold uppercase tracking-widest text-[#2563EB]">
                Product Workflow
              </span>
              <h2 className="font-display text-3xl font-bold text-[#0F172A] mt-1">
                From raw message to reviewed brief.
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onEnterWorkspace()}
              className="inline-flex items-center gap-2 self-start px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold shadow-xs transition-colors cursor-pointer"
            >
              Try the Workflow Now
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {[
              { step: '01', title: 'Paste', desc: 'Drop in an email, chat request, or sample.' },
              { step: '02', title: 'Analyze', desc: 'AI extraction + exact quote & gap checks.' },
              { step: '03', title: 'Review', desc: 'Audit items, edit brief, approve checklist.' },
              { step: '04', title: 'Clarify', desc: 'Copy prioritized blocker questions for client.' },
              { step: '05', title: 'Export', desc: 'Download Markdown or print PDF after sign-off.' },
            ].map((item) => (
              <div
                key={item.step}
                className="rounded-xl bg-white border border-[#DBEAFE] p-4 flex flex-col gap-1.5 shadow-xs"
              >
                <span className="text-xs font-bold text-[#2563EB]">STEP {item.step}</span>
                <div className="font-display text-xl font-bold text-[#0F172A]">{item.title}</div>
                <p className="text-xs text-[#475569] leading-relaxed">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Audience & Responsible Design */}
      <section id="trust" className="py-16 max-w-7xl mx-auto px-5 sm:px-8 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
          <div className="rounded-2xl bg-white border border-[#E2E8F0] p-6 sm:p-7 shadow-xs">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#2563EB] mb-3">
              <Users className="w-4 h-4" />
              Built For Discovery Conversations
            </div>
            <h3 className="font-display text-2xl font-bold text-[#0F172A] mb-4">
              Before a contract or line of code begins.
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                {
                  who: 'Freelancers',
                  what: 'Clarify exact scope and timeline before quoting a fixed price.',
                },
                {
                  who: 'Small Agencies',
                  what: 'Create a reliable handoff from client-facing leads to developers.',
                },
                {
                  who: 'Student Teams',
                  what: 'Align on what is confirmed and what still needs client answers.',
                },
              ].map((u) => (
                <div key={u.who} className="rounded-xl bg-[#F8FAFC] p-3.5 border border-[#E2E8F0]">
                  <div className="text-sm font-bold text-[#0F172A] mb-1">{u.who}</div>
                  <p className="text-xs text-[#475569] leading-relaxed">{u.what}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-gradient-to-br from-[#0B1F3A] to-[#163B6B] text-white p-6 sm:p-7 flex flex-col justify-between gap-4 shadow-sm">
            <div>
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#93C5FD] mb-3">
                <ShieldCheck className="w-4 h-4" />
                Responsible Design
              </div>
              <h3 className="font-display text-2xl font-bold text-white mb-4">
                You stay in control of every word.
              </h3>
              <ul className="space-y-2.5 text-sm text-[#CBD5E1]">
                <li className="flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">Privacy:</strong> No user accounts or backend
                    database storing client messages; drafts stay in browser localStorage.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-[#60A5FA] shrink-0 mt-0.5" />
                  <span>
                    <strong className="text-white">Human Review Gate:</strong> No automatic
                    messages are sent to clients; exports require explicit review sign-off.
                  </span>
                </li>
              </ul>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => onEnterWorkspace()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#EFF6FF] text-[#0B1F3A] text-xs font-bold transition-colors cursor-pointer"
              >
                Open BriefReady Workspace
                <ArrowRight className="w-3.5 h-3.5 text-[#2563EB]" />
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="mt-auto border-t border-[#E2E8F0] bg-white py-5 px-5 sm:px-8 text-xs text-[#64748B]">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            <strong className="text-[#0F172A]">Vision · BriefReady</strong> — Team NOT SOMEONE
            IMPORTANT · IIT (ISM) Dhanbad (Divy Sharma, Rishaw raj, Ritik kumar)
          </span>
          <span>Know what to build. Know what to ask.</span>
        </div>
      </footer>
    </div>
  );
}
