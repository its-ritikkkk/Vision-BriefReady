import { DIMENSIONS, DIMENSION_LABELS, PRIORITIES, sanitizeExtractionPayload } from './schema.js';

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
  { regex: /\bafordable\b|\baffordable\b|\bcheap\b|\breasonable\b/i, dimension: 'budget', reason: 'No numeric budget range specified.' },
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

function normalizeQuotes(str) {
  return str
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"');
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

  // 1. Exact substring match
  const exactIdx = sourceText.indexOf(trimmed);
  if (exactIdx !== -1) {
    return {
      found: true,
      exactSlice: sourceText.slice(exactIdx, exactIdx + trimmed.length),
      start: exactIdx,
      end: exactIdx + trimmed.length,
    };
  }

  // 2. Normalized smart-quotes + case-insensitive match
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

export function detectVagueTerms(sourceText) {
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
          dimension: rule.dimension,
          reason: rule.reason,
        });
      }
    }
  }
  return found;
}

export function detectNegations(sourceText) {
  const negations = [];
  const regex = /\b(?:no|not|without|don't need|do not need|don't want|do not want|skip|exclude)\s+([a-z0-9][a-z0-9\s-]{1,35}?)(?=[.,;!?\n]|$|\band\b|\bbut\b)/gi;
  let m;
  while ((m = regex.exec(sourceText)) !== null) {
    const phrase = m[0].trim();
    const target = m[1].trim();
    if (target.length >= 2) {
      negations.push({ phrase, target: target.toLowerCase() });
    }
  }
  return negations;
}

