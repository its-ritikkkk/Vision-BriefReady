import React, { useEffect, useState } from 'react';
import Header from './components/Header.jsx';
import LandingPage from './components/LandingPage.jsx';
import RequestPanel from './components/RequestPanel.jsx';
import AuditPanel from './components/AuditPanel.jsx';
import PrintSummary from './components/PrintSummary.jsx';
import { analyzeProjectRequest } from './utils/api.js';
import { SAMPLE_REQUESTS } from './data/samples.js';

const STORAGE_KEY = 'vision_briefready_draft_v1';

function loadSavedDraft() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export default function App() {
  const saved = React.useMemo(() => loadSavedDraft(), []);

  // Show Landing Page first unless returning directly with an active analysis or user enters workspace
  const [showLanding, setShowLanding] = useState(true);
  const [requestText, setRequestText] = useState(
    saved?.requestText ?? SAMPLE_REQUESTS[0].text
  );
  const [analysis, setAnalysis] = useState(saved?.analysis ?? null);
  const [activeTab, setActiveTab] = useState(saved?.activeTab ?? 'audit');
  const [selectedItem, setSelectedItem] = useState(null);
  const [approvedIds, setApprovedIds] = useState(saved?.approvedIds ?? []);
  const [brief, setBrief] = useState(saved?.brief ?? null);
  const [checklist, setChecklist] = useState(saved?.checklist ?? []);
  const [reviewApproved, setReviewApproved] = useState(saved?.reviewApproved ?? false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState('');

  // Persist draft in browser localStorage (no backend DB)
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          requestText,
          analysis,
          activeTab,
          approvedIds,
          brief,
          checklist,
          reviewApproved,
        })
      );
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [requestText, analysis, activeTab, approvedIds, brief, checklist, reviewApproved]);

  const currentStep = isAnalyzing
    ? 'analyze'
    : !analysis
      ? 'paste'
      : reviewApproved
        ? 'export'
        : activeTab === 'questions'
          ? 'clarify'
          : 'review';

  const handleAnalyze = async () => {
    setError('');
    setIsAnalyzing(true);
    setSelectedItem(null);

    try {
      const result = await analyzeProjectRequest(requestText);
      setAnalysis(result);
      setBrief(result.brief);
      setChecklist(result.checklist);
      setApprovedIds([]);
      setReviewApproved(false);
      setActiveTab('audit');
    } catch (err) {
      setError(err.message || 'Could not analyze project request.');
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleReset = () => {
    setAnalysis(null);
    setBrief(null);
    setChecklist([]);
    setApprovedIds([]);
    setSelectedItem(null);
    setReviewApproved(false);
    setError('');
    setActiveTab('audit');
  };

  const handleTrySampleFromLanding = (sampleText) => {
    setRequestText(sampleText);
    handleReset();
    setShowLanding(false);
  };

  const handleToggleApproveItem = (item) => {
    const alreadyApproved = approvedIds.includes(item.id);

    if (alreadyApproved) {
      setApprovedIds((prev) => prev.filter((id) => id !== item.id));
      setChecklist((prev) => prev.filter((c) => c.id !== `approved-${item.id}`));
    } else {
      setApprovedIds((prev) => [...prev, item.id]);
      setChecklist((prev) => [
        ...prev,
        {
          id: `approved-${item.id}`,
          text: item.title,
          dimension: item.dimension,
          sourceQuote: item.quote || '',
          status: 'approved',
          checked: true,
        },
      ]);
    }
  };

  const handleChangeBriefField = (key, value) => {
    setBrief((prev) => ({ ...prev, [key]: value }));
  };

  const handleToggleChecklist = (id) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item))
    );
  };

  const handleUpdateChecklistText = (id, text) => {
    setChecklist((prev) =>
      prev.map((item) => (item.id === id ? { ...item, text } : item))
    );
  };

  const handleAddChecklistItem = (text) => {
    setChecklist((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}`,
        text,
        dimension: 'scope',
        sourceQuote: 'Manually confirmed during review',
        status: 'approved',
        checked: true,
      },
    ]);
  };

  const handleRemoveChecklistItem = (id) => {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  };

  if (showLanding) {
    return (
      <LandingPage
        hasSavedDraft={Boolean(analysis)}
        onEnterWorkspace={() => setShowLanding(false)}
        onTrySample={handleTrySampleFromLanding}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F8FAFC]">
      <Header
        currentStep={currentStep}
        hasAnalysis={Boolean(analysis)}
        onReset={handleReset}
        onBackHome={() => setShowLanding(true)}
        onSelectWorkflowTab={setActiveTab}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 no-print">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-6">
            <RequestPanel
              requestText={requestText}
              onChangeText={setRequestText}
              onAnalyze={handleAnalyze}
              isAnalyzing={isAnalyzing}
              analysis={analysis}
              selectedItem={selectedItem}
              error={error}
            />
          </div>

          <div className="lg:col-span-7">
            <AuditPanel
              analysis={analysis}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              selectedItemId={selectedItem?.id ?? null}
              onSelectItem={setSelectedItem}
              approvedIds={approvedIds}
              onToggleApproveItem={handleToggleApproveItem}
              brief={brief}
              onChangeBriefField={handleChangeBriefField}
              checklist={checklist}
              onToggleChecklist={handleToggleChecklist}
              onUpdateChecklistText={handleUpdateChecklistText}
              onAddChecklistItem={handleAddChecklistItem}
              onRemoveChecklistItem={handleRemoveChecklistItem}
              reviewApproved={reviewApproved}
              onToggleReviewApproved={setReviewApproved}
            />
          </div>
        </div>
      </main>

      <PrintSummary analysis={analysis} brief={brief} checklist={checklist} />

      <footer className="border-t border-[#E2E8F0] bg-white py-3 px-4 sm:px-6 text-xs text-[#64748B] no-print">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>
            <strong className="text-[#0F172A]">Vision · BriefReady</strong> · Team NOT SOMEONE
            IMPORTANT · IIT (ISM) Dhanbad
          </span>
          <span>
            No automatic client messages. Missing details stay “To be confirmed” until reviewed.
          </span>
        </div>
      </footer>
    </div>
  );
}
