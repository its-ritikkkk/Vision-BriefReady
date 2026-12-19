import React, { useCallback, useEffect, useState } from 'react';
import Header from './components/Header.jsx';
import LandingPage from './components/LandingPage.jsx';
import RequestPanel from './components/RequestPanel.jsx';
import AuditPanel from './components/AuditPanel.jsx';
import PrintSummary from './components/PrintSummary.jsx';
import ClientClarifyPage from './components/ClientClarifyPage.jsx';
import {
  addAcceptanceChecklistItem,
  addDeliverableItem,
  analyzeProjectRequest,
  compareBriefVersions,
  createClarificationSession,
  expireClarificationSession,
  exportBriefMarkdown,
  exportBriefPdfBlob,
  fetchBriefVersion,
  fetchClarificationDashboard,
  fetchDocumentationWorkspace,
  generateDraftClarificationQuestions,
  generateProjectBrief,
  requestFollowUpClarification,
  restoreBriefVersion,
  reviewClarificationResponse,
  updateAcceptanceChecklistItem,
  updateDeliverableItem,
} from './utils/api.js';
import { SAMPLE_CONVERSATIONS, SAMPLE_REQUESTS } from './data/samples.js';
import {
  normalizeDeliverableItem,
  recomputePendingQuestionsClient,
  syncAnalysisWithDashboard,
} from './utils/syncAnalysis.js';

const STORAGE_KEY = 'vision_briefready_draft_v1';

function makeDefaultMessages() {
  return SAMPLE_CONVERSATIONS[0].messages.map((m, idx) => ({
    id: m.id || `msg-${idx + 1}`,
    timestamp: m.timestamp || `Message ${idx + 1}`,
    text: m.text,
  }));
}

function loadSavedDraft() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function getPublicClarifyTokenFromPath() {
  if (typeof window === 'undefined') return '';
  const match = window.location.pathname.match(/^\/clarify\/([A-Za-z0-9_-]+)\/?$/);
  return match ? match[1] : '';
}

export default function App() {
  const publicToken = React.useMemo(() => getPublicClarifyTokenFromPath(), []);
  if (publicToken) {
    return <ClientClarifyPage publicToken={publicToken} />;
  }

  return <OwnerWorkspace />;
}