export function detectConflicts(sourceText) {
  const conflicts = [];

  // Conflict 1: Single-page vs multi-page
  const singlePageMatch = sourceText.match(/\b(?:single[- ]page|one[- ]page|1[- ]page)\b/i);
  const multiPageMatch = sourceText.match(/\b(?:[2-9]|\d{2,})\s+pages\b|\bmulti[- ]page\b|\bseparate pages\b/i);
  if (singlePageMatch && multiPageMatch) {
    conflicts.push({
      dimension: 'scope',
      title: 'Conflicting page structure',
      detail: `Request mentions both "${singlePageMatch[0]}" and "${multiPageMatch[0]}".`,
      quote: singlePageMatch[0],
      question: `Should the site be a single-page layout ("${singlePageMatch[0]}") or have multiple pages ("${multiPageMatch[0]}")?`,
    });
  }

  // Conflict 2: No backend / static vs login / accounts / database
  const noBackendMatch = sourceText.match(/\b(?:no backend|static site|static website|html only)\b/i);
  const dynamicMatch = sourceText.match(/\b(?:user accounts?|login|sign[- ]?up|dashboard|database|admin panel)\b/i);
  if (noBackendMatch && dynamicMatch) {
    conflicts.push({
      dimension: 'technology',
      title: 'Conflicting architecture requirement',
      detail: `Request asks for "${noBackendMatch[0]}" alongside "${dynamicMatch[0]}", which typically requires server/database state.`,
      quote: dynamicMatch[0],
      question: `How should "${dynamicMatch[0]}" work if the project is meant to have "${noBackendMatch[0]}"?`,
    });
  }

  // Conflict 3: Tight/low budget vs complex multi-platform scope
  const budgetMatch = sourceText.match(/(?:\$|usd\s*|₹|inr\s*)(\d[\d,]*)/i);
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
        question: `Given the "${budgetMatch[0]}" budget, should we narrow the initial scope from "${complexMatch[0]}" to an MVP?`,
      });
    }
  }

  // Conflict 4: Multiple distinct relative/explicit deadlines
  const asapMatch = sourceText.match(/\b(?:asap|this week|tomorrow)\b/i);
  const laterMatch = sourceText.match(/\b(?:next month|in \d+ months?|next quarter)\b/i);
  if (asapMatch && laterMatch) {
    conflicts.push({
      dimension: 'timeline',
      title: 'Conflicting timeline cues',
      detail: `Request cites both "${asapMatch[0]}" and "${laterMatch[0]}".`,
      quote: asapMatch[0],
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
  // Concrete dates like "May 15", "15 May", "2026-06-01", "12/05", "June 20", "3 weeks"
  return /\b(?:\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?|\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\d+\s+(?:days?|weeks?))\b/i.test(
    quote
  );
}

/**
 * Deterministic fallback extractor when Gemini API key is absent or unavailable.
 * Never invents claims; extracts only verifiable quotes from sourceText.
 */
export function runDeterministicExtraction(sourceText) {
  const items = [];
  const questions = [];
  const negations = detectNegations(sourceText);

  const sentences = sourceText
    .split(/(?<=[.!?\n])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  // Scope detection
  const projectMatch = sourceText.match(
    /\b(?:a|an|the)?\s*(?:[a-z]+\s+){0,2}(?:website|web app|landing page|portfolio|store|e-?commerce site|dashboard|mobile app|booking system|portal)\b(?:\s+for\s+[^.,;\n]+)?/i
  );
  if (projectMatch) {
    items.push({
      dimension: 'scope',
      status: 'confirmed',
      title: `Core deliverable: ${projectMatch[0].trim()}`,
      detail: 'Explicitly requested project type.',
      quote: projectMatch[0].trim(),
      negated: false,
    });
  }

  const pagesMatch = sourceText.match(/\b(\d+\s+pages?|home(?:\s*,\s*|\s+and\s+)about[^.,;\n]*|single[- ]page|one[- ]page)\b/i);
  if (pagesMatch) {
    items.push({
      dimension: 'scope',
      status: 'confirmed',
      title: `Page structure: ${pagesMatch[0].trim()}`,
      detail: 'Page count or layout structure mentioned in request.',
      quote: pagesMatch[0].trim(),
      negated: false,
    });
  }

  // Features & exclusions
  for (const neg of negations) {
    items.push({
      dimension: 'features',
      status: 'confirmed',
      title: `Explicitly excluded: ${neg.target}`,
      detail: 'Client explicitly stated this is not needed.',
      quote: neg.phrase,
      negated: true,
    });
  }

  const featureKeywords = [
    /\bcontact form\b/i,
    /\bpayment(?:s| gateway| integration)?\b/i,
    /\bcheckout\b/i,
    /\bcart\b/i,
    /\bbooking(?: system| calendar)?\b/i,
    /\blogin\b|\bauthentication\b|\buser accounts?\b/i,
    /\bblog\b/i,
    /\bsearch\b/i,
    /\bdashboard\b/i,
    /\bproduct catalog\b|\bcatalog\b/i,
    /\badmin panel\b/i,
    /\bseo\b/i,
    /\banalytics\b/i,
  ];

  for (const regex of featureKeywords) {
    const match = sourceText.match(regex);
    if (!match) continue;
    const term = match[0];
    const isNegated = negations.some((n) => n.target.includes(term.toLowerCase()) || term.toLowerCase().includes(n.target));
    if (isNegated) continue;

    // Grab surrounding short clause for context
    const sentence = sentences.find((s) => s.toLowerCase().includes(term.toLowerCase())) || term;
    const quote = sentence.length <= 120 ? sentence : term;
    items.push({
      dimension: 'features',
      status: 'confirmed',
      title: `Feature requested: ${term}`,
      detail: 'Mentioned in client request.',
      quote,
      negated: false,
    });
  }

  // Timeline
  const concreteDateMatch = sourceText.match(
    /\b(?:by\s+)?(?:\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?|\d{4}-\d{2}-\d{2}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+\d{1,2}(?:,?\s*\d{4})?|\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*|\d+\s+(?:days?|weeks?))\b/i
  );
  if (concreteDateMatch) {
    items.push({
      dimension: 'timeline',
      status: 'confirmed',
      title: `Target timeline: ${concreteDateMatch[0].trim()}`,
      detail: 'Explicit timeframe stated in request.',
      quote: concreteDateMatch[0].trim(),
      negated: false,
    });
  } else {
    const vagueTimeMatch = sourceText.match(/\b(?:by\s+)?(?:next month|next week|this week|asap|quickly|soon)\b/i);
    if (vagueTimeMatch) {
      items.push({
        dimension: 'timeline',
        status: 'unclear',
        title: `Vague timeline: "${vagueTimeMatch[0].trim()}"`,
        detail: 'Relative or urgency phrase without a concrete calendar date.',
        quote: vagueTimeMatch[0].trim(),
        negated: false,
      });
    }
  }

  // Budget
  const budgetMatch = sourceText.match(/(?:budget(?:\s+is|\s+of)?\s*)?(?:\$|usd\s*|₹|inr\s*|€|£)\s*\d[\d,]*(?:\s*-\s*(?:\$|₹|€|£)?\s*\d[\d,]*)?/i);
  if (budgetMatch) {
    items.push({
      dimension: 'budget',
      status: 'confirmed',
      title: `Stated budget: ${budgetMatch[0].trim()}`,
      detail: 'Budget figure provided in request.',
      quote: budgetMatch[0].trim(),
      negated: false,
    });
  }

  // Technology
  const techMatch = sourceText.match(/\b(?:react|next\.?js|wordpress|shopify|webflow|wix|squarespace|node\.?js|tailwind|stripe|razorpay|firebase|supabase)\b/i);
  if (techMatch) {
    items.push({
      dimension: 'technology',
      status: 'confirmed',
      title: `Technology preference: ${techMatch[0].trim()}`,
      detail: 'Platform or tool explicitly named.',
      quote: techMatch[0].trim(),
      negated: false,
    });
  }

  // Assets / Content
  const assetMatch = sourceText.match(/\b(?:we have (?:photos|copy|logo|content|images|branding)|client will provide[^.,;\n]*|content is ready|logo is ready|need copywriting|need photos)\b/i);
  if (assetMatch) {
    items.push({
      dimension: 'assets',
      status: 'confirmed',
      title: `Content & assets: ${assetMatch[0].trim()}`,
      detail: 'Asset responsibility or readiness mentioned.',
      quote: assetMatch[0].trim(),
      negated: false,
    });
  }

  return {
    summary: projectMatch
      ? `Client requested: ${projectMatch[0].trim()}. Unresolved details require confirmation.`
      : 'Client project request received. Review confirmed points and unresolved decisions.',
    items,
    questions,
  };
}

/**
 * Core Verification & Rule Pipeline (Slide 8):
 * 1. Sanitize schema
 * 2. Exact quote check (reject/downgrade absent or fabricated quotes)
 * 3. Deterministic domain gap rules (vague terms, negations, conflicts, 6 dimensions)
 * 4. Build conservative editable brief ("To be confirmed" for unresolved fields)
 * 5. Build deliverables checklist (only verified confirmed non-negated items)
 * 6. Prioritize questions (blocker -> important -> polish)
 */
export function verifyAndEnrichAnalysis(sourceText, rawExtraction, engineLabel = 'gemini') {
  const sanitized = sanitizeExtractionPayload(rawExtraction);
  const vagueTerms = detectVagueTerms(sourceText);
  const negations = detectNegations(sourceText);
  const conflicts = detectConflicts(sourceText);

  let rejectedQuotesCount = 0;
  const verifiedItems = [];

  for (let i = 0; i < sanitized.items.length; i++) {
    const item = sanitized.items[i];

    // Check negation consistency: if quote matches a negation phrase, mark negated = true
    const matchesNegation = negations.some(
      (n) => item.quote && item.quote.toLowerCase().includes(n.phrase.toLowerCase())
    );
    const negated = item.negated || matchesNegation;

    if (item.status === 'missing') {
      verifiedItems.push({
        id: `item-${verifiedItems.length + 1}`,
        ...item,
        negated,
        quote: '',
        quoteVerified: false,
        quoteSpan: null,
        verificationNote: null,
      });
      continue;
    }

    // Confirmed or Unclear MUST have a verifiable quote in sourceText
    const match = findQuoteInSource(sourceText, item.quote);
    if (!match.found) {
      rejectedQuotesCount += 1;
      verifiedItems.push({
        id: `item-${verifiedItems.length + 1}`,
        dimension: item.dimension,
        status: 'unclear',
        title: item.title,
        detail: item.detail || 'Claim could not be matched verbatim to the client request.',
        quote: '',
        quoteVerified: false,
        quoteSpan: null,
        negated,
        verificationNote: 'Rejected unverified quote: cited phrase was not found in the original request.',
      });
      continue;
    }

    let finalStatus = item.status;
    let verificationNote = null;

    // Rule: Confirmed items citing vague wording are downgraded to Unclear
    const vagueHit = quoteContainsVagueTerm(match.exactSlice, vagueTerms);
    if (finalStatus === 'confirmed' && vagueHit && !negated) {
      // Exception: if it's a scope item like "modern website for my store", keep the vague term flagged
      // or downgrade if the item's core claim relies on the vague term.
      const isPureVagueTimeline = item.dimension === 'timeline' && !isTimelineConcrete(match.exactSlice);
      const isPureVagueQualifier =
        match.exactSlice.trim().split(/\s+/).length <= 3 || isPureVagueTimeline;

      if (isPureVagueQualifier || isPureVagueTimeline) {
        finalStatus = 'unclear';
        verificationNote = `Flagged vague term "${vagueHit.term}" — moved to Unclear until clarified.`;
      }
    }

    verifiedItems.push({
      id: `item-${verifiedItems.length + 1}`,
      dimension: item.dimension,
      status: finalStatus,
      title: item.title,
      detail: item.detail,
      quote: match.exactSlice,
      quoteVerified: true,
      quoteSpan: { start: match.start, end: match.end },
      negated,
      verificationNote,
    });
  }

  // Ensure every detected vague term appears as an Unclear audit point if not already represented
  for (const vt of vagueTerms) {
    const alreadyCovered = verifiedItems.some(
      (it) =>
        it.status === 'unclear' &&
        it.quote.toLowerCase().includes(vt.term.toLowerCase())
    );
    if (!alreadyCovered) {
      const span = findQuoteInSource(sourceText, vt.quote);
      verifiedItems.push({
        id: `item-${verifiedItems.length + 1}`,
        dimension: vt.dimension,
        status: 'unclear',
        title: `Unclear wording: "${vt.term}"`,
        detail: vt.reason,
        quote: span.found ? span.exactSlice : vt.term,
        quoteVerified: span.found,
        quoteSpan: span.found ? { start: span.start, end: span.end } : null,
        negated: false,
        verificationNote: null,
      });
    }
  }

  // Ensure every detected conflict appears as an Unclear item
  for (const conflict of conflicts) {
    const alreadyCovered = verifiedItems.some(
      (it) => it.title.toLowerCase() === conflict.title.toLowerCase()
    );
    if (!alreadyCovered) {
      const span = findQuoteInSource(sourceText, conflict.quote);
      verifiedItems.push({
        id: `item-${verifiedItems.length + 1}`,
        dimension: conflict.dimension,
        status: 'unclear',
        title: conflict.title,
        detail: conflict.detail,
        quote: span.found ? span.exactSlice : conflict.quote,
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
        id: `item-${verifiedItems.length + 1}`,
        dimension: dim,
        status: 'missing',
        title: `${DIMENSION_LABELS[dim]} not specified`,
        detail: `The client message does not settle ${DIMENSION_LABELS[dim].toLowerCase()}.`,
        quote: '',
        quoteVerified: false,
        quoteSpan: null,
        negated: false,
        verificationNote: null,
      });
    }
  }

  // Build conservative Editable Brief (ONLY from verified confirmed items; unresolved => "To be confirmed")
  const byDimConfirmed = (dim) =>
    verifiedItems.filter((it) => it.dimension === dim && it.status === 'confirmed' && it.quoteVerified);

  const formatDimField = (dim) => {
    const confirmed = byDimConfirmed(dim);
    if (confirmed.length === 0) return 'To be confirmed';
    return confirmed.map((c) => `${c.title} ("${c.quote}")`).join('; ');
  };

  const confirmedScopeItems = byDimConfirmed('scope');
  const brief = {
    projectSummary:
      confirmedScopeItems.length > 0
        ? confirmedScopeItems.map((c) => c.title).join('. ')
        : sanitized.summary || 'To be confirmed',
    confirmedScope: formatDimField('scope'),
    confirmedFeatures: formatDimField('features'),
    timeline: formatDimField('timeline'),
    budget: formatDimField('budget'),
    technology: formatDimField('technology'),
    contentAndAssets: formatDimField('assets'),
    definitionOfDone: 'To be confirmed',
  };

  // Deliverables checklist: ONLY verified confirmed non-negated items
  const checklist = verifiedItems
    .filter(
      (it) =>
        it.status === 'confirmed' &&
        it.quoteVerified &&
        !it.negated &&
        (it.dimension === 'scope' || it.dimension === 'features' || it.dimension === 'technology')
    )
    .map((it, idx) => ({
      id: `deliv-${idx + 1}`,
      text: it.title,
      dimension: it.dimension,
      sourceQuote: it.quote,
      status: 'confirmed',
      checked: true,
    }));

  // Build & prioritize client questions (blocker -> important -> polish)
  const questionList = [];
  const seenQuestions = new Set();

  const addQuestion = (qObj) => {
    const key = qObj.question.toLowerCase().trim();
    if (!seenQuestions.has(key)) {
      seenQuestions.add(key);
      questionList.push({
        id: `q-${questionList.length + 1}`,
        priority: PRIORITIES.includes(qObj.priority) ? qObj.priority : 'important',
        dimension: DIMENSIONS.includes(qObj.dimension) ? qObj.dimension : 'scope',
        question: qObj.question,
        reason: qObj.reason || '',
      });
    }
  };

  // AI-suggested questions first (filtered so we don't ask about explicitly negated features)
  for (const q of sanitized.questions) {
    const asksAboutNegated = negations.some((n) =>
      q.question.toLowerCase().includes(n.target)
    );
    if (!asksAboutNegated) {
      addQuestion(q);
    }
  }

  // Conflict questions as blockers, unless AI already provided a blocker question for that dimension
  for (const conflict of conflicts) {
    const alreadyCoveredByBlocker = questionList.some(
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

  // Ensure missing/unclear dimensions have a question
  for (const dim of DIMENSIONS) {
    const dimItems = verifiedItems.filter((it) => it.dimension === dim);
    const hasConfirmed = dimItems.some((it) => it.status === 'confirmed' && !it.negated);
    const hasQuestionForDim = questionList.some((q) => q.dimension === dim);

    if (!hasConfirmed && !hasQuestionForDim) {
      const fallbackQ = DIMENSION_DEFAULT_QUESTIONS[dim];
      addQuestion({
        priority: fallbackQ.priority,
        dimension: dim,
        question: fallbackQ.question,
        reason: fallbackQ.reason,
      });
    }
  }

  // Add a polish question for vague visual terms if present and not yet asked
  const visualVague = vagueTerms.find((v) => v.dimension === 'scope');
  if (visualVague && !questionList.some((q) => q.priority === 'polish')) {
    addQuestion({
      priority: 'polish',
      dimension: 'scope',
      question: `You mentioned "${visualVague.term}"—do you have 2–3 reference websites whose look and feel you like?`,
      reason: visualVague.reason,
    });
  }

  const priorityRank = { blocker: 0, important: 1, polish: 2 };
  questionList.sort((a, b) => priorityRank[a.priority] - priorityRank[b.priority]);

  // Re-index question IDs after sort and cap to a short, practical list (max 8)
  const prioritizedQuestions = questionList.slice(0, 8).map((q, idx) => ({
    ...q,
    id: `q-${idx + 1}`,
  }));

  return {
    originalRequest: sourceText,
    items: verifiedItems,
    vagueTerms,
    conflicts,
    negations,
    brief,
    checklist,
    questions: prioritizedQuestions,
    metadata: {
      engine: engineLabel,
      rejectedQuotesCount,
      analyzedAt: new Date().toISOString(),
      counts: {
        confirmed: verifiedItems.filter((i) => i.status === 'confirmed').length,
        unclear: verifiedItems.filter((i) => i.status === 'unclear').length,
        missing: verifiedItems.filter((i) => i.status === 'missing').length,
      },
    },
  };
}

