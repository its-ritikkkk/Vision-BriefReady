const DIMENSIONS = ['scope', 'features', 'timeline', 'budget', 'technology', 'assets'];
const PRIORITIES = ['blocker', 'important', 'polish'];
const NON_BLOCKING_HISTORY_TYPES = new Set(['superseded', 'deferred', 'cancelled']);

const DIMENSION_DEFAULT_QUESTIONS = {
  scope: {
    priority: 'blocker',
    question: 'Which exact pages or deliverables must be included in the initial scope?',
    reason: 'Page count and core deliverables are not explicitly defined.',
  },
  features: {
    priority: 'blocker',
    question: 'Which core interactive features (e.g., forms, payments, accounts, CMS) are required at launch?',
    reason: 'Functional requirements are not settled.',
  },
  timeline: {
    priority: 'blocker',
    question: 'What is the exact target launch date, and are there any fixed milestone deadlines?',
    reason: 'No concrete delivery date is confirmed.',
  },
  budget: {
    priority: 'blocker',
    question: 'What is the approved budget range or pricing model for this project?',
    reason: 'Budget expectations are missing.',
  },
  technology: {
    priority: 'important',
    question: 'Do you have a preferred platform, tech stack, domain, or hosting environment?',
    reason: 'Technical and hosting preferences are not specified.',
  },
  assets: {
    priority: 'important',
    question: 'Who will provide the written copy, product photos, logo, and brand guidelines—and when will they be ready?',
    reason: 'Content and asset ownership is unconfirmed.',
  },
};

const DIMENSION_TO_BRIEF_KEY = {
  scope: 'confirmedScope',
  features: 'confirmedFeatures',
  timeline: 'timeline',
  budget: 'budget',
  technology: 'technology',
  assets: 'contentAndAssets',
};

const QUESTION_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'your', 'will', 'have',
  'what', 'which', 'would', 'prefer', 'could', 'please', 'website', 'project',
  'system', 'application', 'users', 'customers', 'feature', 'features',
  'requirement', 'requirements', 'pending', 'decision', 'missing', 'unclear',
  'specified', 'needed', 'initial', 'release', 'support', 'details', 'exact',
  'target', 'approved', 'should', 'able', 'about', 'into', 'are', 'not',
  'yet', 'just', 'only', 'also', 'want', 'need', 'they', 'their', 'can',
]);

const TOPIC_CLUSTERS = [
  ['__topic_payment', ['payment', 'payments', 'gateway', 'gateways', 'razorpay', 'stripe', 'paypal', 'checkout', 'cod']],
  ['__topic_tracking', ['gps', 'track', 'tracking', 'live', 'delivery', 'location', 'map']],
  ['__topic_budget', ['budget', 'cost', 'pricing', 'price', 'spend', 'inr', 'usd', 'dollar', 'dollars']],
  ['__topic_timeline', ['timeline', 'deadline', 'launch', 'date', 'schedule', 'asap', 'milestone', 'milestones']],
  ['__topic_tech', ['hosting', 'host', 'platform', 'cms', 'wordpress', 'shopify', 'tech', 'stack', 'domain', 'server']],
  ['__topic_assets', ['asset', 'assets', 'copy', 'photo', 'photos', 'image', 'images', 'logo', 'brand', 'content', 'menu']],
  ['__topic_scope', ['page', 'pages', 'single', 'multi', 'scope', 'deliverable', 'deliverables']],
  ['__topic_design', ['modern', 'clean', 'nice', 'sleek', 'minimal', 'design', 'look', 'feel', 'style', 'reference', 'references']],
];

function extractTopicTokens(text) {
  const words = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/[\s-]+/)
    .filter((w) => w.length >= 3 && !QUESTION_STOPWORDS.has(w));
  const tokens = new Set(words);
  for (const [clusterToken, members] of TOPIC_CLUSTERS) {
    if (members.some((m) => tokens.has(m))) {
      tokens.add(clusterToken);
    }
  }
  return tokens;
}

function scoreQuestionItemMatch(qTokens, item) {
  const iTokens = extractTopicTokens(`${item.title || ''} ${item.detail || ''} ${item.quote || ''}`);
  let score = 0;
  for (const tok of qTokens) {
    if (iTokens.has(tok)) {
      score += tok.startsWith('__topic_') ? 5 : 2;
    }
  }
  return score;
}

