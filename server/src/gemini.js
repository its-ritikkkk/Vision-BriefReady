const EXTRACTION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: {
      type: 'STRING',
      description: 'Concise consolidated factual summary of what the client currently requires.',
    },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          dimension: {
            type: 'STRING',
            enum: ['scope', 'features', 'timeline', 'budget', 'technology', 'assets'],
          },
          status: {
            type: 'STRING',
            enum: ['confirmed', 'unclear', 'missing'],
          },
          changeType: {
            type: 'STRING',
            enum: [
              'new',
              'confirmed',
              'modified',
              'contradictory',
              'superseded',
              'deferred',
              'cancelled',
              'unclear',
              'missing',
            ],
            description: 'Lifecycle classification across the conversation.',
          },
          title: { type: 'STRING' },
          detail: { type: 'STRING' },
          quote: {
            type: 'STRING',
            description: 'Exact verbatim substring copied from the referenced message. Empty string for missing items.',
          },
          sourceMessageId: {
            type: 'STRING',
            description: 'Message ID (e.g. MSG-001) containing the primary quote.',
          },
          evidence: {
            type: 'ARRAY',
            items: {
              type: 'OBJECT',
              properties: {
                messageId: { type: 'STRING' },
                quote: { type: 'STRING' },
              },
              required: ['messageId', 'quote'],
            },
          },
          previousValue: {
            type: 'STRING',
            description: 'Previous requirement value if modified or superseded, else empty string.',
          },
          changeExplanation: {
            type: 'STRING',
            description: 'How and why the requirement evolved across messages, else empty string.',
          },
          negated: { type: 'BOOLEAN' },
        },
        required: [
          'dimension',
          'status',
          'changeType',
          'title',
          'detail',
          'quote',
          'sourceMessageId',
          'evidence',
          'previousValue',
          'changeExplanation',
          'negated',
        ],
      },
    },
    timelineEvents: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          messageId: { type: 'STRING' },
          title: { type: 'STRING' },
          detail: { type: 'STRING' },
          category: {
            type: 'STRING',
            enum: ['initial', 'addition', 'modification', 'contradiction', 'cancellation', 'deferral', 'clarification'],
          },
        },
        required: ['messageId', 'title', 'detail', 'category'],
      },
    },
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          priority: {
            type: 'STRING',
            enum: ['blocker', 'important', 'polish'],
          },
          dimension: {
            type: 'STRING',
            enum: ['scope', 'features', 'timeline', 'budget', 'technology', 'assets'],
          },
          question: { type: 'STRING' },
          reason: { type: 'STRING' },
        },
        required: ['priority', 'dimension', 'question', 'reason'],
      },
    },
  },
  required: ['summary', 'items', 'timelineEvents', 'questions'],
};

const SINGLE_SYSTEM_INSTRUCTION = `You are Vision, a strict requirement analyst for freelancers and small software teams.
Your job is to audit one pasted client project request without inventing assumptions or commitments.

Rules:
1. Never assume or invent pages, features, deadlines, budgets, tech stacks, or asset responsibilities that are not explicitly written.
2. For every "confirmed" or "unclear" item, copy an EXACT verbatim substring from MSG-001 into "quote" and "evidence" (with sourceMessageId "MSG-001"). Never paraphrase quotes.
3. Mark vague or relative terms (e.g., "modern", "simple", "ASAP", "quickly", "next month", "clean", "affordable") as "unclear".
4. Respect negations (e.g., "no payments needed", "without a blog") by setting "negated": true and not listing them as requested deliverables.
5. Check all six scoping dimensions: scope, features, timeline, budget, technology, assets. If a dimension is unsettled, include a "missing" item with an empty "quote".
6. Prioritize client questions strictly: "blocker" (scope/budget/timeline/core logic blockers) before "important" (assets/tech/ownership), and "polish" (visual preferences) last. Keep questions short and ready to copy-paste to a client.`;

const CONVERSATION_SYSTEM_INSTRUCTION = `You are Vision, a strict requirement and conversation analyst for freelancers and small software teams.
You will receive a chronological sequence of client messages labeled MSG-001, MSG-002, etc.

Rules:
1. Consolidate the full conversation without silently discarding earlier messages and without inventing assumptions.
2. Deduplicate repeated requirements across messages into one item while listing ALL supporting { messageId, quote } pairs in "evidence".
3. Track requirement evolution carefully:
   - If a later message explicitly modifies an earlier requirement, set status to "confirmed" (if concrete) or "unclear" (if vague), changeType to "modified", populate "previousValue" and "changeExplanation", and cite both the earlier and updating messages in "evidence".
   - If a later message postpones or defers a feature ("added later", "phase 2", "future release", "only X for first release"), set status to "unclear", changeType to "deferred", negated to true, and explain the deferral in "changeExplanation".
   - If a later message explicitly cancels/drops an earlier requirement ("cancel", "drop", "no longer need"), set status to "unclear", changeType to "cancelled" or "superseded", negated to true, and explain what was removed.
   - If two messages conflict without a clear resolution, set status to "unclear", changeType to "contradictory", include quotes from BOTH messages in "evidence", and add a "blocker" clarification question.
   - Mark newly introduced confirmed requirements with changeType "confirmed" or "new".
4. Every "evidence" quote MUST be an EXACT verbatim substring copied from the specified "messageId". Never fabricate or paraphrase quotes.
5. Mark vague/relative terms ("modern", "simple", "ASAP", "quickly", "next month") as "unclear".
6. Check all six scoping dimensions (scope, features, timeline, budget, technology, assets) across the consolidated state; add "missing" items for unsettled dimensions.
7. Populate "timelineEvents" in chronological order (MSG-001 -> MSG-002 -> ...) explaining how project scope evolved.
8. Prioritize clarification questions strictly: "blocker" before "important", and "polish" last.`;