function OwnerWorkspace() {
  const saved = React.useMemo(() => loadSavedDraft(), []);

  const [showLanding, setShowLanding] = useState(() => {
    if (saved && typeof saved.hasEnteredWorkspace === 'boolean') {
      return !saved.hasEnteredWorkspace;
    }
    return !(saved?.analysis || saved?.clarificationProjectId);
  });
  const [inputMode, setInputMode] = useState(saved?.inputMode === 'thread' ? 'thread' : 'single');
  const [requestText, setRequestText] = useState(
    saved?.requestText ?? SAMPLE_REQUESTS[0].text
  );
  const [messages, setMessages] = useState(
    Array.isArray(saved?.messages) && saved.messages.length > 0
      ? saved.messages
      : makeDefaultMessages()
  );
  const [analysis, setAnalysis] = useState(() => {
    if (!saved?.analysis) return null;
    const baseQuestions = saved.analysis.baseQuestions || saved.analysis.questions || [];
    const { questions, counts } = recomputePendingQuestionsClient({
      items: saved.analysis.items || [],
      questions: baseQuestions,
      approvedIds: saved.approvedIds || [],
      negations: saved.analysis.negations || [],
    });
    return {
      ...saved.analysis,
      baseQuestions,
      questions,
      metadata: { ...(saved.analysis.metadata || {}), counts },
    };
  });
  const [activeTab, setActiveTab] = useState(saved?.activeTab ?? 'audit');
  const [selectedItem, setSelectedItem] = useState(null);
  const [selectedEvidence, setSelectedEvidence] = useState(null);
  const [approvedIds, setApprovedIds] = useState(saved?.approvedIds ?? []);
  const [brief, setBrief] = useState(() => {
    if (!saved?.brief) return null;
    if (!saved.brief.projectSummary) return saved.brief;
    return {
      ...saved.brief,
      projectSummary: saved.brief.projectSummary.replace(
        /(\s*All identified requirements are confirmed or owner-approved\.?){2,}/gi,
        ' All identified requirements are confirmed or owner-approved.'
      ).trim(),
    };
  });
  const [checklist, setChecklist] = useState(() =>
    Array.isArray(saved?.checklist) ? saved.checklist.map(normalizeDeliverableItem) : []
  );
  const [reviewApproved, setReviewApproved] = useState(saved?.reviewApproved ?? false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState('');

  // Clarification session state (persisted alongside draft)
  const [clarificationProjectId, setClarificationProjectId] = useState(
    saved?.clarificationProjectId ?? ''
  );
  const [clarificationOwnerToken, setClarificationOwnerToken] = useState(
    saved?.clarificationOwnerToken ?? ''
  );
  const [clarificationPublicUrls, setClarificationPublicUrls] = useState(
    saved?.clarificationPublicUrls ?? {}
  );
  const [clarificationDashboard, setClarificationDashboard] = useState(null);
  const [clarificationLoading, setClarificationLoading] = useState(false);
  const [clarificationError, setClarificationError] = useState('');
  const [clarificationNotice, setClarificationNotice] = useState('');

  // Project documentation & version history state (shares projectId & ownerToken)
  const [docWorkspace, setDocWorkspace] = useState(null);
  const [docLoading, setDocLoading] = useState(false);
  const [docError, setDocError] = useState('');
  const [docNotice, setDocNotice] = useState('');

  // Persist draft in browser localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          hasEnteredWorkspace: !showLanding,
          inputMode,
          requestText,
          messages,
          analysis,
          activeTab,
          approvedIds,
          brief,
          checklist,
          reviewApproved,
          clarificationProjectId,
          clarificationOwnerToken,
          clarificationPublicUrls,
        })
      );
    } catch {
      // Ignore storage quota errors gracefully
    }
  }, [
    showLanding,
    inputMode,
    requestText,
    messages,
    analysis,
    activeTab,
    approvedIds,
    brief,
    checklist,
    reviewApproved,
    clarificationProjectId,
    clarificationOwnerToken,
    clarificationPublicUrls,
  ]);

  // Apply owner-approved clarifications into live analysis, questions, brief, and checklist
  const syncApprovedClarificationsToBrief = useCallback(
    (dashboard) => {
      if (!dashboard?.requirements) return;

      setAnalysis((prevAnalysis) => {
        if (!prevAnalysis) return prevAnalysis;
        const synced = syncAnalysisWithDashboard({
          analysis: prevAnalysis,
          brief: null,
          checklist: null,
          approvedIds,
          dashboard,
        });
        return synced.analysis;
      });

      setBrief((prevBrief) => {
        if (!prevBrief) return prevBrief;
        const synced = syncAnalysisWithDashboard({
          analysis: { items: [], questions: [], negations: [] },
          brief: prevBrief,
          checklist: [],
          approvedIds,
          dashboard,
        });
        return synced.brief;
      });

      setChecklist((prevChecklist) => {
        const synced = syncAnalysisWithDashboard({
          analysis: { items: [], questions: [], negations: [] },
          brief: null,
          checklist: prevChecklist,
          approvedIds,
          dashboard,
        });
        return synced.checklist;
      });
    },
    [approvedIds]
  );

  const refreshClarificationDashboard = useCallback(async () => {
    if (!clarificationProjectId || !clarificationOwnerToken) return;
    setClarificationLoading(true);
    setClarificationError('');
    try {
      const [dash, docs] = await Promise.all([
        fetchClarificationDashboard(clarificationProjectId, clarificationOwnerToken),
        fetchDocumentationWorkspace(clarificationProjectId, clarificationOwnerToken).catch(
          () => null
        ),
      ]);
      setClarificationDashboard(dash);
      if (docs) setDocWorkspace(docs);
      syncApprovedClarificationsToBrief(dash);
    } catch (err) {
      setClarificationError(err.message || 'Could not load clarification status.');
    } finally {
      setClarificationLoading(false);
    }
  }, [clarificationProjectId, clarificationOwnerToken, syncApprovedClarificationsToBrief]);

  useEffect(() => {
    if (!clarificationProjectId || !clarificationOwnerToken || showLanding) return;
    refreshClarificationDashboard();

    const timer = setInterval(() => {
      refreshClarificationDashboard();
    }, 15000);
    return () => clearInterval(timer);
  }, [clarificationProjectId, clarificationOwnerToken, showLanding, refreshClarificationDashboard]);

  const currentStep = isAnalyzing
    ? 'analyze'
    : !analysis
      ? 'paste'
      : reviewApproved
        ? 'export'
        : activeTab === 'questions' || activeTab === 'clarifications'
          ? 'clarify'
          : 'review';

  const handleAnalyze = async () => {
    if (isAnalyzing) return;
    setError('');
    setIsAnalyzing(true);
    setSelectedItem(null);
    setSelectedEvidence(null);

    try {
      const payload =
        inputMode === 'thread'
          ? {
              messages: messages.map((m, idx) => ({
                id: `MSG-${String(idx + 1).padStart(3, '0')}`,
                timestamp: m.timestamp?.trim() || `Message ${idx + 1}`,
                text: m.text,
              })),
            }
          : { requestText };

      const result = await analyzeProjectRequest(payload);
      setAnalysis({
        ...result,
        baseQuestions: result.questions || [],
      });
      setBrief(result.brief);
      setChecklist(result.checklist);
      setApprovedIds([]);
      setReviewApproved(false);
      setActiveTab('audit');
      setClarificationProjectId('');
      setClarificationOwnerToken('');
      setClarificationPublicUrls({});
      setClarificationDashboard(null);
      setClarificationNotice('');
      setClarificationError('');
      setDocWorkspace(null);
      setDocNotice('');
      setDocError('');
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
    setSelectedEvidence(null);
    setReviewApproved(false);
    setError('');
    setActiveTab('audit');
    setClarificationProjectId('');
    setClarificationOwnerToken('');
    setClarificationPublicUrls({});
    setClarificationDashboard(null);
    setClarificationNotice('');
    setClarificationError('');
    setDocWorkspace(null);
    setDocNotice('');
    setDocError('');
  };

  const handleTrySampleFromLanding = (sampleText) => {
    setInputMode('single');
    setRequestText(sampleText);
    handleReset();
    setShowLanding(false);
  };

  const handleAddMessage = () => {
    setMessages((prev) => [
      ...prev,
      {
        id: `msg-${Date.now()}-${prev.length + 1}`,
        timestamp: `Message ${prev.length + 1}`,
        text: '',
      },
    ]);
  };

  const handleUpdateMessage = (id, patch) => {
    setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  const handleDeleteMessage = (id) => {
    setMessages((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((m) => m.id !== id);
    });
  };

  const handleMoveMessage = (index, delta) => {
    setMessages((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const copy = prev.slice();
      const [moved] = copy.splice(index, 1);
      copy.splice(target, 0, moved);
      return copy;
    });
  };

  const handleLoadSampleConversation = (sampleMessages) => {
    setMessages(
      sampleMessages.map((m, idx) => ({
        id: `msg-${Date.now()}-${idx + 1}`,
        timestamp: m.timestamp || `Message ${idx + 1}`,
        text: m.text,
      }))
    );
    setError('');
  };

  const handleSelectItem = (item) => {
    setSelectedItem(item);
    if (item?.evidence?.length > 0) {
      setSelectedEvidence(item.evidence[item.evidence.length - 1]);
    } else if (item?.sourceMessageId) {
      setSelectedEvidence({ messageId: item.sourceMessageId, quoteSpan: item.quoteSpan });
    } else {
      setSelectedEvidence(null);
    }
  };

  const handleToggleApproveItem = (item) => {
    const alreadyApproved = approvedIds.includes(item.id);
    const nextApprovedIds = alreadyApproved
      ? approvedIds.filter((id) => id !== item.id)
      : [...approvedIds, item.id];

    setApprovedIds(nextApprovedIds);

    if (alreadyApproved) {
      setChecklist((prev) => prev.filter((c) => c.id !== `approved-${item.id}`));
    } else {
      setChecklist((prev) => [
        ...prev,
        {
          id: `approved-${item.id}`,
          text: item.title,
          dimension: item.dimension,
          sourceMessageId: item.sourceMessageId || '',
          sourceQuote: item.quote || '',
          status: 'Pending',
          checked: false,
        },
      ]);
    }

    setAnalysis((prev) => {
      if (!prev) return prev;
      const baseQuestions = prev.baseQuestions || prev.questions || [];
      const { questions, counts } = recomputePendingQuestionsClient({
        items: prev.items || [],
        questions: baseQuestions,
        approvedIds: nextApprovedIds,
        negations: prev.negations || [],
      });
      return {
        ...prev,
        baseQuestions,
        questions,
        metadata: { ...(prev.metadata || {}), counts },
      };
    });
  };

  const handleChangeBriefField = (key, value) => {
    setBrief((prev) => ({ ...prev, [key]: value }));
  };

  const handleToggleChecklist = (id) => {
    setChecklist((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const nextChecked = !item.checked;
        return {
          ...item,
          checked: nextChecked,
          status: nextChecked ? 'Completed' : 'Pending',
        };
      })
    );
  };

  const handleChangeChecklistStatus = (id, status) => {
    setChecklist((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status,
              checked: status === 'Completed',
            }
          : item
      )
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
        sourceQuote: 'Manually added by project owner',
        status: 'Pending',
        checked: false,
      },
    ]);
  };

  const handleRemoveChecklistItem = (id) => {
    setChecklist((prev) => prev.filter((item) => item.id !== id));
  };

  // ==================== IMPROVEMENT 2 HANDLERS ====================

  const handleGenerateDraftQuestions = async () => {
    setClarificationLoading(true);
    setClarificationError('');
    try {
      const res = await generateDraftClarificationQuestions(analysis);
      return res.questions || [];
    } finally {
      setClarificationLoading(false);
    }
  };

  const handleCreateClarificationSession = async ({
    projectName,
    projectDescription,
    welcomeMessage,
    expiresInDays,
    questions,
  }) => {
    setClarificationLoading(true);
    setClarificationError('');
    setClarificationNotice('');
    try {
      const res = await createClarificationSession(
        {
          projectId: clarificationProjectId || undefined,
          projectName,
          projectDescription,
          welcomeMessage,
          expiresInDays,
          requirements: analysis?.items || [],
          questions,
        },
        clarificationOwnerToken
      );

      const url = `${window.location.origin}/clarify/${res.publicToken}`;
      setClarificationProjectId(res.projectId);
      setClarificationOwnerToken(res.ownerToken);
      setClarificationPublicUrls((prev) => ({
        ...prev,
        [res.sessionId]: url,
      }));
      setClarificationDashboard(res.dashboard);
      setClarificationNotice('Secure client clarification link created and ready to share.');
    } catch (err) {
      setClarificationError(err.message || 'Could not create clarification link.');
      throw err;
    } finally {
      setClarificationLoading(false);
    }
  };

  const handleReviewClarificationResponse = async ({
    sessionId,
    responseId,
    decision,
    reason,
    approverName,
  }) => {
    setClarificationLoading(true);
    setClarificationError('');
    setClarificationNotice('');
    try {
      const updatedDashboard = await reviewClarificationResponse(
        sessionId,
        {
          projectId: clarificationProjectId,
          responseId,
          decision,
          reason,
          approverName,
        },
        clarificationOwnerToken
      );
      setClarificationDashboard(updatedDashboard);
      if (updatedDashboard.documentation) {
        setDocWorkspace(updatedDashboard.documentation);
      }
      if (decision === 'approve') {
        syncApprovedClarificationsToBrief(updatedDashboard);
        setClarificationNotice(
          'Response approved. Requirement marked Clarified, draft brief updated, and new brief version recorded.'
        );
      } else {
        setClarificationNotice('Response rejected. Original unresolved requirement kept unchanged.');
      }
    } catch (err) {
      setClarificationError(err.message || 'Failed to save review decision.');
    } finally {
      setClarificationLoading(false);
    }
  };

  const handleRequestFollowUpClarification = async ({
    sessionId,
    requirementId,
    question,
    priority,
    answerType,
    reason,
  }) => {
    setClarificationLoading(true);
    setClarificationError('');
    setClarificationNotice('');
    try {
      const updatedDashboard = await requestFollowUpClarification(
        sessionId,
        {
          projectId: clarificationProjectId,
          requirementId,
          question,
          priority,
          answerType,
          reason,
        },
        clarificationOwnerToken
      );
      setClarificationDashboard(updatedDashboard);
      setClarificationNotice('Follow-up question added to the same client clarification link.');
    } catch (err) {
      setClarificationError(err.message || 'Failed to send follow-up question.');
    } finally {
      setClarificationLoading(false);
    }
  };

  const handleExpireClarificationSession = async (sessionId) => {
    setClarificationLoading(true);
    setClarificationError('');
    try {
      const updatedDashboard = await expireClarificationSession(
        sessionId,
        clarificationProjectId,
        clarificationOwnerToken
      );
      setClarificationDashboard(updatedDashboard);
      setClarificationNotice('Clarification link expired.');
    } catch (err) {
      setClarificationError(err.message || 'Failed to expire link.');
    } finally {
      setClarificationLoading(false);
    }
  };

  // ==================== IMPROVEMENT 3 HANDLERS ====================

  const handleGenerateBrief = async ({ projectName, projectDescription, preferences }) => {
    setDocLoading(true);
    setDocError('');
    setDocNotice('');
    try {
      const res = await generateProjectBrief(
        {
          projectId: clarificationProjectId || undefined,
          projectName,
          projectDescription,
          analysis,
          preferences,
        },
        clarificationOwnerToken
      );
      setClarificationProjectId(res.projectId);
      setClarificationOwnerToken(res.ownerToken);
      setDocWorkspace(res.documentation);
      setDocNotice(
        res.versionCreated
          ? `Project brief ${res.currentVersion.versionLabel} generated and saved.`
          : `Brief matches latest version (${res.currentVersion.versionLabel}); no duplicate version created.`
      );
    } catch (err) {
      setDocError(err.message || 'Could not generate project brief.');
    } finally {
      setDocLoading(false);
    }
  };

  const handleExportPdf = async (versionNumber = null) => {
    if (!clarificationProjectId || !clarificationOwnerToken) return;
    setDocLoading(true);
    setDocError('');
    try {
      const { blob, filename } = await exportBriefPdfBlob(
        clarificationProjectId,
        clarificationOwnerToken,
        versionNumber
      );
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      setDocNotice(`Exported ${filename}`);
    } catch (err) {
      setDocError(err.message || 'PDF export failed.');
    } finally {
      setDocLoading(false);
    }
  };

  const handleExportMarkdown = async (versionNumber = null, download = true) => {
    if (!clarificationProjectId || !clarificationOwnerToken) return null;
    setDocLoading(true);
    setDocError('');
    try {
      const res = await exportBriefMarkdown(
        clarificationProjectId,
        clarificationOwnerToken,
        versionNumber
      );
      if (download && res?.markdown) {
        const blob = new Blob([res.markdown], { type: 'text/markdown;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = res.filename || 'vision-project-brief.md';
        a.click();
        URL.revokeObjectURL(url);
        setDocNotice(`Exported ${res.filename}`);
      }
      return res;
    } catch (err) {
      setDocError(err.message || 'Markdown export failed.');
      return null;
    } finally {
      setDocLoading(false);
    }
  };

  const handleViewVersion = async (versionNumber) => {
    if (!clarificationProjectId || !clarificationOwnerToken) return null;
    setDocLoading(true);
    setDocError('');
    try {
      return await fetchBriefVersion(
        clarificationProjectId,
        versionNumber,
        clarificationOwnerToken
      );
    } catch (err) {
      setDocError(err.message || 'Could not load version snapshot.');
      return null;
    } finally {
      setDocLoading(false);
    }
  };

  const handleCompareVersions = async (fromV, toV) => {
    if (!clarificationProjectId || !clarificationOwnerToken) return null;
    setDocLoading(true);
    setDocError('');
    try {
      return await compareBriefVersions(
        clarificationProjectId,
        fromV,
        toV,
        clarificationOwnerToken
      );
    } catch (err) {
      setDocError(err.message || 'Could not compare versions.');
      return null;
    } finally {
      setDocLoading(false);
    }
  };

  const handleRestoreVersion = async (versionNumber) => {
    if (!clarificationProjectId || !clarificationOwnerToken) return;
    setDocLoading(true);
    setDocError('');
    setDocNotice('');
    try {
      const res = await restoreBriefVersion(
        clarificationProjectId,
        versionNumber,
        clarificationOwnerToken
      );
      setDocWorkspace(res.documentation);
      setDocNotice(
        `Restored v${res.restoredFromVersion} as new version ${res.newVersion.versionLabel}.`
      );
      await refreshClarificationDashboard();
    } catch (err) {
      setDocError(err.message || 'Could not restore version.');
    } finally {
      setDocLoading(false);
    }
  };

  const handleUpdateDeliverable = async (deliverableId, patch) => {
    if (!clarificationProjectId || !clarificationOwnerToken) return;
    setDocLoading(true);
    setDocError('');
    try {
      const res = await updateDeliverableItem(
        clarificationProjectId,
        deliverableId,
        patch,
        clarificationOwnerToken
      );
      setDocWorkspace(res.documentation);
    } catch (err) {
      setDocError(err.message || 'Could not update deliverable.');
    } finally {
      setDocLoading(false);
    }
  };

  const handleAddDeliverable = async (payload) => {
    if (!clarificationProjectId || !clarificationOwnerToken) return;
    setDocLoading(true);
    setDocError('');
    try {
      const updated = await addDeliverableItem(
        clarificationProjectId,
        payload,
        clarificationOwnerToken
      );
      setDocWorkspace(updated);
    } catch (err) {
      setDocError(err.message || 'Could not add deliverable.');
    } finally {
      setDocLoading(false);
    }
  };

  const handleUpdateAcceptance = async (itemId, patch) => {
    if (!clarificationProjectId || !clarificationOwnerToken) return;
    setDocLoading(true);
    setDocError('');
    try {
      const res = await updateAcceptanceChecklistItem(
        clarificationProjectId,
        itemId,
        patch,
        clarificationOwnerToken
      );
      setDocWorkspace(res.documentation);
    } catch (err) {
      setDocError(err.message || 'Could not update acceptance item.');
    } finally {
      setDocLoading(false);
    }
  };

  const handleAddAcceptance = async (payload) => {
    if (!clarificationProjectId || !clarificationOwnerToken) return;
    setDocLoading(true);
    setDocError('');
    try {
      const updated = await addAcceptanceChecklistItem(
        clarificationProjectId,
        payload,
        clarificationOwnerToken
      );
      setDocWorkspace(updated);
    } catch (err) {
      setDocError(err.message || 'Could not add acceptance criterion.');
    } finally {
      setDocLoading(false);
    }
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
          <div className="lg:col-span-5 lg:sticky lg:top-20">
            <RequestPanel
              inputMode={inputMode}
              onChangeInputMode={(mode) => {
                setInputMode(mode);
                setError('');
              }}
              requestText={requestText}
              onChangeText={setRequestText}
              messages={messages}
              onAddMessage={handleAddMessage}
              onUpdateMessage={handleUpdateMessage}
              onDeleteMessage={handleDeleteMessage}
              onMoveMessage={handleMoveMessage}
              onLoadSampleConversation={handleLoadSampleConversation}
              onAnalyze={handleAnalyze}
              isAnalyzing={isAnalyzing}
              analysis={analysis}
              selectedItem={selectedItem}
              selectedEvidence={selectedEvidence}
              error={error}
            />
          </div>

          <div className="lg:col-span-7">
            <AuditPanel
              analysis={analysis}
              activeTab={activeTab}
              onTabChange={setActiveTab}
              selectedItemId={selectedItem?.id ?? null}
              onSelectItem={handleSelectItem}
              onSelectEvidence={setSelectedEvidence}
              approvedIds={approvedIds}
              onToggleApproveItem={handleToggleApproveItem}
              brief={brief}
              onChangeBriefField={handleChangeBriefField}
              checklist={checklist}
              onToggleChecklist={handleToggleChecklist}
              onChangeChecklistStatus={handleChangeChecklistStatus}
              onUpdateChecklistText={handleUpdateChecklistText}
              onAddChecklistItem={handleAddChecklistItem}
              onRemoveChecklistItem={handleRemoveChecklistItem}
              reviewApproved={reviewApproved}
              onToggleReviewApproved={setReviewApproved}
              clarificationState={{
                projectId: clarificationProjectId,
                dashboard: clarificationDashboard,
                publicUrls: clarificationPublicUrls,
                isLoading: clarificationLoading,
                error: clarificationError,
                notice: clarificationNotice,
              }}
              onGenerateDraftQuestions={handleGenerateDraftQuestions}
              onCreateClarificationSession={handleCreateClarificationSession}
              onRefreshClarificationDashboard={refreshClarificationDashboard}
              onReviewClarificationResponse={handleReviewClarificationResponse}
              onRequestFollowUpClarification={handleRequestFollowUpClarification}
              onExpireClarificationSession={handleExpireClarificationSession}
              docState={{
                workspace: docWorkspace,
                isLoading: docLoading,
                error: docError,
                notice: docNotice,
              }}
              onGenerateBrief={handleGenerateBrief}
              onExportPdf={handleExportPdf}
              onExportMarkdown={handleExportMarkdown}
              onViewVersion={handleViewVersion}
              onCompareVersions={handleCompareVersions}
              onRestoreVersion={handleRestoreVersion}
              onUpdateDeliverable={handleUpdateDeliverable}
              onAddDeliverable={handleAddDeliverable}
              onUpdateAcceptance={handleUpdateAcceptance}
              onAddAcceptance={handleAddAcceptance}
            />
          </div>
        </div>
      </main>

      <PrintSummary
        analysis={analysis}
        brief={brief}
        checklist={checklist}
        approvedIds={approvedIds}
        docWorkspace={docWorkspace}
      />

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