function isResolvedItem(item, approvedSet) {
  return (
    item.status === 'confirmed' ||
    item.status === 'clarified' ||
    approvedSet.has(item.id)
  );
}

function isUnresolvedItem(item, approvedSet) {
  return (
    !isResolvedItem(item, approvedSet) &&
    !NON_BLOCKING_HISTORY_TYPES.has(item.changeType) &&
    (item.status === 'unclear' || item.status === 'missing')
  );
}

export function getSyncCounts(items = [], approvedIds = []) {
  const safeItems = Array.isArray(items) ? items : [];
  const approvedSet = new Set(Array.isArray(approvedIds) ? approvedIds : []);
  return {
    confirmed: safeItems.filter((i) => isResolvedItem(i, approvedSet)).length,
    clarified: safeItems.filter((i) => i.status === 'clarified').length,
    unclear: safeItems.filter((i) => i.status === 'unclear' && !approvedSet.has(i.id)).length,
    missing: safeItems.filter((i) => i.status === 'missing' && !approvedSet.has(i.id)).length,
    modified: safeItems.filter((i) => i.changeType === 'modified').length,
    contradictory: safeItems.filter((i) => i.changeType === 'contradictory').length,
    superseded: safeItems.filter((i) => NON_BLOCKING_HISTORY_TYPES.has(i.changeType)).length,
  };
}

function matchQuestionToRequirements(questionObj, items = []) {
  if (!questionObj || !Array.isArray(items) || items.length === 0) return [];
  const qTokens = extractTopicTokens(`${questionObj.question || ''} ${questionObj.reason || ''}`);
  const sameDim = items.filter((it) => it.dimension === questionObj.dimension);

  if (sameDim.length === 1) {
    return [sameDim[0].id];
  }

  const candidates = sameDim.length > 0 ? sameDim : items;
  const scored = candidates
    .map((item) => ({ item, score: scoreQuestionItemMatch(qTokens, item) }))
    .filter((entry) => entry.score > 0);

  if (scored.length === 0) return [];

  const maxScore = Math.max(...scored.map((s) => s.score));
  if (maxScore < 4) return [];

  const threshold = Math.max(4, maxScore * 0.6);
  return scored.filter((s) => s.score >= threshold).map((s) => s.item.id);
}

function buildQuestionForUnresolvedItem(item) {
  const dim = DIMENSIONS.includes(item.dimension) ? item.dimension : 'scope';
  if (item.changeType === 'contradictory') {
    return {
      priority: 'blocker',
      dimension: dim,
      question: `Could you clarify the conflicting instructions regarding ${String(item.title || 'this requirement').toLowerCase()}?`,
      reason: item.changeExplanation || item.detail || 'Conflicting instructions require clarification.',
      relatedRequirementIds: [item.id],
    };
  }

  const vagueMatch = String(item.title || '').match(/^Unclear wording:\s*"([^"]+)"/i);
  if (vagueMatch && dim === 'scope') {
    return {
      priority: 'polish',
      dimension: 'scope',
      question: `You mentioned "${vagueMatch[1]}"—do you have 2–3 reference websites whose look and feel you like?`,
      reason: item.detail || 'Clarifying subjective visual expectations helps avoid rework.',
      relatedRequirementIds: [item.id],
    };
  }

  if (dim === 'budget' || dim === 'timeline' || item.status === 'missing') {
    const fallback = DIMENSION_DEFAULT_QUESTIONS[dim] || DIMENSION_DEFAULT_QUESTIONS.scope;
    return {
      priority: fallback.priority,
      dimension: dim,
      question: fallback.question,
      reason: item.detail || fallback.reason,
      relatedRequirementIds: [item.id],
    };
  }

  const cleanTitle = String(item.title || 'this item')
    .replace(/^(?:Feature requested|Technology preference|Scope|Budget|Timeline|Content & assets):\s*/i, '')
    .trim();

  return {
    priority: dim === 'scope' || dim === 'features' ? 'important' : (DIMENSION_DEFAULT_QUESTIONS[dim]?.priority || 'important'),
    dimension: dim,
    question: `Could you clarify the specific decision needed for "${cleanTitle}" before finalizing scope?`,
    reason: item.detail || item.changeExplanation || 'Unresolved requirement awaiting client decision.',
    relatedRequirementIds: [item.id],
  };
}

