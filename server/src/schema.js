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
export const CHANGE_TYPES = [
  'new',
  'confirmed',
  'modified',
  'contradictory',
  'superseded',
  'deferred',
  'cancelled',
  'unclear',
  'missing',
];
export const PRIORITIES = ['blocker', 'important', 'polish'];

export const MAX_REQUEST_CHARS = 8000;
export const MAX_CONVERSATION_CHARS = 16000;
export const MAX_MESSAGES = 25;
export const MIN_REQUEST_CHARS = 5;

export function formatMessageId(index) {
  return `MSG-${String(index + 1).padStart(3, '0')}`;
}

export function validateAnalyzeInput(body) {
  if (!body || typeof body !== 'object') {
    return { valid: false, error: 'Request body must be a JSON object.' };
  }

  // Multi-message conversation mode
  if (Array.isArray(body.messages)) {
    if (body.messages.length === 0) {
      return { valid: false, error: 'Please add at least one client message to analyze.' };
    }
    if (body.messages.length > MAX_MESSAGES) {
      return {
        valid: false,
        error: `Conversation exceeds the maximum of ${MAX_MESSAGES} messages.`,
      };
    }

    const normalizedMessages = [];
    let totalChars = 0;

    for (let i = 0; i < body.messages.length; i++) {
      const msg = body.messages[i];
      if (!msg || typeof msg !== 'object' || typeof msg.text !== 'string') {
        return {
          valid: false,
          error: `Message #${i + 1} must include text.`,
        };
      }

      const trimmed = msg.text.trim();
      if (trimmed.length === 0) {
        return {
          valid: false,
          error: `Message #${i + 1} is empty. Enter message text or delete it before analyzing.`,
        };
      }
      if (trimmed.length < MIN_REQUEST_CHARS) {
        return {
          valid: false,
          error: `Message #${i + 1} is too short (minimum ${MIN_REQUEST_CHARS} characters).`,
        };
      }
      if (trimmed.length > MAX_REQUEST_CHARS) {
        return {
          valid: false,
          error: `Message #${i + 1} exceeds the ${MAX_REQUEST_CHARS} character limit.`,
        };
      }

      totalChars += trimmed.length;
      if (totalChars > MAX_CONVERSATION_CHARS) {
        return {
          valid: false,
          error: `Combined conversation exceeds the ${MAX_CONVERSATION_CHARS} character limit.`,
        };
      }

      const timestamp =
        typeof msg.timestamp === 'string' && msg.timestamp.trim()
          ? msg.timestamp.trim().slice(0, 40)
          : `Message ${i + 1}`;

      normalizedMessages.push({
        id: formatMessageId(i),
        clientId: typeof msg.id === 'string' ? msg.id : formatMessageId(i),
        sequence: i + 1,
        timestamp,
        text: trimmed,
      });
    }

    return {
      valid: true,
      mode: 'conversation',
      messages: normalizedMessages,
      requestText: normalizedMessages.map((m) => m.text).join('\n\n'),
    };
  }

  // Backward-compatible single-message mode
  const { requestText } = body;
  if (typeof requestText !== 'string') {
    return { valid: false, error: 'requestText must be a string or messages must be an array.' };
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

  return {
    valid: true,
    mode: 'single',
    messages: [
      {
        id: 'MSG-001',
        clientId: 'MSG-001',
        sequence: 1,
        timestamp: 'Message 1',
        text: trimmed,
      },
    ],
    requestText: trimmed,
  };
}

export function sanitizeExtractionPayload(raw) {
  const safe = {
    summary: typeof raw?.summary === 'string' ? raw.summary.trim() : '',
    items: [],
    questions: [],
    timelineEvents: [],
  };

  if (Array.isArray(raw?.items)) {
    for (const item of raw.items) {
      if (!item || typeof item !== 'object') continue;
      const dimension = DIMENSIONS.includes(item.dimension) ? item.dimension : 'scope';
      const status = STATUSES.includes(item.status) ? item.status : 'unclear';
      const changeType = CHANGE_TYPES.includes(item.changeType) ? item.changeType : status;
      const title = typeof item.title === 'string' ? item.title.trim() : '';
      const detail = typeof item.detail === 'string' ? item.detail.trim() : '';
      const quote = typeof item.quote === 'string' ? item.quote.trim() : '';
      const negated = Boolean(item.negated);
      const sourceMessageId =
        typeof item.sourceMessageId === 'string' ? item.sourceMessageId.trim().toUpperCase() : '';
      const previousValue =
        typeof item.previousValue === 'string' ? item.previousValue.trim() : '';
      const changeExplanation =
        typeof item.changeExplanation === 'string' ? item.changeExplanation.trim() : '';

      const evidence = [];
      if (Array.isArray(item.evidence)) {
        for (const ev of item.evidence) {
          if (!ev || typeof ev !== 'object') continue;
          const evMsgId =
            typeof ev.messageId === 'string' ? ev.messageId.trim().toUpperCase() : sourceMessageId;
          const evQuote = typeof ev.quote === 'string' ? ev.quote.trim() : '';
          if (evQuote) {
            evidence.push({ messageId: evMsgId || 'MSG-001', quote: evQuote });
          }
        }
      }
      if (evidence.length === 0 && quote) {
        evidence.push({ messageId: sourceMessageId || 'MSG-001', quote });
      }

      if (!title) continue;
      safe.items.push({
        dimension,
        status,
        changeType,
        title,
        detail,
        quote: evidence[0]?.quote || quote,
        sourceMessageId: evidence[0]?.messageId || sourceMessageId || '',
        evidence,
        previousValue,
        changeExplanation,
        negated,
      });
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

  if (Array.isArray(raw?.timelineEvents)) {
    for (const ev of raw.timelineEvents) {
      if (!ev || typeof ev !== 'object') continue;
      const messageId =
        typeof ev.messageId === 'string' ? ev.messageId.trim().toUpperCase() : 'MSG-001';
      const title = typeof ev.title === 'string' ? ev.title.trim() : '';
      const detail = typeof ev.detail === 'string' ? ev.detail.trim() : '';
      const category = typeof ev.category === 'string' ? ev.category.trim().toLowerCase() : 'update';
      if (!title) continue;
      safe.timelineEvents.push({ messageId, title, detail, category });
    }
  }

  return safe;
}
