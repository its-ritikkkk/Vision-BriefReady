import {
  DIMENSIONS,
  DIMENSION_LABELS,
  PRIORITIES,
  sanitizeExtractionPayload,
} from './schema.js';

const VAGUE_PATTERNS = [
  { regex: /\bmodern\b/i, dimension: 'scope', reason: 'Subjective visual style; clarify references or layout expectations.' },
  { regex: /\bsimple\b/i, dimension: 'scope', reason: 'Unclear scope boundary; define exact pages and user flows.' },
  { regex: /\bclean\b/i, dimension: 'scope', reason: 'Subjective aesthetic term; confirm design references.' },
  { regex: /\bnice\b/i, dimension: 'scope', reason: 'Subjective quality term without measurable criteria.' },
  { regex: /\bsleek\b/i, dimension: 'scope', reason: 'Subjective design term; ask for example sites.' },
  { regex: /\bminimal\b/i, dimension: 'scope', reason: 'Unclear whether minimal means fewer pages or visual style.' },
  { regex: /\basap\b/i, dimension: 'timeline', reason: 'No calendar deadline; specify exact launch date.' },
  { regex: /\bquickly\b/i, dimension: 'timeline', reason: 'Relative speed term; clarify target launch date.' },
  { regex: /\bfast\b/i, dimension: 'timeline', reason: 'Relative timeline/performance term; define exact target.' },
  { regex: /\bsoon\b/i, dimension: 'timeline', reason: 'No concrete date; confirm launch window.' },
  { regex: /\bnext month\b/i, dimension: 'timeline', reason: 'Relative timeframe without a fixed date or milestone schedule.' },
  { regex: /\bnext week\b/i, dimension: 'timeline', reason: 'Relative timeframe without an exact delivery day.' },
  { regex: /\bthis week\b/i, dimension: 'timeline', reason: 'Relative timeframe; confirm exact day and deliverable.' },
  { regex: /\baffordable\b|\bcheap\b|\breasonable\b/i, dimension: 'budget', reason: 'No numeric budget range specified.' },
  { regex: /\bbasic\b/i, dimension: 'features', reason: 'Unclear which specific features are included or excluded.' },
  { regex: /\buser[- ]friendly\b/i, dimension: 'features', reason: 'Subjective usability goal without concrete acceptance criteria.' },
  { regex: /\betc\.?\b|\band more\b/i, dimension: 'scope', reason: 'Open-ended list hides unstated deliverables.' },
];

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

const INACTIVE_CHANGE_TYPES = new Set([
  'superseded',
  'deferred',
  'cancelled',
  'contradictory',
]);

const NON_BLOCKING_HISTORY_TYPES = new Set([
  'superseded',
  'deferred',
  'cancelled',
]);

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
  const itemText = `${item.title || ''} ${item.detail || ''} ${item.quote || ''}`;
  const iTokens = extractTopicTokens(itemText);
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