export function recomputePendingQuestionsClient({
  items = [],
  questions = [],
  approvedIds = [],
  negations = [],
} = {}) {
  const safeItems = Array.isArray(items) ? items : [];
  const approvedSet = new Set(Array.isArray(approvedIds) ? approvedIds : []);
  const counts = getSyncCounts(safeItems, approvedIds);

  const unresolvedItems = safeItems.filter((i) => isUnresolvedItem(i, approvedSet));
  if (unresolvedItems.length === 0) {
    return { questions: [], counts };
  }

  const itemById = new Map(safeItems.map((i) => [i.id, i]));
  const unresolvedIds = new Set(unresolvedItems.map((i) => i.id));
  const kept = [];
  const seenText = new Set();

  const pushUnique = (qObj) => {
    const key = String(qObj.question || '').toLowerCase().trim();
    if (!key || seenText.has(key)) return;
    seenText.add(key);
    kept.push({
      id: qObj.id || `q-${kept.length + 1}`,
      priority: PRIORITIES.includes(qObj.priority) ? qObj.priority : 'important',
      dimension: DIMENSIONS.includes(qObj.dimension) ? qObj.dimension : 'scope',
      question: qObj.question,
      reason: qObj.reason || '',
      relatedRequirementIds: Array.isArray(qObj.relatedRequirementIds)
        ? [...new Set(qObj.relatedRequirementIds.filter((id) => unresolvedIds.has(id)))]
        : [],
    });
  };

  for (const q of Array.isArray(questions) ? questions : []) {
    if (!q?.question) continue;
    const asksAboutNegated = (Array.isArray(negations) ? negations : []).some((n) =>
      q.question.toLowerCase().includes(String(n.target || '').toLowerCase())
    );
    if (asksAboutNegated) continue;

    let linkedIds = Array.isArray(q.relatedRequirementIds)
      ? q.relatedRequirementIds.filter((id) => itemById.has(id))
      : [];

    if (linkedIds.length === 0) {
      linkedIds = matchQuestionToRequirements(q, safeItems);
    }

    if (linkedIds.length > 0) {
      const stillUnresolved = linkedIds.filter((id) => unresolvedIds.has(id));
      if (stillUnresolved.length === 0) continue;
      pushUnique({ ...q, relatedRequirementIds: stillUnresolved });
    } else {
      const dimUnresolved = unresolvedItems.filter((u) => u.dimension === q.dimension);
      if (dimUnresolved.length === 0) continue;
      pushUnique({
        ...q,
        relatedRequirementIds: dimUnresolved.length === 1 ? [dimUnresolved[0].id] : [],
      });
    }
  }

  for (const item of unresolvedItems) {
    const itemTokens = extractTopicTokens(`${item.title || ''} ${item.detail || ''} ${item.quote || ''}`);
    const dimItems = safeItems.filter((it) => it.dimension === item.dimension);

    const alreadyCovered = kept.some((q) => {
      if (q.relatedRequirementIds.includes(item.id)) return true;
      if (q.dimension === item.dimension && dimItems.length === 1) return true;
      if (q.dimension === item.dimension && item.changeType === 'contradictory' && q.priority === 'blocker') {
        return true;
      }
      if (q.dimension === item.dimension) {
        const qTokens = extractTopicTokens(`${q.question} ${q.reason}`);
        let overlap = 0;
        for (const t of qTokens) {
          if (itemTokens.has(t)) overlap += t.startsWith('__topic_') ? 5 : 2;
        }
        if (overlap >= 4) {
          q.relatedRequirementIds.push(item.id);
          return true;
        }
      }
      return false;
    });

    if (!alreadyCovered) {
      pushUnique(buildQuestionForUnresolvedItem(item));
    }
  }

  const priorityRank = { blocker: 0, important: 1, polish: 2 };
  kept.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

  return {
    questions: kept.slice(0, 8).map((q, idx) => ({ ...q, id: `q-${idx + 1}` })),
    counts,
  };
}

export function normalizeDeliverableItem(item) {
  if (!item) return item;
  if (item.status === 'Completed') {
    return { ...item, status: 'Completed', checked: true };
  }
  if (item.status === 'In Progress') {
    return { ...item, status: 'In Progress', checked: false };
  }
  if (item.status === 'Pending') {
    return { ...item, status: 'Pending', checked: false };
  }
  // Legacy items saved with auto-completed status ('confirmed'/'clarified'/'approved') reset cleanly to Pending
  return { ...item, status: 'Pending', checked: false };
}