function formatConversationPrompt(messages) {
  return messages
    .map((m) => `[${m.id} | #${m.sequence} | ${m.timestamp}]\n${m.text}`)
    .join('\n\n---\n\n');
}

export async function extractWithGemini(input) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

  const isConversation =
    typeof input === 'object' &&
    input !== null &&
    Array.isArray(input.messages) &&
    (input.mode === 'conversation' || input.messages.length > 1);

  const userPrompt =
    typeof input === 'string'
      ? `Analyze this client project request (MSG-001):\n\n${input}`
      : isConversation
        ? `Analyze this chronological client conversation and track how requirements evolve across messages:\n\n${formatConversationPrompt(input.messages)}`
        : `Analyze this client project request (MSG-001):\n\n${input.requestText}`;

  const systemText = isConversation ? CONVERSATION_SYSTEM_INSTRUCTION : SINGLE_SYSTEM_INSTRUCTION;

  if (!apiKey) {
    return {
      ok: false,
      reason: 'GEMINI_API_KEY is not configured; using deterministic rule analyzer.',
      data: null,
    };
  }

  const tryModel = async (targetModel) => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      targetModel
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(20000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: systemText }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: EXTRACTION_SCHEMA,
        },
      }),
    });

    return response;
  };

  try {
    let activeModel = model;
    let response = await tryModel(activeModel);

    // Retry once on transient 503/429 with verified live gemini-3.5-flash fallback model
    if ((response.status === 503 || response.status === 429) && activeModel !== 'gemini-3.5-flash') {
      activeModel = 'gemini-3.5-flash';
      response = await tryModel(activeModel);
    }

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      return {
        ok: false,
        reason: `Gemini API returned HTTP ${response.status}${errText ? ': ' + errText.slice(0, 140) : ''}`,
        data: null,
      };
    }

    const payload = await response.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return {
        ok: false,
        reason: 'Gemini returned an empty response; using deterministic fallback.',
        data: null,
      };
    }

    const parsed = JSON.parse(rawText);
    return { ok: true, model: activeModel, data: parsed };
  } catch (err) {
    return {
      ok: false,
      reason: `Gemini request failed (${err.message}); using deterministic fallback.`,
      data: null,
    };
  }
}

const CLARIFICATION_QUESTIONS_SCHEMA = {
  type: 'OBJECT',
  properties: {
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          requirementCode: { type: 'STRING' },
          question: { type: 'STRING' },
          reason: { type: 'STRING' },
          priority: { type: 'STRING', enum: ['High', 'Medium', 'Low'] },
          answerType: {
            type: 'STRING',
            enum: [
              'short_text',
              'long_text',
              'single_choice',
              'multiple_choice',
              'yes_no',
              'number',
              'date',
            ],
          },
          options: {
            type: 'ARRAY',
            items: { type: 'STRING' },
          },
        },
        required: ['requirementCode', 'question', 'reason', 'priority', 'answerType', 'options'],
      },
    },
  },
  required: ['questions'],
};

export async function generateClarificationQuestionsWithGemini({
  projectSummary,
  unresolvedItems,
}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

  if (!apiKey || !Array.isArray(unresolvedItems) || unresolvedItems.length === 0) {
    return { ok: false, data: null };
  }

  const promptItems = unresolvedItems
    .map(
      (it) =>
        `- ${it.id} | dimension=${it.dimension} | status=${it.status} | title=${it.title} | source="${it.quote || 'Not specified'}" | detail=${it.detail || ''}`
    )
    .join('\n');

  const systemText = `You generate clear, non-technical client clarification questions for Vision.
Rules:
1. Map each question to an exact requirementCode from the input list.
2. Never duplicate questions for the same topic.
3. Prioritize scope, features, budget, timeline, and contradictions as "High", technology/assets as "Medium", and visual polish as "Low".
4. Choose the best answerType: date (deadlines), number (numeric budget), single_choice (mutually exclusive choices with 2-4 options), multiple_choice (selecting pages/features with 3-6 options), yes_no (binary decisions), short_text, or long_text.
5. Keep language friendly and easy for non-technical clients; do not expose internal developer jargon.`;

  const callModel = async (targetModel) => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      targetModel
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemText }] },
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: `Project summary: ${projectSummary || 'Website/software project'}\n\nUnresolved requirements:\n${promptItems}`,
              },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.15,
          responseMimeType: 'application/json',
          responseSchema: CLARIFICATION_QUESTIONS_SCHEMA,
        },
      }),
    });
  };

  try {
    let activeModel = model;
    let response = await callModel(activeModel);
    if ((response.status === 503 || response.status === 429) && activeModel !== 'gemini-3.5-flash') {
      activeModel = 'gemini-3.5-flash';
      response = await callModel(activeModel);
    }
    if (!response.ok) return { ok: false, data: null };
    const payload = await response.json();
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return { ok: false, data: null };
    return { ok: true, model: activeModel, data: JSON.parse(rawText) };
  } catch {
    return { ok: false, data: null };
  }
}