export function matchQuestionToRequirements(questionObj, items = []) {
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

  if (scored.length === 0) {
    if (sameDim.length === 0 && items.length > 0) {
      return [];
    }
    return [];
  }

  const maxScore = Math.max(...scored.map((s) => s.score));
  if (maxScore < 4) return [];

  const threshold = Math.max(4, maxScore * 0.6);
  return scored
    .filter((s) => s.score >= threshold)
    .map((s) => s.item.id);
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
  if (vagueMatch) {
    const term = vagueMatch[1];
    if (dim === 'scope') {
      return {
        priority: 'polish',
        dimension: 'scope',
        question: `You mentioned "${term}"—do you have 2–3 reference websites whose look and feel you like?`,
        reason: item.detail || 'Clarifying subjective visual expectations helps avoid rework.',
        relatedRequirementIds: [item.id],
      };
    }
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

/**
 * Recomputes synchronized pending clarification questions and canonical requirement counts
 * from the latest requirements list, manually approved IDs, and active exclusions.
 */
export function recomputePendingQuestions({
  items = [],
  questions = [],
  approvedIds = [],
  negations = [],
} = {}) {
  const safeItems = Array.isArray(items) ? items : [];
  const approvedSet = new Set(Array.isArray(approvedIds) ? approvedIds : []);

  const counts = {
    confirmed: safeItems.filter((i) => isResolvedItem(i, approvedSet)).length,
    clarified: safeItems.filter((i) => i.status === 'clarified').length,
    unclear: safeItems.filter((i) => i.status === 'unclear' && !approvedSet.has(i.id)).length,
    missing: safeItems.filter((i) => i.status === 'missing' && !approvedSet.has(i.id)).length,
    modified: safeItems.filter((i) => i.changeType === 'modified').length,
    contradictory: safeItems.filter((i) => i.changeType === 'contradictory').length,
    superseded: safeItems.filter((i) => NON_BLOCKING_HISTORY_TYPES.has(i.changeType)).length,
  };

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
      if (stillUnresolved.length === 0) {
        continue;
      }
      pushUnique({ ...q, relatedRequirementIds: stillUnresolved });
    } else {
      const dimHasUnresolved = unresolvedItems.some((u) => u.dimension === q.dimension);
      if (!dimHasUnresolved) {
        continue;
      }
      const dimUnresolved = unresolvedItems.filter((u) => u.dimension === q.dimension);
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

  const finalQuestions = kept.slice(0, 8).map((q, idx) => ({
    ...q,
    id: `q-${idx + 1}`,
  }));

  return { questions: finalQuestions, counts };
}

function normalizeQuotes(str) {
  return str
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
}

function normalizeInput(input) {
  if (typeof input === 'string') {
    return {
      isConversation: false,
      messages: [
        {
          id: 'MSG-001',
          sequence: 1,
          timestamp: 'Message 1',
          text: input,
        },
      ],
      combinedText: input,
    };
  }

  const messages = Array.isArray(input?.messages) && input.messages.length > 0
    ? input.messages
    : [
        {
          id: 'MSG-001',
          sequence: 1,
          timestamp: 'Message 1',
          text: input?.requestText || '',
        },
      ];

  return {
    isConversation: input?.mode === 'conversation' || messages.length > 1,
    messages,
    combinedText: input?.requestText || messages.map((m) => m.text).join('\n\n'),
  };
}

/**
 * Verifies that `quote` exists verbatim (case-insensitive, smart-quote normalized)
 * inside `sourceText`. Returns exact original slice and character offsets.
 */
export function findQuoteInSource(sourceText, quote) {
  if (!sourceText || !quote || typeof quote !== 'string') {
    return { found: false, exactSlice: '', start: -1, end: -1 };
  }

  const trimmed = quote.trim();
  if (trimmed.length < 2) {
    return { found: false, exactSlice: '', start: -1, end: -1 };
  }

  const exactIdx = sourceText.indexOf(trimmed);
  if (exactIdx !== -1) {
    return {
      found: true,
      exactSlice: sourceText.slice(exactIdx, exactIdx + trimmed.length),
      start: exactIdx,
      end: exactIdx + trimmed.length,
    };
  }

  const normSource = normalizeQuotes(sourceText).toLowerCase();
  const normQuote = normalizeQuotes(trimmed).toLowerCase();
  const normIdx = normSource.indexOf(normQuote);
  if (normIdx !== -1) {
    return {
      found: true,
      exactSlice: sourceText.slice(normIdx, normIdx + trimmed.length),
      start: normIdx,
      end: normIdx + trimmed.length,
    };
  }

  return { found: false, exactSlice: '', start: -1, end: -1 };
}

export function detectVagueTerms(sourceText, messageId = 'MSG-001') {
  const found = [];
  const seen = new Set();

  for (const rule of VAGUE_PATTERNS) {
    const match = sourceText.match(rule.regex);
    if (match) {
      const term = match[0];
      const key = `${rule.dimension}:${term.toLowerCase()}`;
      if (!seen.has(key)) {
        seen.add(key);
        found.push({
          term,
          quote: term,
          messageId,
          dimension: rule.dimension,
          reason: rule.reason,
        });
      }
    }
  }
  return found;
}

export function detectNegations(sourceText, messageId = 'MSG-001') {
  const negations = [];
  const regex =
    /\b(?:no|not|without|don't need|do not need|don't want|do not want|no longer need|skip|exclude|cancel|drop|remove)\s+([a-z0-9][a-z0-9\s-]{1,35}?)(?=[.,;!?\n]|$|\band\b|\bbut\b)/gi;
  let m;
  while ((m = regex.exec(sourceText)) !== null) {
    const phrase = m[0].trim();
    const target = m[1].trim().toLowerCase();
    // Do not misclassify undecided deadline/scope statements ("has not been decided yet", "not sure") as excluded features
    if (
      /^(?:been\s+)?(?:decided|finalized|confirmed|determined|set|specified|chosen|agreed|fixed|settled|ready|clear|sure)\b/.test(
        target
      )
    ) {
      continue;
    }
    const prefix = sourceText.slice(Math.max(0, m.index - 35), m.index).toLowerCase();
    if (/\b(?:has|have|is|are)\s*$/.test(prefix) && /\b(?:decided|finalized|confirmed|set)\b/.test(target)) {
      continue;
    }
    if (target.length >= 2) {
      negations.push({ phrase, target, messageId });
    }
  }
  return negations;
}

export function detectConflicts(sourceText, messageId = 'MSG-001') {
  const conflicts = [];

  const singlePageMatch = sourceText.match(/\b(?:single[- ]page|one[- ]page|1[- ]page)\b/i);
  const multiPageMatch = sourceText.match(/\b(?:[2-9]|\d{2,})\s+pages\b|\bmulti[- ]page\b|\bseparate pages\b/i);
  if (singlePageMatch && multiPageMatch) {
    conflicts.push({
      dimension: 'scope',
      title: 'Conflicting page structure',
      detail: `Request mentions both "${singlePageMatch[0]}" and "${multiPageMatch[0]}".`,
      quote: singlePageMatch[0],
      messageId,
      question: `Should the site be a single-page layout ("${singlePageMatch[0]}") or have multiple pages ("${multiPageMatch[0]}")?`,
    });
  }

  const noBackendMatch = sourceText.match(/\b(?:no backend|static site|static website|html only)\b/i);
  const dynamicMatch = sourceText.match(/\b(?:user accounts?|login|sign[- ]?up|dashboard|database|admin panel)\b/i);
  if (noBackendMatch && dynamicMatch) {
    conflicts.push({
      dimension: 'technology',
      title: 'Conflicting architecture requirement',
      detail: `Request asks for "${noBackendMatch[0]}" alongside "${dynamicMatch[0]}", which typically requires server/database state.`,
      quote: dynamicMatch[0],
      messageId,
      question: `How should "${dynamicMatch[0]}" work if the project is meant to have "${noBackendMatch[0]}"?`,
    });
  }

  const budgetSentences = sourceText.split(/(?<=[.!?\n])\s+/);
  for (const s of budgetSentences) {
    if (/\b(?:fine|penalty|per\s+day|\/\s*day|daily)\b/i.test(s) && !/\bbudget\b/i.test(s)) continue;
    const budgetMatch = s.match(/(?:\$|usd\s*|₹|inr\s*|rs\.?\s*)(\d[\d,]*)/i);
    const complexMatch = sourceText.match(/\b(?:ios and android|mobile apps?|marketplace|e-?commerce with|custom crm|erp)\b/i);
    if (budgetMatch && complexMatch) {
      const rawNum = Number(budgetMatch[1].replace(/,/g, ''));
      const isUsdLow = budgetMatch[0].includes('$') || /usd/i.test(budgetMatch[0]);
      if ((isUsdLow && rawNum <= 600) || (!isUsdLow && rawNum <= 25000)) {
        conflicts.push({
          dimension: 'budget',
          title: 'Scope vs. budget mismatch',
          detail: `Stated budget "${budgetMatch[0]}" may conflict with "${complexMatch[0]}".`,
          quote: budgetMatch[0],
          messageId,
          question: `Given the "${budgetMatch[0]}" budget, should we narrow the initial scope from "${complexMatch[0]}" to an MVP?`,
        });
      }
      break;
    }
  }

  const asapMatch = sourceText.match(/\b(?:asap|this week|tomorrow)\b/i);
  const laterMatch = sourceText.match(/\b(?:next month|in \d+ months?|next quarter)\b/i);
  if (asapMatch && laterMatch) {
    conflicts.push({
      dimension: 'timeline',
      title: 'Conflicting timeline cues',
      detail: `Request cites both "${asapMatch[0]}" and "${laterMatch[0]}".`,
      quote: asapMatch[0],
      messageId,
      question: `Which timeline applies: "${asapMatch[0]}" (e.g., for a first draft) or "${laterMatch[0]}" (for full launch)?`,
    });
  }

  return conflicts;
}

function quoteContainsVagueTerm(quote, vagueTerms) {
  if (!quote) return null;
  const lower = quote.toLowerCase();
  for (const vt of vagueTerms) {
    if (lower.includes(vt.term.toLowerCase())) {
      return vt;
    }
  }
  return null;
}

function isTimelineConcrete(quote) {
  if (!quote) return false;
  return /\b(?:\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?|\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\d+\s+(?:days?|weeks?))\b/i.test(
    quote
  );
}

function extractSingleMessageItems(sourceText, messageId = 'MSG-001') {
  const items = [];
  const negations = detectNegations(sourceText, messageId);
  const sentences = sourceText
    .split(/(?<=[.!?\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const projectMatch = sourceText.match(
    /\b(?:a|an|the)?\s*(?:[a-z]+\s+){0,3}(?:management system|web application|web app|website|landing page|portfolio|store|e-?commerce (?:site|website|platform|store)|dashboard|mobile app|portal|platform)\b(?:\s+for\s+[^.,;\n]+)?/i
  );
  if (projectMatch) {
    items.push({
      key: `scope:${projectMatch[0].trim().toLowerCase().replace(/^(?:a|an|the)\s+/, '')}`,
      dimension: 'scope',
      status: 'confirmed',
      changeType: 'confirmed',
      title: `Core deliverable: ${projectMatch[0].trim()}`,
      detail: 'Explicitly requested project type.',
      quote: projectMatch[0].trim(),
      sourceMessageId: messageId,
      evidence: [{ messageId, quote: projectMatch[0].trim() }],
      negated: false,
    });
  }

  const pagesMatch = sourceText.match(
    /\b(\d+\s+pages?|home(?:\s*,\s*|\s+and\s+)about[^.,;\n]*|single[- ]page|one[- ]page)\b/i
  );
  if (pagesMatch) {
    items.push({
      key: `scope:pages:${pagesMatch[0].trim().toLowerCase()}`,
      dimension: 'scope',
      status: 'confirmed',
      changeType: 'confirmed',
      title: `Page structure: ${pagesMatch[0].trim()}`,
      detail: 'Page count or layout structure mentioned in request.',
      quote: pagesMatch[0].trim(),
      sourceMessageId: messageId,
      evidence: [{ messageId, quote: pagesMatch[0].trim() }],
      negated: false,
    });
  }

  for (const neg of negations) {
    items.push({
      key: `negation:${neg.target}`,
      dimension: 'features',
      status: 'confirmed',
      changeType: 'cancelled',
      title: `Explicitly excluded: ${neg.target}`,
      detail: 'Client explicitly stated this is not needed.',
      quote: neg.phrase,
      sourceMessageId: messageId,
      evidence: [{ messageId, quote: neg.phrase }],
      negated: true,
    });
  }

  const featureKeywords = [
    { key: 'cash on delivery', regex: /\bcash on delivery\b|\bcod\b/i, label: 'Cash on delivery' },
    { key: 'razorpay', regex: /\brazorpay\b/i, label: 'Razorpay payment integration' },
    { key: 'stripe', regex: /\bstripe\b/i, label: 'Stripe payment integration' },
    { key: 'online payments', regex: /\bonline payments?\b/i, label: 'Online payments' },
    { key: 'order tracking', regex: /\b(?:live )?(?:gps |order )?tracking\b/i, label: 'Order tracking' },
    { key: 'contact form', regex: /\bcontact form\b/i, label: 'Contact form' },
    { key: 'payment', regex: /\bpayment(?:s| gateway| integration)?\b/i, label: 'Payment processing' },
    { key: 'checkout', regex: /\bcheckout\b/i, label: 'Checkout' },
    { key: 'cart', regex: /\b(?:shopping )?cart\b/i, label: 'Shopping cart' },
    { key: 'booking', regex: /\bbooking(?: system| calendar)?\b/i, label: 'Booking system' },
    { key: 'login', regex: /\b(?:register|registration|sign[- ]?up|log ?in|authentication|user accounts?)\b/i, label: 'User registration & authentication' },
    { key: 'borrow return', regex: /\b(?:borrow(?:\s+or|\s+and)?\s+return\s+books?|borrow\s+books?|return\s+books?)\b/i, label: 'Book borrowing and return' },
    { key: 'book management', regex: /\b(?:manage\s+(?:books?|inventory|catalog|records)|track\s+issued\s+books?)\b/i, label: 'Librarian book & issued-record management' },
    { key: 'late fine calculation', regex: /\b(?:calculate\s+late\s+(?:return\s+)?fines?(?:\s+automatically)?|late\s+fine\s+of\s+(?:₹|rs\.?|inr|\$)\s*\d+[^.,;\n]*)\b/i, label: 'Automated late fine calculation' },
    { key: 'borrowing period', regex: /\b(?:borrowing|loan|hold(?:ing)?|collection)\s+period\s+(?:should\s+be|is|of)\s+\d+\s+(?:days?|weeks?)\b/i, label: 'Borrowing period policy' },
    { key: 'notifications', regex: /\b(?:receive\s+notifications?|notifications?|alerts?)\b/i, label: 'Reservation availability notifications' },
    { key: 'blog', regex: /\bblog\b/i, label: 'Blog' },
    { key: 'search', regex: /\bsearch(?:\s+[a-z]+)?\b/i, label: 'Search' },
    { key: 'dashboard', regex: /\bdashboard\b/i, label: 'Dashboard' },
    { key: 'catalog', regex: /\bproduct catalog\b|\bcatalog\b/i, label: 'Product catalog' },
    { key: 'admin panel', regex: /\badmin panel\b/i, label: 'Admin panel' },
    { key: 'seo', regex: /\bseo\b/i, label: 'SEO' },
    { key: 'analytics', regex: /\banalytics\b/i, label: 'Analytics' },
  ];

  const isOnlinePaymentCovered = /\b(?:razorpay|stripe|online payments?|cash on delivery)\b/i.test(sourceText);

  for (const fk of featureKeywords) {
    if (fk.key === 'payment' && isOnlinePaymentCovered) continue;
    const match = sourceText.match(fk.regex);
    if (!match) continue;
    const term = match[0];
    const isNegated = negations.some(
      (n) => n.target.includes(term.toLowerCase()) || term.toLowerCase().includes(n.target)
    );
    if (isNegated) continue;

    const sentence = sentences.find((s) => s.toLowerCase().includes(term.toLowerCase())) || term;
    const quote = sentence.length <= 140 ? sentence : term;
    const isUndecided = /\b(?:haven'?t decided|not decided|undecided|not sure whether|not sure if|to be decided|tbd)\b/i.test(
      sentence
    );
    items.push({
      key: `feature:${fk.key}`,
      dimension: 'features',
      status: isUndecided ? 'unclear' : 'confirmed',
      changeType: isUndecided ? 'unclear' : 'confirmed',
      title: isUndecided ? `Undecided: ${fk.label}` : `Feature requested: ${fk.label}`,
      detail: isUndecided
        ? 'Client mentioned uncertainty or undecided choice in this sentence.'
        : 'Mentioned in client request.',
      quote,
      sourceMessageId: messageId,
      evidence: [{ messageId, quote }],
      negated: false,
    });
  }

  const undecidedTimelineSentence = sentences.find((s) =>
    /\b(?:delivery\s+(?:deadline|date|timeline)|launch\s+date|target\s+date|project\s+deadline|deadline|timeline)\b[^.!?\n]*\b(?:not\s+(?:been\s+)?decided|undecided|not\s+finalized|not\s+set|to\s+be\s+decided|tbd|pending)\b/i.test(
      s
    )
  );

  let resolvedConcreteDate = null;
  if (!undecidedTimelineSentence) {
    const durationPattern =
      /\b(?:by\s+)?(?:\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?|\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,?\s*\d{4})?|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\d+\s+(?:days?|weeks?))\b/gi;
    for (const s of sentences) {
      const m = s.match(durationPattern);
      if (!m) continue;
      const isPolicyDurationSentence =
        /\b(?:borrowing|loan|hold(?:ing)?|collection|return|grace|trial|fine|late)\b/i.test(s) &&
        !/\b(?:launch|delivery|deadline|milestone|timeline|complete|go[- ]live)\b/i.test(s);
      if (isPolicyDurationSentence && /^\d+\s+(?:days?|weeks?)$/i.test(m[0].trim())) {
        continue;
      }
      resolvedConcreteDate = m[0].trim();
      break;
    }
  }

  if (undecidedTimelineSentence) {
    items.push({
      key: 'timeline:undecided',
      dimension: 'timeline',
      status: 'unclear',
      changeType: 'unclear',
      title: 'Delivery deadline not decided yet',
      detail: 'Client explicitly noted that the delivery deadline has not been decided yet.',
      quote: undecidedTimelineSentence,
      sourceMessageId: messageId,
      evidence: [{ messageId, quote: undecidedTimelineSentence }],
      negated: false,
    });
  } else if (resolvedConcreteDate) {
    items.push({
      key: `timeline:date`,
      dimension: 'timeline',
      status: 'confirmed',
      changeType: 'confirmed',
      title: `Target timeline: ${resolvedConcreteDate}`,
      detail: 'Explicit timeframe stated in request.',
      quote: resolvedConcreteDate,
      sourceMessageId: messageId,
      evidence: [{ messageId, quote: resolvedConcreteDate }],
      negated: false,
    });
  } else {
    const vagueTimeMatch = sourceText.match(/\b(?:by\s+)?(?:next month|next week|this week|asap|quickly|soon)\b/i);
    if (vagueTimeMatch) {
      items.push({
        key: `timeline:vague`,
        dimension: 'timeline',
        status: 'unclear',
        changeType: 'unclear',
        title: `Vague timeline: "${vagueTimeMatch[0].trim()}"`,
        detail: 'Relative or urgency phrase without a concrete calendar date.',
        quote: vagueTimeMatch[0].trim(),
        sourceMessageId: messageId,
        evidence: [{ messageId, quote: vagueTimeMatch[0].trim() }],
        negated: false,
      });
    }
  }

  const currencyRegex =
    /(?:budget(?:\s+(?:is|of|around|approx(?:imately)?))?\s*)?(?:[$₹€£]|usd\s*|inr\s*|rs\.?\s*)\s*\d[\d,]*(?:\s*-\s*(?:[$₹€£]|usd\s*|inr\s*|rs\.?\s*)?\s*\d[\d,]*)?/gi;
  let bestBudgetQuote = null;
  for (const s of sentences) {
    const matches = [...s.matchAll(currencyRegex)];
    for (const cm of matches) {
      const candidate = cm[0].trim();
      const tail = s.slice(cm.index + cm[0].length, cm.index + cm[0].length + 20);
      const isPerUnitFine =
        /^\s*(?:per\s+day|a\s+day|\/\s*day|daily|per\s+hour|\/\s*hr|per\s+week|\/\s*week)/i.test(tail) ||
        (/\b(?:fine|penalty|fee)\b/i.test(s) && !/\bbudget\b/i.test(s));
      if (isPerUnitFine) continue;
      if (!bestBudgetQuote || /\bbudget\b/i.test(s)) {
        bestBudgetQuote = candidate;
        if (/\bbudget\b/i.test(s)) break;
      }
    }
    if (bestBudgetQuote && /\bbudget\b/i.test(s)) break;
  }

  if (bestBudgetQuote) {
    const cleanBudgetValue =
      bestBudgetQuote.replace(/^(?:budget|price|cost)\s*(?:is|of|:)?\s*/i, '').trim() ||
      bestBudgetQuote;
    items.push({
      key: 'budget:amount',
      dimension: 'budget',
      status: 'confirmed',
      changeType: 'confirmed',
      title: `Stated budget: ${cleanBudgetValue}`,
      detail: 'Budget figure provided in request.',
      quote: bestBudgetQuote,
      sourceMessageId: messageId,
      evidence: [{ messageId, quote: bestBudgetQuote }],
      negated: false,
    });
  }

  const techRegex =
    /\b(?:react(?:\.?js)?|next\.?js|spring\s*boot|postgresql|postgres|mysql|mongodb|express(?:\.?js)?|node\.?js|angular|vue(?:\.?js)?|django|flask|fastapi|laravel|wordpress|shopify|webflow|wix|squarespace|tailwind(?:\s*css)?|firebase|supabase|typescript|python|java|redis|docker)\b/gi;
  const techMatches = [];
  const seenTech = new Set();
  for (const tm of sourceText.matchAll(techRegex)) {
    const val = tm[0].trim();
    const norm = val.toLowerCase();
    if (!seenTech.has(norm)) {
      seenTech.add(norm);
      techMatches.push(val);
    }
  }
  if (techMatches.length > 0) {
    const techSentence =
      sentences.find((s) => techMatches.some((t) => s.toLowerCase().includes(t.toLowerCase()))) ||
      techMatches.join(', ');
    const exactQuote = techSentence.length <= 160 ? techSentence : techMatches[0];
    items.push({
      key: `technology:${techMatches.map((t) => t.toLowerCase()).join('+')}`,
      dimension: 'technology',
      status: 'confirmed',
      changeType: 'confirmed',
      title:
        techMatches.length > 1
          ? `Technology stack: ${techMatches.join(', ')}`
          : `Technology preference: ${techMatches[0]}`,
      detail: 'Platform or tech stack explicitly named.',
      quote: exactQuote,
      sourceMessageId: messageId,
      evidence: [{ messageId, quote: exactQuote }],
      negated: false,
    });
  }

  const assetMatch = sourceText.match(
    /\b(?:we have (?:photos|copy|logo|content|images|branding)|client will provide[^.,;\n]*|content is ready|logo is ready|need copywriting|need photos)\b/i
  );
  if (assetMatch) {
    items.push({
      key: 'assets:readiness',
      dimension: 'assets',
      status: 'confirmed',
      changeType: 'confirmed',
      title: `Content & assets: ${assetMatch[0].trim()}`,
      detail: 'Asset responsibility or readiness mentioned.',
      quote: assetMatch[0].trim(),
      sourceMessageId: messageId,
      evidence: [{ messageId, quote: assetMatch[0].trim() }],
      negated: false,
    });
  }

  return { items, projectMatch };
}

function findMatchingSentence(text, regex) {
  const sentences = text
    .split(/(?<=[.!?\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return sentences.find((s) => regex.test(s)) || text.slice(0, 120);
}

/**
 * Deterministic extractor supporting both single-message strings and chronological message arrays.
 */
export function runDeterministicExtraction(input) {
  const { isConversation, messages } = normalizeInput(input);

  if (!isConversation) {
    const single = extractSingleMessageItems(messages[0].text, messages[0].id);
    return {
      summary: single.projectMatch
        ? `Client requested: ${single.projectMatch[0].trim()}. Unresolved details require confirmation.`
        : 'Client project request received. Review confirmed points and unresolved decisions.',
      items: single.items,
      timelineEvents: [
        {
          messageId: messages[0].id,
          title: single.projectMatch
            ? `Initial request: ${single.projectMatch[0].trim()}`
            : 'Initial client request received',
          detail: single.items.map((i) => i.title).slice(0, 3).join(' · ') || 'Review open details.',
          category: 'initial',
        },
      ],
      questions: [],
    };
  }

  // Multi-message chronological consolidation
  const consolidatedByKey = new Map();
  const timelineEvents = [];
  const questions = [];
  let primaryProjectDesc = '';

  const deferralCueRegex =
    /\b(?:added later|add(?:ed)?\s+(?:in\s+)?(?:a\s+)?(?:future|later|next)\s+(?:release|phase|version)|future release|phase\s*2|next phase|later release|postpone[d]?|defer(?:red)?)\b/i;
  const scopeNarrowingCueRegex = /\b(?:for the first release|for now|for v1|mvp only)\b/i;
  const cancellationCueRegex =
    /\b(?:cancel|drop|remove|no longer need|don't need|do not need|skip|forget)\b/i;
  const modificationCueRegex =
    /\b(?:instead of|changed? to|updated? to|actually,?\s+(?:make|we)|moved? (?:to|deadline)|revised? to)\b/i;

  for (let idx = 0; idx < messages.length; idx++) {
    const msg = messages[idx];
    const parsed = extractSingleMessageItems(msg.text, msg.id);
    if (!primaryProjectDesc && parsed.projectMatch) {
      primaryProjectDesc = parsed.projectMatch[0].trim();
    }

    const msgEvents = [];
    const hasDeferralCue = deferralCueRegex.test(msg.text);
    const hasNarrowingCue = scopeNarrowingCueRegex.test(msg.text);
    const hasCancelCue = cancellationCueRegex.test(msg.text);
    const hasModCue = modificationCueRegex.test(msg.text);

    // Check explicit "only want <X>" narrowing in later messages
    const onlyMatch = msg.text.match(/\bonly\s+(?:want|need|support)\s+([^.!?\n]+)/i);
    const keptByOnly = onlyMatch ? onlyMatch[1].toLowerCase() : '';

    // Check deferral sentences referencing earlier items
    if (hasDeferralCue || (hasNarrowingCue && onlyMatch)) {
      const deferralSentence = hasDeferralCue
        ? findMatchingSentence(msg.text, deferralCueRegex)
        : '';
      for (const existing of consolidatedByKey.values()) {
        if (existing.dimension !== 'features') continue;
        const token = existing.key.replace(/^feature:/, '');
        const isExplicitlyKept = keptByOnly && keptByOnly.includes(token);
        if (isExplicitlyKept) continue;

        const mentionedInDeferral =
          (deferralSentence &&
            (deferralSentence.toLowerCase().includes(token) ||
              (token === 'razorpay' && /\bonline payments?\b/i.test(deferralSentence)))) ||
          (onlyMatch && !keptByOnly.includes(token) && !existing.negated);

        if (mentionedInDeferral && !existing.negated) {
          const prevLabel =
            existing.changeType === 'deferred' ? existing.previousValue : 'Active feature request';
          existing.status = 'unclear';
          existing.changeType = 'deferred';
          existing.negated = true;
          existing.previousValue = prevLabel;
          existing.changeExplanation = `Initially requested in ${existing.evidence[0].messageId}, then deferred to a future release in ${msg.id}.`;
          existing.evidence.push({
            messageId: msg.id,
            quote: deferralSentence || onlyMatch?.[0] || msg.text,
          });
          msgEvents.push(`Deferred: ${existing.title.replace(/^Feature requested:\s*/i, '')}`);
        }
      }
    }

    // Check cancellation sentences referencing earlier items
    if (hasCancelCue) {
      const cancelSentence = findMatchingSentence(msg.text, cancellationCueRegex);
      for (const existing of consolidatedByKey.values()) {
        const token = existing.key.replace(/^(?:feature|scope|technology):/, '');
        if (
          token &&
          cancelSentence.toLowerCase().includes(token) &&
          !existing.negated
        ) {
          existing.status = 'unclear';
          existing.changeType = 'cancelled';
          existing.negated = true;
          existing.previousValue = existing.title;
          existing.changeExplanation = `Cancelled/removed in ${msg.id} after being requested in ${existing.evidence[0].messageId}.`;
          existing.evidence.push({ messageId: msg.id, quote: cancelSentence });
          msgEvents.push(`Cancelled: ${existing.title.replace(/^Feature requested:\s*/i, '')}`);
        }
      }
    }

    for (const item of parsed.items) {
      // Skip re-adding a deferred/cancelled item as active in the same deferral message
      if (item.changeType === 'cancelled' && item.key.startsWith('negation:')) {
        const target = item.key.replace(/^negation:/, '');
        const prior = [...consolidatedByKey.values()].find((ex) =>
          ex.key.includes(target) || ex.title.toLowerCase().includes(target)
        );
        if (prior) {
          prior.status = 'unclear';
          prior.changeType = 'cancelled';
          prior.negated = true;
          prior.previousValue = prior.title;
          prior.changeExplanation = `Explicitly cancelled in ${msg.id}.`;
          prior.evidence.push({ messageId: msg.id, quote: item.quote });
          msgEvents.push(`Excluded: ${target}`);
          continue;
        }
      }

      // Handle single-valued constraint updates or conflicts (budget, timeline, page count) first
      const sameDimKey =
        item.key === 'budget:amount' || item.key === 'timeline:date'
          ? item.key
          : item.key.startsWith('scope:pages:')
            ? 'scope:pages'
            : null;

      if (sameDimKey) {
        const conflictingExisting = [...consolidatedByKey.values()].find((ex) =>
          sameDimKey === 'scope:pages' ? ex.key.startsWith('scope:pages:') : ex.key === sameDimKey
        );

        if (conflictingExisting && conflictingExisting.quote.toLowerCase() !== item.quote.toLowerCase()) {
          if (hasModCue) {
            conflictingExisting.previousValue = conflictingExisting.quote;
            conflictingExisting.title = item.title;
            conflictingExisting.quote = item.quote;
            conflictingExisting.sourceMessageId = msg.id;
            conflictingExisting.changeType = 'modified';
            conflictingExisting.status = item.status;
            conflictingExisting.changeExplanation = `Updated from "${conflictingExisting.previousValue}" (${conflictingExisting.evidence[0].messageId}) to "${item.quote}" (${msg.id}).`;
            conflictingExisting.evidence.push({ messageId: msg.id, quote: item.quote });
            msgEvents.push(`Modified: ${item.title}`);
            continue;
          } else {
            conflictingExisting.status = 'unclear';
            conflictingExisting.changeType = 'contradictory';
            conflictingExisting.previousValue = conflictingExisting.quote;
            conflictingExisting.changeExplanation = `Conflicting values across ${conflictingExisting.evidence[0].messageId} ("${conflictingExisting.quote}") and ${msg.id} ("${item.quote}") without an explicit revision.`;
            conflictingExisting.evidence.push({ messageId: msg.id, quote: item.quote });
            questions.push({
              priority: 'blocker',
              dimension: item.dimension,
              question: `${conflictingExisting.evidence[0].messageId} mentioned "${conflictingExisting.quote}", while ${msg.id} mentioned "${item.quote}". Which one is final?`,
              reason: conflictingExisting.changeExplanation,
            });
            msgEvents.push(`Conflict detected (${item.dimension})`);
            continue;
          }
        }
      }

      if (consolidatedByKey.has(item.key)) {
        const existing = consolidatedByKey.get(item.key);
        if (existing.changeType === 'deferred' || existing.changeType === 'cancelled') {
          continue;
        }
        const token = item.key.replace(/^feature:/, '');
        const isKeptByOnly = keptByOnly && keptByOnly.includes(token);
        if (hasDeferralCue && deferralCueRegex.test(item.quote) && !isKeptByOnly) {
          existing.status = 'unclear';
          existing.changeType = 'deferred';
          existing.negated = true;
          existing.previousValue = existing.title;
          existing.changeExplanation = `Deferred to a later phase in ${msg.id}.`;
          existing.evidence.push({ messageId: msg.id, quote: item.quote });
          msgEvents.push(`Deferred: ${item.title}`);
          continue;
        }

        // Duplicate requirement across messages -> consolidate evidence
        if (!existing.evidence.some((e) => e.messageId === msg.id && e.quote === item.quote)) {
          existing.evidence.push({ messageId: msg.id, quote: item.quote });
        }
        if (existing.status === 'confirmed' && existing.evidence.length > 1 && idx > 0) {
          existing.detail = `Confirmed across ${existing.evidence.map((e) => e.messageId).join(', ')}.`;
        }
        msgEvents.push(`Reaffirmed: ${item.title}`);
        continue;
      }

      // Check if newly introduced feature is immediately deferred in the same message
      if (hasDeferralCue && deferralCueRegex.test(item.quote)) {
        item.status = 'unclear';
        item.changeType = 'deferred';
        item.negated = true;
        item.changeExplanation = `Mentioned in ${msg.id} as deferred for a future release.`;
        msgEvents.push(`Deferred: ${item.title}`);
      } else {
        item.changeType = idx === 0 ? 'confirmed' : 'new';
        msgEvents.push(idx === 0 ? item.title : `Added: ${item.title}`);
      }

      consolidatedByKey.set(item.key, item);
    }

    timelineEvents.push({
      messageId: msg.id,
      title:
        idx === 0
          ? primaryProjectDesc
            ? `Initial request: ${primaryProjectDesc}`
            : 'Initial client message'
          : hasDeferralCue
            ? `Scope clarification in ${msg.id}`
            : hasCancelCue
              ? `Cancellation update in ${msg.id}`
              : hasModCue
                ? `Requirement modification in ${msg.id}`
                : `Follow-up update in ${msg.id}`,
      detail: msgEvents.length > 0 ? msgEvents.join(' · ') : msg.text.slice(0, 110),
      category:
        idx === 0
          ? 'initial'
          : hasDeferralCue
            ? 'deferral'
            : hasCancelCue
              ? 'cancellation'
              : hasModCue
                ? 'modification'
                : 'addition',
    });
  }

  return {
    summary: primaryProjectDesc
      ? `Consolidated brief for ${primaryProjectDesc} across ${messages.length} client messages.`
      : `Consolidated project brief across ${messages.length} client messages.`,
    items: [...consolidatedByKey.values()],
    timelineEvents,
    questions,
  };
}

/**
 * Verifies every quote against its exact source message (or MSG-001 in single mode),
 * applies domain gap rules across 6 dimensions, builds conservative brief + checklist + timeline.
 */
export function verifyAndEnrichAnalysis(input, rawExtraction, engineLabel = 'gemini') {
  const { isConversation, messages, combinedText } = normalizeInput(input);
  const messageById = new Map(messages.map((m) => [m.id, m]));
  const sanitized = sanitizeExtractionPayload(rawExtraction);

  const vagueTerms = [];
  const negations = [];
  const conflicts = [];

  for (const msg of messages) {
    vagueTerms.push(...detectVagueTerms(msg.text, msg.id));
    negations.push(...detectNegations(msg.text, msg.id));
    conflicts.push(...detectConflicts(msg.text, msg.id));
  }

  // Cross-message conflicts (e.g., single-page in MSG-001 vs 5 pages in MSG-002)
  if (isConversation && messages.length > 1) {
    const crossConflicts = detectConflicts(combinedText, messages[messages.length - 1].id);
    for (const cc of crossConflicts) {
      if (!conflicts.some((c) => c.title === cc.title)) {
        conflicts.push(cc);
      }
    }
  }

  let rejectedQuotesCount = 0;
  const verifiedItems = [];

  for (let i = 0; i < sanitized.items.length; i++) {
    const item = sanitized.items[i];

    const matchesNegation = negations.some(
      (n) => item.quote && item.quote.toLowerCase().includes(n.phrase.toLowerCase())
    );
    const negated =
      item.negated ||
      matchesNegation ||
      item.changeType === 'deferred' ||
      item.changeType === 'cancelled' ||
      item.changeType === 'superseded';

    if (item.status === 'missing') {
      verifiedItems.push({
        id: `REQ-${String(verifiedItems.length + 1).padStart(3, '0')}`,
        dimension: item.dimension,
        status: 'missing',
        changeType: 'missing',
        title: item.title,
        description: item.title,
        detail: item.detail,
        quote: '',
        sourceMessageId: '',
        sourceMessageIds: [],
        evidence: [],
        previousValue: '',
        changeExplanation: item.changeExplanation || '',
        changeHistory: [],
        quoteVerified: false,
        quoteSpan: null,
        negated: false,
        verificationNote: null,
      });
      continue;
    }

    // Verify every evidence quote against its cited message
    const rawEvidence =
      item.evidence.length > 0
        ? item.evidence
        : item.quote
          ? [{ messageId: item.sourceMessageId || 'MSG-001', quote: item.quote }]
          : [];

    const verifiedEvidence = [];
    let unverifiedInItem = 0;

    for (const ev of rawEvidence) {
      const targetMsg = messageById.get(ev.messageId);
      if (!targetMsg) {
        unverifiedInItem += 1;
        rejectedQuotesCount += 1;
        continue;
      }

      const match = findQuoteInSource(targetMsg.text, ev.quote);
      if (!match.found) {
        unverifiedInItem += 1;
        rejectedQuotesCount += 1;
        continue;
      }

      verifiedEvidence.push({
        messageId: targetMsg.id,
        quote: match.exactSlice,
        quoteVerified: true,
        quoteSpan: { start: match.start, end: match.end },
      });
    }

    if (verifiedEvidence.length === 0) {
      verifiedItems.push({
        id: `REQ-${String(verifiedItems.length + 1).padStart(3, '0')}`,
        dimension: item.dimension,
        status: 'unclear',
        changeType: item.changeType === 'confirmed' ? 'unclear' : item.changeType,
        title: item.title,
        description: item.title,
        detail: item.detail || 'Claim could not be matched verbatim to the referenced client message.',
        quote: '',
        sourceMessageId: item.sourceMessageId || '',
        sourceMessageIds: item.sourceMessageId && messageById.has(item.sourceMessageId) ? [item.sourceMessageId] : [],
        evidence: [],
        previousValue: item.previousValue || '',
        changeExplanation: item.changeExplanation || '',
        changeHistory: item.previousValue
          ? [{ previousValue: item.previousValue, explanation: item.changeExplanation || '' }]
          : [],
        quoteVerified: false,
        quoteSpan: null,
        negated,
        verificationNote:
          'Rejected unverified quote: cited phrase was not found in the referenced original message.',
      });
      continue;
    }

    // Use the latest verified evidence entry as primary quote for active/modified items
    const primaryEv = verifiedEvidence[verifiedEvidence.length - 1];
    let finalStatus = item.status;
    let finalChangeType = item.changeType;
    let verificationNote =
      unverifiedInItem > 0
        ? `${unverifiedInItem} additional unverified quote(s) rejected; kept verified evidence only.`
        : null;

    if (finalChangeType === 'contradictory' || finalChangeType === 'deferred' || finalChangeType === 'cancelled' || finalChangeType === 'superseded') {
      finalStatus = 'unclear';
    }

    // Rule: Confirmed items citing vague wording are downgraded to Unclear
    const vagueHit = quoteContainsVagueTerm(primaryEv.quote, vagueTerms);
    if (finalStatus === 'confirmed' && vagueHit && !negated) {
      const isPureVagueTimeline =
        item.dimension === 'timeline' && !isTimelineConcrete(primaryEv.quote);
      const isPureVagueQualifier =
        primaryEv.quote.trim().split(/\s+/).length <= 3 || isPureVagueTimeline;

      if (isPureVagueQualifier || isPureVagueTimeline) {
        finalStatus = 'unclear';
        verificationNote = `Flagged vague term "${vagueHit.term}" — moved to Unclear until clarified.`;
      }
    }

    const sourceMessageIds = [...new Set(verifiedEvidence.map((e) => e.messageId))];

    verifiedItems.push({
      id: `REQ-${String(verifiedItems.length + 1).padStart(3, '0')}`,
      dimension: item.dimension,
      status: finalStatus,
      changeType: finalChangeType,
      title: item.title,
      description: item.title,
      detail: item.detail,
      quote: primaryEv.quote,
      sourceMessageId: primaryEv.messageId,
      sourceMessageIds,
      evidence: verifiedEvidence,
      previousValue: item.previousValue || '',
      changeExplanation: item.changeExplanation || '',
      changeHistory:
        item.previousValue || item.changeExplanation
          ? [
              {
                previousValue: item.previousValue || '',
                explanation: item.changeExplanation || '',
                messageIds: sourceMessageIds,
              },
            ]
          : [],
      quoteVerified: true,
      quoteSpan: primaryEv.quoteSpan,
      negated,
      verificationNote,
    });
  }

  // Ensure every detected vague term appears as an Unclear audit point
  for (const vt of vagueTerms) {
    const alreadyCovered = verifiedItems.some(
      (it) =>
        it.status === 'unclear' &&
        it.quote.toLowerCase().includes(vt.term.toLowerCase())
    );
    if (!alreadyCovered) {
      const targetMsg = messageById.get(vt.messageId) || messages[0];
      const span = findQuoteInSource(targetMsg.text, vt.quote);
      const exactQuote = span.found ? span.exactSlice : vt.term;
      verifiedItems.push({
        id: `REQ-${String(verifiedItems.length + 1).padStart(3, '0')}`,
        dimension: vt.dimension,
        status: 'unclear',
        changeType: 'unclear',
        title: `Unclear wording: "${vt.term}"`,
        description: `Unclear wording: "${vt.term}"`,
        detail: vt.reason,
        quote: exactQuote,
        sourceMessageId: targetMsg.id,
        sourceMessageIds: [targetMsg.id],
        evidence: span.found
          ? [
              {
                messageId: targetMsg.id,
                quote: exactQuote,
                quoteVerified: true,
                quoteSpan: { start: span.start, end: span.end },
              },
            ]
          : [],
        previousValue: '',
        changeExplanation: '',
        changeHistory: [],
        quoteVerified: span.found,
        quoteSpan: span.found ? { start: span.start, end: span.end } : null,
        negated: false,
        verificationNote: null,
      });
    }
  }

  // Ensure every detected conflict appears as an Unclear/contradictory item
  for (const conflict of conflicts) {
    const alreadyCovered = verifiedItems.some(
      (it) =>
        it.title.toLowerCase() === conflict.title.toLowerCase() ||
        it.changeType === 'contradictory'
    );
    if (!alreadyCovered) {
      const targetMsg = messageById.get(conflict.messageId) || messages[0];
      const span = findQuoteInSource(targetMsg.text, conflict.quote);
      const exactQuote = span.found ? span.exactSlice : conflict.quote;
      verifiedItems.push({
        id: `REQ-${String(verifiedItems.length + 1).padStart(3, '0')}`,
        dimension: conflict.dimension,
        status: 'unclear',
        changeType: 'contradictory',
        title: conflict.title,
        description: conflict.title,
        detail: conflict.detail,
        quote: exactQuote,
        sourceMessageId: targetMsg.id,
        sourceMessageIds: [targetMsg.id],
        evidence: span.found
          ? [
              {
                messageId: targetMsg.id,
                quote: exactQuote,
                quoteVerified: true,
                quoteSpan: { start: span.start, end: span.end },
              },
            ]
          : [],
        previousValue: '',
        changeExplanation: conflict.detail,
        changeHistory: [],
        quoteVerified: span.found,
        quoteSpan: span.found ? { start: span.start, end: span.end } : null,
        negated: false,
        verificationNote: 'Conflicting statements detected by rule engine.',
      });
    }
  }

  // Domain gap rule: ensure all 6 dimensions are represented
  for (const dim of DIMENSIONS) {
    const hasDimensionItem = verifiedItems.some((it) => it.dimension === dim);
    if (!hasDimensionItem) {
      verifiedItems.push({
        id: `REQ-${String(verifiedItems.length + 1).padStart(3, '0')}`,
        dimension: dim,
        status: 'missing',
        changeType: 'missing',
        title: `${DIMENSION_LABELS[dim]} not specified`,
        description: `${DIMENSION_LABELS[dim]} not specified`,
        detail: `The client conversation does not settle ${DIMENSION_LABELS[dim].toLowerCase()}.`,
        quote: '',
        sourceMessageId: '',
        sourceMessageIds: [],
        evidence: [],
        previousValue: '',
        changeExplanation: '',
        changeHistory: [],
        quoteVerified: false,
        quoteSpan: null,
        negated: false,
        verificationNote: null,
      });
    }
  }

  // Build conservative Editable Brief (ONLY active confirmed verified items; unresolved => "To be confirmed")
  const byDimConfirmed = (dim) =>
    verifiedItems.filter(
      (it) =>
        it.dimension === dim &&
        it.status === 'confirmed' &&
        it.quoteVerified &&
        !INACTIVE_CHANGE_TYPES.has(it.changeType)
    );

  const formatDimField = (dim) => {
    const confirmed = byDimConfirmed(dim);
    if (confirmed.length === 0) return 'To be confirmed';
    return confirmed
      .map((c) => `${c.title} (${c.sourceMessageId}: "${c.quote}")`)
      .join('; ');
  };

  const confirmedScopeItems = byDimConfirmed('scope');
  const projectSummary =
    sanitized.summary ||
    (confirmedScopeItems.length > 0
      ? confirmedScopeItems.map((c) => c.title).join('. ')
      : 'To be confirmed');

  const brief = {
    projectSummary:
      confirmedScopeItems.length > 0
        ? sanitized.summary || confirmedScopeItems.map((c) => c.title).join('. ')
        : sanitized.summary || 'To be confirmed',
    confirmedScope: formatDimField('scope'),
    confirmedFeatures: formatDimField('features'),
    timeline: formatDimField('timeline'),
    budget: formatDimField('budget'),
    technology: formatDimField('technology'),
    contentAndAssets: formatDimField('assets'),
    definitionOfDone: 'To be confirmed',
  };

  // Deliverables checklist: ONLY active verified confirmed non-negated items
  const checklist = verifiedItems
    .filter(
      (it) =>
        it.status === 'confirmed' &&
        it.quoteVerified &&
        !it.negated &&
        !INACTIVE_CHANGE_TYPES.has(it.changeType) &&
        (it.dimension === 'scope' || it.dimension === 'features' || it.dimension === 'technology')
    )
    .map((it, idx) => ({
      id: `deliv-${idx + 1}`,
      text: it.title,
      dimension: it.dimension,
      sourceMessageId: it.sourceMessageId,
      sourceQuote: it.quote,
      status: 'Pending',
      checked: false,
    }));

  const rawQuestionList = [];
  const seenQuestions = new Set();

  const addQuestion = (qObj) => {
    const key = qObj.question.toLowerCase().trim();
    if (!seenQuestions.has(key)) {
      seenQuestions.add(key);
      rawQuestionList.push({
        id: `q-${rawQuestionList.length + 1}`,
        priority: PRIORITIES.includes(qObj.priority) ? qObj.priority : 'important',
        dimension: DIMENSIONS.includes(qObj.dimension) ? qObj.dimension : 'scope',
        question: qObj.question,
        reason: qObj.reason || '',
        relatedRequirementIds: Array.isArray(qObj.relatedRequirementIds) ? qObj.relatedRequirementIds : [],
      });
    }
  };

  for (const q of sanitized.questions) {
    const asksAboutNegated = negations.some((n) =>
      q.question.toLowerCase().includes(n.target)
    );
    if (!asksAboutNegated) {
      addQuestion(q);
    }
  }

  for (const conflict of conflicts) {
    const alreadyCoveredByBlocker = rawQuestionList.some(
      (q) => q.dimension === conflict.dimension && q.priority === 'blocker'
    );
    if (!alreadyCoveredByBlocker) {
      addQuestion({
        priority: 'blocker',
        dimension: conflict.dimension,
        question: conflict.question,
        reason: conflict.detail,
      });
    }
  }

  const visualVague = vagueTerms.find((v) => v.dimension === 'scope');
  if (visualVague && !rawQuestionList.some((q) => q.priority === 'polish')) {
    const vagueItem = verifiedItems.find(
      (it) => it.dimension === 'scope' && it.title.toLowerCase().includes(`"${visualVague.term.toLowerCase()}"`)
    );
    addQuestion({
      priority: 'polish',
      dimension: 'scope',
      question: `You mentioned "${visualVague.term}"—do you have 2–3 reference websites whose look and feel you like?`,
      reason: visualVague.reason,
      relatedRequirementIds: vagueItem ? [vagueItem.id] : [],
    });
  }

  const { questions: prioritizedQuestions, counts: syncedCounts } = recomputePendingQuestions({
    items: verifiedItems,
    questions: rawQuestionList,
    approvedIds: [],
    negations,
  });

  // Build chronological timeline
  const timeline =
    sanitized.timelineEvents.length > 0
      ? sanitized.timelineEvents.map((ev, idx) => ({
          step: idx + 1,
          messageId: messageById.has(ev.messageId) ? ev.messageId : messages[0].id,
          title: ev.title,
          detail: ev.detail,
          category: ev.category,
        }))
      : messages.map((m, idx) => ({
          step: idx + 1,
          messageId: m.id,
          title: idx === 0 ? 'Initial client request' : `Follow-up in ${m.id}`,
          detail: m.text.slice(0, 120),
          category: idx === 0 ? 'initial' : 'addition',
        }));

  const contradictions = verifiedItems.filter((it) => it.changeType === 'contradictory');
  const supersededRequirements = verifiedItems.filter(
    (it) =>
      it.changeType === 'superseded' ||
      it.changeType === 'deferred' ||
      it.changeType === 'cancelled'
  );

  return {
    isConversation,
    messages,
    originalRequest: combinedText,
    projectSummary,
    items: verifiedItems,
    requirements: verifiedItems,
    contradictions,
    supersededRequirements,
    timeline,
    vagueTerms,
    conflicts,
    negations,
    brief,
    checklist,
    questions: prioritizedQuestions,
    metadata: {
      engine: engineLabel,
      messageCount: messages.length,
      rejectedQuotesCount,
      analyzedAt: new Date().toISOString(),
      counts: {
        ...syncedCounts,
        modified: verifiedItems.filter((i) => i.changeType === 'modified').length,
        contradictory: contradictions.length,
        superseded: supersededRequirements.length,
      },
    },
  };
}