export function deriveSuggestedAcceptanceChecklist(items = [], approvedIds = []) {
  const approvedSet = new Set(Array.isArray(approvedIds) ? approvedIds : []);
  const confirmed = (Array.isArray(items) ? items : []).filter(
    (it) => it.status === 'confirmed' || it.status === 'clarified' || approvedSet.has(it.id)
  );

  return confirmed.map((it, idx) => {
    const val = String(it.clarification?.answer || it.clarifiedValue || '').trim();
    const rawTitle = val
      ? cleanClarifiedRequirementTitleClient(it.title, it.dimension, val)
      : String(it.title || 'Requirement').trim();
    const primaryText = `${rawTitle} ${val}`.toLowerCase();
    const fullText = `${rawTitle} ${it.quote || ''} ${val}`.toLowerCase();

    const matchFeature = (text) => {
      if (/\b(?:gps|tracking|track order|order status|location|map)\b/.test(text)) {
        return {
          criterion: val
            ? `Order tracking delivers ${val} accurately for customer orders.`
            : `Order tracking updates display accurate order status transitions.`,
          verificationMethod: 'Test order tracking status updates and map/state visibility.',
        };
      }
      if (/\b(?:payment|gateway|razorpay|paypal|stripe|checkout|cod|cash on delivery)\b/.test(text)) {
        return {
          criterion: val
            ? `Online checkout and payment workflow supports ${val} accurately with confirmation.`
            : `Payment workflow (${rawTitle}) processes transactions reliably.`,
          verificationMethod: 'Run end-to-end payment gateway sandbox and error-handling tests.',
        };
      }
      if (/\b(?:cart|order confirmation|place order)\b/.test(text)) {
        return {
          criterion: 'Customers can manage cart items, submit orders, and receive confirmation.',
          verificationMethod: 'Execute end-to-end cart and order confirmation QA tests.',
        };
      }
      if (/\b(?:search|filter|browse|menu|catalog)\b/.test(text)) {
        return {
          criterion: 'Users can browse, search, and filter records accurately with relevant results.',
          verificationMethod: 'Verify search queries, filters, and empty/edge-case result states.',
        };
      }
      if (/\b(?:register|registration|log ?in|auth|authentication|account)\b/.test(text)) {
        return {
          criterion: 'Users can successfully register, log in, and maintain authenticated sessions.',
          verificationMethod: 'Test registration, login validation, and session flows.',
        };
      }
      return null;
    };

    let criterion = val
      ? `${rawTitle} works as specified and meets owner-approved clarification.`
      : `${rawTitle} is implemented according to the confirmed project brief.`;
    let verificationMethod = 'Functional QA review and owner acceptance sign-off.';

    if (it.dimension === 'technology') {
      criterion = val
        ? `Application stack and deployment conform to approved architecture: ${val}.`
        : `Implementation conforms to specified technology requirement (${rawTitle}).`;
      verificationMethod = 'Verify repository stack, dependencies, and hosting setup.';
    } else if (it.dimension === 'budget') {
      criterion = val
        ? `Delivered scope stays within approved budget (${val}).`
        : `Delivered scope aligns with confirmed budget (${rawTitle}).`;
      verificationMethod = 'Milestone billing and commercial scope sign-off.';
    } else if (it.dimension === 'timeline') {
      criterion = val
        ? `Production release completes on or before target delivery date (${val}).`
        : `Project milestones complete within confirmed delivery timeline (${rawTitle}).`;
      verificationMethod = 'Schedule milestone review and launch sign-off.';
    } else {
      const matched = matchFeature(primaryText) || matchFeature(fullText);
      if (matched) {
        criterion = matched.criterion;
        verificationMethod = matched.verificationMethod;
      }
    }

    return {
      id: `acc-local-${it.id || idx + 1}`,
      requirementCode: it.id || `REQ-${String(idx + 1).padStart(3, '0')}`,
      criterion,
      verificationMethod,
      status: 'Pending',
    };
  });
}

