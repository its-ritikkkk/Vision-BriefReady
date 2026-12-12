const EXTRACTION_SCHEMA = {
  type: 'OBJECT',
  properties: {
    summary: {
      type: 'STRING',
      description: 'One short factual sentence describing only what the client explicitly requested.',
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
          title: { type: 'STRING' },
          detail: { type: 'STRING' },
          quote: {
            type: 'STRING',
            description: 'Exact verbatim substring copied from the client request. Empty string for missing items.',
          },
          negated: { type: 'BOOLEAN' },
        },
        required: ['dimension', 'status', 'title', 'detail', 'quote', 'negated'],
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
  required: ['summary', 'items', 'questions'],
};

const SYSTEM_INSTRUCTION = `You are Vision, a strict requirement analyst for freelancers and small software teams.
Your job is to audit one pasted client project request without inventing assumptions or commitments.

Rules:
1. Never assume or invent pages, features, deadlines, budgets, tech stacks, or asset responsibilities that are not explicitly written.
2. For every "confirmed" or "unclear" item, copy an EXACT verbatim substring from the client message into "quote". Never paraphrase quotes.
3. Mark vague or relative terms (e.g., "modern", "simple", "ASAP", "quickly", "next month", "clean", "affordable") as "unclear".
4. Respect negations (e.g., "no payments needed", "without a blog") by setting "negated": true and not listing them as requested deliverables.
5. Check all six scoping dimensions: scope, features, timeline, budget, technology, assets. If a dimension is unsettled, include a "missing" item with an empty "quote".
6. Prioritize client questions strictly: "blocker" (scope/budget/timeline/core logic blockers) before "important" (assets/tech/ownership), and "polish" (visual preferences) last. Keep questions short and ready to copy-paste to a client.`;

export async function extractWithGemini(requestText) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-3.5-flash-lite';

  if (!apiKey) {
    return {
      ok: false,
      reason: 'GEMINI_API_KEY is not configured; using deterministic rule analyzer.',
      data: null,
    };
  }

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(15000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_INSTRUCTION }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: `Analyze this client project request:\n\n${requestText}` }],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          responseMimeType: 'application/json',
          responseSchema: EXTRACTION_SCHEMA,
        },
      }),
    });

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
    return { ok: true, model, data: parsed };
  } catch (err) {
    return {
      ok: false,
      reason: `Gemini request failed (${err.message}); using deterministic fallback.`,
      data: null,
    };
  }
}

