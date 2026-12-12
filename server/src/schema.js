export const DIMENSIONS = [
  'scope',
  'features',
  'timeline',
  'budget',
  'technology',
  'assets',
];

export const DIMENSION_LABELS = {
  scope: 'Scope & Pages',
  features: 'Features & Logic',
  timeline: 'Timeline & Deadlines',
  budget: 'Budget & Pricing',
  technology: 'Technology & Hosting',
  assets: 'Content & Assets',
};

export const STATUSES = ['confirmed', 'unclear', 'missing'];
export const PRIORITIES = ['blocker', 'important', 'polish'];

export const MAX_REQUEST_CHARS = 8000;
export const MIN_REQUEST_CHARS = 5;

export function validateAnalyzeInput(body) {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }

  const { requestText } = body;
  if (typeof requestText !== 'string') {
    return { valid: false, error: 'requestText must be a string.' };
  }

  const trimmed = requestText.trim();
  if (trimmed.length < MIN_REQUEST_CHARS) {
    return {
      valid: false,
      error: `Please paste a project request (at least ${MIN_REQUEST_CHARS} characters).`,
    };
  }

  if (trimmed.length > MAX_REQUEST_CHARS) {
    return {
      valid: false,
      error: `Project request exceeds the ${MAX_REQUEST_CHARS} character limit.`,
    };
  }

  return { valid: true, requestText: trimmed };
}

export function sanitizeExtractionPayload(raw) {
  const safe = {
    summary: typeof raw?.summary === 'string' ? raw.summary.trim() : '',
    items: [],
    questions: [],
  };

  if (Array.isArray(raw?.items)) {
    for (const item of raw.items) {
      if (!item || typeof item !== 'object') continue;
      const dimension = DIMENSIONS.includes(item.dimension) ? item.dimension : 'scope';
      const status = STATUSES.includes(item.status) ? item.status : 'unclear';
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      const detail = typeof item.detail === 'string' ? item.detail.trim() : '';
      const quote = typeof item.quote === 'string' ? item.quote.trim() : '';
      const negated = Boolean(item.negated);

      if (!title) continue;
      safe.items.push({ dimension, status, title, detail, quote, negated });
    }
  }

  if (Array.isArray(raw?.questions)) {
    for (const q of raw.questions) {
      if (!q || typeof q !== 'object') continue;
      const priority = PRIORITIES.includes(q.priority) ? q.priority : 'important';
      const dimension = DIMENSIONS.includes(q.dimension) ? q.dimension : 'scope';
      const question = typeof q.question === 'string' ? q.question.trim() : '';
      const reason = typeof q.reason === 'string' ? q.reason.trim() : '';

      if (!question) continue;
      safe.questions.push({ priority, dimension, question, reason });
    }
  }

  return safe;
}