function cleanClarifiedRequirementTitleClient(title, dimension, clarifiedValue) {
  const cleaned = String(title || '')
    .replace(/^(?:Missing|Undecided|Unresolved)\s*:\s*/i, '')
    .replace(/\b(?:selection\s+)?undecided\b/gi, '')
    .replace(/\bmethod\s+undecided\b/gi, '')
    .replace(/\bnot\s+specified\b/gi, '')
    .replace(/\bpending\s+decision\b/gi, '')
    .replace(/\(\s*(?:live\s+gps|basic\s+status|undecided|unclear)[^)]*\)/gi, '')
    .replace(/^Unclear wording:\s*"([^"]+)"/i, '$1 expectation')
    .replace(/\s{2,}/g, ' ')
    .replace(/^[:\-–—\s]+|[:\-–—\s]+$/g, '')
    .trim();
  const label = cleaned || dimension || 'Requirement';
  return `${label}: ${clarifiedValue}`;
}

function buildSynthesizedSummaryClient(requirements = [], baseSummary = '') {
  const leadSentences = [
    ...new Set(
      String(baseSummary || '')
        .split(/(?<=[.!?])\s+/)
        .map((s) =>
          s
            .replace(/\(\s*(?:gateway\s+)?(?:undecided|unsure|pending|unclear|tbd|not\s+decided)[^)]*\)/gi, '')
            .replace(/,\s*(?:but|though)\s+I\s+haven'?t\s+decided[^.!?]*/gi, '')
            .replace(/All identified requirements are confirmed or owner-approved\.?/gi, '')
            .replace(/\s+([.,;!?])/g, '$1')
            .replace(/\s{2,}/g, ' ')
            .trim()
        )
        .filter(
          (s) =>
            s.length > 0 &&
            !/\b(?:are\s+currently\s+undecided|not\s+specified|is\s+missing|pending\s+decision|require\s+confirmation|to\s+be\s+confirmed|unclear\s+wording)\b/i.test(
              s
            ) &&
            !/^(?:Approved\s+decisions|Pending\s+confirmation)\s*:/i.test(s) &&
            !/^All identified requirements are confirmed or owner-approved\.?$/i.test(s)
        )
    ),
  ];

  const clarified = requirements.filter(
    (r) =>
      (r.currentStatus === 'clarified' || r.status === 'clarified') &&
      (r.clarifiedValue || r.clarification?.answer)
  );
  const unresolved = requirements.filter(
    (r) => (r.currentStatus || r.status) === 'unclear' || (r.currentStatus || r.status) === 'missing'
  );

  if (clarified.length === 0 && unresolved.length === 0) {
    return leadSentences.slice(0, 2).join(' ') || baseSummary;
  }

  const cleanEnd = (txt) => String(txt || '').replace(/\.+$/, '').trim();

  const parts = [];
  const lead = leadSentences.slice(0, 2).join(' ').trim();
  if (lead && !/^(?:It also includes|Also,|Additionally,|Furthermore,|Moreover,)\b/i.test(lead)) {
    parts.push(lead);
  }
  if (clarified.length > 0) {
    const labels = clarified.map((r) =>
      cleanEnd(
        cleanClarifiedRequirementTitleClient(
          r.title,
          r.dimension,
          r.clarifiedValue || r.clarification?.answer
        )
      )
    );
    parts.push(`Approved decisions: ${labels.join('; ')}.`);
  }
  if (unresolved.length > 0) {
    parts.push(
      `Pending confirmation (${unresolved.length}): ${unresolved.map((u) => cleanEnd(u.title)).join('; ')}.`
    );
  } else {
    parts.push('All identified requirements are confirmed or owner-approved.');
  }
  return parts.join(' ').replace(/\.{2,}/g, '.');
}

/**
 * Synchronizes analysis items, pending questions, counts, brief fields, and checklist
 * from the latest owner-approved clarifications dashboard and local manual approvals.
 */
export function syncAnalysisWithDashboard({
  analysis,
  brief,
  checklist = [],
  approvedIds = [],
  dashboard = null,
}) {
  if (!analysis) {
    return { analysis, brief, checklist };
  }

  const reqByCode = new Map(
    (dashboard?.requirements || []).map((r) => [r.requirementCode, r])
  );

  const updatedItems = (analysis.items || []).map((item) => {
    const match = reqByCode.get(item.id);
    if (!match) return item;

    const baselineStatus = item.originalStatus || match.originalStatus || item.status;
    if (match.currentStatus === 'clarified' && match.clarifiedValue) {
      return {
        ...item,
        status: 'clarified',
        originalStatus: baselineStatus,
        clarification: {
          answer: match.clarifiedValue,
          approvedBy: match.approvedBy || 'Project Owner',
          approvedAt: match.approvedAt,
        },
      };
    }

    // Preserve reverted state if a previous version was restored where requirement is no longer clarified
    if (item.status === 'clarified' && match.currentStatus !== 'clarified') {
      return {
        ...item,
        status: match.currentStatus || baselineStatus,
        clarification: undefined,
      };
    }

    return item;
  });

  const baseQuestions = analysis.baseQuestions || analysis.questions || [];
  const { questions, counts } = recomputePendingQuestionsClient({
    items: updatedItems,
    questions: baseQuestions,
    approvedIds,
    negations: analysis.negations || [],
  });

  const liveProjectSummary = buildSynthesizedSummaryClient(
    dashboard?.requirements || updatedItems,
    analysis.projectSummary || brief?.projectSummary || ''
  );

  const nextAnalysis = {
    ...analysis,
    projectSummary: liveProjectSummary || analysis.projectSummary,
    baseQuestions,
    items: updatedItems,
    requirements: updatedItems,
    questions,
    metadata: {
      ...(analysis.metadata || {}),
      counts,
    },
  };

  let nextBrief = brief ? { ...brief } : brief;
  if (nextBrief && dashboard?.requirements) {
    nextBrief.projectSummary = buildSynthesizedSummaryClient(
      dashboard.requirements,
      nextBrief.projectSummary || analysis.projectSummary || ''
    );
    // Clean stale Clarified (...) segments cleanly (even if answers contain semicolons!) and re-apply
    for (const key of Object.values(DIMENSION_TO_BRIEF_KEY)) {
      const cleaned = String(nextBrief[key] || '')
        .replace(/\s*;?\s*Clarified\s*\([^)]+\):[\s\S]*?\[Approved by [^\]]+\]/gi, '')
        .replace(/^[;\s]+|[;\s]+$/g, '')
        .trim();
      nextBrief[key] = cleaned || 'To be confirmed';
    }

    for (const req of dashboard.requirements) {
      if (req.currentStatus !== 'clarified' || !req.clarifiedValue) continue;
      const briefKey = DIMENSION_TO_BRIEF_KEY[req.dimension];
      if (!briefKey) continue;
      const snippet = `Clarified (${req.requirementCode}): ${req.clarifiedValue} [Approved by ${
        req.approvedBy || 'Project Owner'
      }]`;
      const current = String(nextBrief[briefKey] || '').trim();
      if (!current || current.toLowerCase() === 'to be confirmed') {
        nextBrief[briefKey] = snippet;
      } else if (!current.includes(snippet)) {
        nextBrief[briefKey] = `${current}; ${snippet}`;
      }
    }
  }

  let nextChecklist = Array.isArray(checklist) ? checklist.map(normalizeDeliverableItem) : [];
  if (dashboard?.requirements) {
    const activeClarifiedById = new Map();
    for (const req of dashboard.requirements) {
      if (
        req.currentStatus === 'clarified' &&
        req.clarifiedValue &&
        (req.dimension === 'scope' || req.dimension === 'features' || req.dimension === 'technology')
      ) {
        activeClarifiedById.set(`clarified-${req.requirementCode}`, req);
      }
    }

    // Remove clarified entries that are no longer clarified (e.g., after version restore)
    nextChecklist = nextChecklist.filter(
      (c) => !String(c.id).startsWith('clarified-') || activeClarifiedById.has(c.id)
    );

    for (const [delivId, req] of activeClarifiedById.entries()) {
      const label = cleanClarifiedRequirementTitleClient(req.title, req.dimension, req.clarifiedValue);
      const existingIdx = nextChecklist.findIndex((c) => c.id === delivId);
      if (existingIdx === -1) {
        // New deliverables always default to Pending (checked: false) until manually completed by owner
        nextChecklist.push({
          id: delivId,
          text: label,
          dimension: req.dimension,
          sourceMessageId: req.sourceMessageId || '',
          sourceQuote: `Client clarification approved by ${req.approvedBy || 'Project Owner'}`,
          status: 'Pending',
          checked: false,
        });
      } else {
        // Preserve owner's manual checked/status state when refreshing clarified label
        nextChecklist[existingIdx] = { ...nextChecklist[existingIdx], text: label };
      }
    }
  }

  return {
    analysis: nextAnalysis,
    brief: nextBrief,
    checklist: nextChecklist,
  };
}
