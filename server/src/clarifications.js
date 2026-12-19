import crypto from 'node:crypto';
import { DIMENSIONS } from './schema.js';

export const CLARIFICATION_PRIORITIES = ['High', 'Medium', 'Low'];
export const ANSWER_TYPES = [
  'short_text',
  'long_text',
  'single_choice',
  'multiple_choice',
  'yes_no',
  'number',
  'date',
];

const PRIORITY_RANK = { High: 0, Medium: 1, Low: 2 };

export function generateSecureToken() {
  return crypto.randomBytes(24).toString('base64url');
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(String(token || '')).digest('hex');
}

function inferDeterministicQuestion(item) {
  const dim = item.dimension || 'scope';
  const titleLower = (item.title || '').toLowerCase();
  const quoteLower = (item.quote || '').toLowerCase();

  if (item.changeType === 'contradictory' || titleLower.includes('conflicting')) {
    if (dim === 'scope') {
      return {
        question: 'Earlier messages mention both a single-page layout and multiple pages. Which structure do you want for this release?',
        reason: item.changeExplanation || item.detail || 'Conflicting page structure statements need confirmation.',
        priority: 'High',
        answerType: 'single_choice',
        options: ['Single-page scrolling layout', 'Multi-page website', 'Recommend the best option for my goal'],
      };
    }
    return {
      question: `Could you clarify which option you want for: ${item.title}?`,
      reason: item.changeExplanation || item.detail || 'Conflicting statements in client messages.',
      priority: 'High',
      answerType: 'long_text',
      options: [],
    };
  }

  if (dim === 'timeline') {
    return {
      question: item.quote
        ? `You mentioned "${item.quote}". What exact target launch date should we plan for?`
        : 'What exact target launch date should we plan for?',
      reason: item.detail || 'A concrete date is needed to plan milestones.',
      priority: 'High',
      answerType: 'date',
      options: [],
    };
  }

  if (dim === 'budget') {
    return {
      question: 'What is your target budget (in USD, or your preferred currency) for the initial release?',
      reason: item.detail || 'Budget confirmation prevents scope mismatch.',
      priority: 'High',
      answerType: 'number',
      options: [],
    };
  }

  if (dim === 'scope') {
    if (/modern|clean|nice|sleek|minimal|simple/.test(titleLower) || /modern|clean|nice|sleek|minimal/.test(quoteLower)) {
      return {
        question: `What does "${item.quote || 'modern'}" look like to you? Please share 1–2 example websites or style preferences.`,
        reason: item.detail || 'Subjective visual terms need concrete design references.',
        priority: 'Low',
        answerType: 'long_text',
        options: [],
      };
    }
    return {
      question: 'Which pages or sections must be included in the initial launch?',
      reason: item.detail || 'Exact page deliverables are not yet confirmed.',
      priority: 'High',
      answerType: 'multiple_choice',
      options: ['Home', 'About', 'Services / Catalog', 'Pricing', 'Booking / Contact', 'Blog / FAQ'],
    };
  }

  if (dim === 'features') {
    if (/payment|razorpay|stripe/.test(titleLower)) {
      return {
        question: 'Do you need online payment processing in the first release?',
        reason: item.detail || 'Payment integration affects timeline and checkout logic.',
        priority: 'High',
        answerType: 'yes_no',
        options: [],
      };
    }
    return {
      question: 'Which interactive features are required for launch?',
      reason: item.detail || 'Functional requirements affect architecture and effort.',
      priority: 'High',
      answerType: 'multiple_choice',
      options: [
        'Contact / Inquiry Form',
        'Appointment / Booking Calendar',
        'User Accounts / Login',
        'Online Payments',
        'Admin / Content Editor (CMS)',
        'None of these',
      ],
    };
  }

  if (dim === 'assets') {
    return {
      question: 'Who will provide the written text, logo, and photos for the project?',
      reason: item.detail || 'Content ownership determines launch readiness.',
      priority: 'Medium',
      answerType: 'single_choice',
      options: [
        'We will provide all text, logo, and photos',
        'We have logo/photos but need help writing copy',
        'We need help creating both copy and visuals',
      ],
    };
  }

  // technology
  return {
    question: 'Do you already have a domain, hosting provider, or preferred platform (e.g., WordPress, Shopify, custom web app)?',
    reason: item.detail || 'Platform and hosting preferences guide technical setup.',
    priority: 'Medium',
    answerType: 'short_text',
    options: [],
  };
}

export function buildDraftClarificationQuestions({ analysis, aiQuestions = null }) {
  const items = Array.isArray(analysis?.items) ? analysis.items : [];
  const unresolvedItems = items.filter(
    (it) =>
      (it.status === 'unclear' || it.status === 'missing') &&
      it.changeType !== 'deferred' &&
      it.changeType !== 'cancelled' &&
      it.changeType !== 'superseded'
  );

  const aiByReq = new Map();
  if (Array.isArray(aiQuestions)) {
    for (const q of aiQuestions) {
      if (q && q.requirementCode && q.question) {
        aiByReq.set(q.requirementCode.toUpperCase(), q);
      }
    }
  }

  const seenQuestions = new Set();
  const seenReqCodes = new Set();
  const result = [];

  for (const item of unresolvedItems) {
    if (seenReqCodes.has(item.id)) continue;
    seenReqCodes.add(item.id);

    const aiMatch = aiByReq.get(item.id);
    const fallback = inferDeterministicQuestion(item);

    const questionText = (aiMatch?.question || fallback.question).trim();
    const dedupKey = questionText.toLowerCase();
    if (seenQuestions.has(dedupKey)) continue;
    seenQuestions.add(dedupKey);

    const priority = CLARIFICATION_PRIORITIES.includes(aiMatch?.priority)
      ? aiMatch.priority
      : fallback.priority;
    const answerType = ANSWER_TYPES.includes(aiMatch?.answerType)
      ? aiMatch.answerType
      : fallback.answerType;

    let options = Array.isArray(aiMatch?.options) && aiMatch.options.length > 0
      ? aiMatch.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 8)
      : fallback.options;

    if ((answerType === 'single_choice' || answerType === 'multiple_choice') && options.length < 2) {
      options = fallback.options.length >= 2 ? fallback.options : ['Option A', 'Option B'];
    }
    if (answerType !== 'single_choice' && answerType !== 'multiple_choice') {
      options = [];
    }

    result.push({
      questionCode: `Q-${String(result.length + 1).padStart(3, '0')}`,
      requirementCode: item.id,
      dimension: DIMENSIONS.includes(item.dimension) ? item.dimension : 'scope',
      originalSourceText: item.quote || 'Not specified in original request',
      question: questionText,
      reason: (aiMatch?.reason || fallback.reason).trim(),
      priority,
      answerType,
      options,
    });
  }

  result.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
  return result.map((q, idx) => ({
    ...q,
    questionCode: `Q-${String(idx + 1).padStart(3, '0')}`,
  }));
}

export function sanitizeQuestionsForSession(rawQuestions) {
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) {
    return { valid: false, error: 'At least one clarification question is required.' };
  }
  if (rawQuestions.length > 25) {
    return { valid: false, error: 'Maximum 25 clarification questions per session.' };
  }

  const sanitized = [];
  const seenText = new Set();

  for (let i = 0; i < rawQuestions.length; i++) {
    const q = rawQuestions[i];
    if (!q || typeof q !== 'object') continue;
    const questionText = typeof q.question === 'string' ? q.question.trim() : '';
    if (questionText.length < 5 || questionText.length > 500) {
      return {
        valid: false,
        error: `Question #${i + 1} must be between 5 and 500 characters.`,
      };
    }

    const dedup = questionText.toLowerCase();
    if (seenText.has(dedup)) continue;
    seenText.add(dedup);

    const priority = CLARIFICATION_PRIORITIES.includes(q.priority) ? q.priority : 'Medium';
    const answerType = ANSWER_TYPES.includes(q.answerType) ? q.answerType : 'short_text';
    const requirementCode =
      typeof q.requirementCode === 'string' && q.requirementCode.trim()
        ? q.requirementCode.trim().toUpperCase()
        : `REQ-${String(i + 1).padStart(3, '0')}`;
    const dimension = DIMENSIONS.includes(q.dimension) ? q.dimension : 'scope';
    const originalSourceText =
      typeof q.originalSourceText === 'string' ? q.originalSourceText.trim().slice(0, 500) : '';
    const reason = typeof q.reason === 'string' ? q.reason.trim().slice(0, 400) : '';

    let options = Array.isArray(q.options)
      ? q.options.map((o) => String(o).trim()).filter(Boolean).slice(0, 10)
      : [];

    if ((answerType === 'single_choice' || answerType === 'multiple_choice') && options.length < 2) {
      return {
        valid: false,
        error: `Question "${questionText.slice(0, 40)}..." requires at least 2 options for ${answerType}.`,
      };
    }
    if (answerType !== 'single_choice' && answerType !== 'multiple_choice') {
      options = [];
    }

    sanitized.push({
      questionCode: `Q-${String(sanitized.length + 1).padStart(3, '0')}`,
      requirementCode,
      dimension,
      originalSourceText,
      question: questionText,
      reason,
      priority,
      answerType,
      options,
    });
  }

  if (sanitized.length === 0) {
    return { valid: false, error: 'Please include at least one valid question.' };
  }

  return { valid: true, questions: sanitized };
}

export function validateSingleAnswer(questionRow, rawAnswer) {
  const type = questionRow.answer_type;
  const options = JSON.parse(questionRow.options_json || '[]');

  if (type === 'multiple_choice') {
    if (!Array.isArray(rawAnswer) || rawAnswer.length === 0) {
      return { valid: false, error: `Please select at least one option for "${questionRow.question_text}".` };
    }
    const cleaned = rawAnswer.map((v) => String(v).trim()).filter(Boolean);
    if (cleaned.length === 0) {
      return { valid: false, error: `Please select at least one option for "${questionRow.question_text}".` };
    }
    if (options.length > 0 && cleaned.some((v) => !options.includes(v))) {
      return { valid: false, error: `Invalid option selected for "${questionRow.question_text}".` };
    }
    return { valid: true, answerValue: cleaned.join(', '), answerJson: JSON.stringify(cleaned) };
  }

  if (rawAnswer === null || rawAnswer === undefined) {
    return { valid: false, error: `Please answer "${questionRow.question_text}".` };
  }

  const text = String(rawAnswer).trim();
  if (!text) {
    return { valid: false, error: `Please answer "${questionRow.question_text}".` };
  }
  if (text.length > 2000) {
    return { valid: false, error: `Answer for "${questionRow.question_text}" exceeds 2,000 characters.` };
  }

  if (type === 'yes_no') {
    const normalized = text.toLowerCase();
    if (normalized !== 'yes' && normalized !== 'no') {
      return { valid: false, error: `Please select Yes or No for "${questionRow.question_text}".` };
    }
    const formatted = normalized === 'yes' ? 'Yes' : 'No';
    return { valid: true, answerValue: formatted, answerJson: JSON.stringify(formatted) };
  }

  if (type === 'number') {
    const num = Number(text.replace(/,/g, ''));
    if (!Number.isFinite(num) || num < 0) {
      return { valid: false, error: `Please enter a valid non-negative number for "${questionRow.question_text}".` };
    }
    return { valid: true, answerValue: String(num), answerJson: JSON.stringify(num) };
  }

  if (type === 'date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(Date.parse(text))) {
      return { valid: false, error: `Please enter a valid date (YYYY-MM-DD) for "${questionRow.question_text}".` };
    }
    return { valid: true, answerValue: text, answerJson: JSON.stringify(text) };
  }

  if (type === 'single_choice' && options.length > 0 && !options.includes(text)) {
    return { valid: false, error: `Invalid choice selected for "${questionRow.question_text}".` };
  }

  return { valid: true, answerValue: text, answerJson: JSON.stringify(text) };
}

export function computeSessionStatus(sessionRow) {
  if (!sessionRow) return 'expired';
  if (sessionRow.status === 'expired') return 'expired';
  if (sessionRow.expires_at && Date.parse(sessionRow.expires_at) <= Date.now()) {
    return 'expired';
  }
  return sessionRow.status;
}

export function createClarificationStore(db) {
  const verifyOwner = (projectId, ownerToken) => {
    if (!projectId || !ownerToken) return null;
    const project = db.get('SELECT * FROM projects WHERE id = ?', [projectId]);
    if (!project) return null;
    const providedHash = hashToken(ownerToken);
    if (project.owner_token_hash !== providedHash) return null;
    return project;
  };

  const upsertProjectAndRequirements = ({
    projectId,
    ownerToken,
    projectName,
    projectDescription,
    requirements,
  }) => {
    const now = new Date().toISOString();
    let project = projectId && ownerToken ? verifyOwner(projectId, ownerToken) : null;
    let activeOwnerToken = ownerToken;

    if (projectId && !project) {
      return { error: 'Unauthorized or invalid project credentials.', status: 403 };
    }

    if (!project) {
      const newProjectId = crypto.randomUUID();
      activeOwnerToken = generateSecureToken();
      db.run(
        `INSERT INTO projects (id, name, description, owner_token_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          newProjectId,
          projectName,
          projectDescription,
          hashToken(activeOwnerToken),
          now,
          now,
        ]
      );
      project = db.get('SELECT * FROM projects WHERE id = ?', [newProjectId]);
    } else {
      db.run(
        `UPDATE projects SET name = ?, description = ?, updated_at = ? WHERE id = ?`,
        [
          String(projectName || '').trim() || project.name,
          String(projectDescription || '').trim() || project.description,
          now,
          project.id,
        ]
      );
    }

    // Sync requirements into project_requirements without erasing already-clarified approvals
    if (Array.isArray(requirements)) {
      for (const req of requirements) {
        if (!req || !req.id) continue;
        const existing = db.get(
          'SELECT * FROM project_requirements WHERE project_id = ? AND requirement_code = ?',
          [project.id, req.id]
        );
        if (!existing) {
          db.run(
            `INSERT INTO project_requirements (
              id, project_id, requirement_code, dimension, title, original_status, current_status,
              original_source_text, source_message_id, clarified_value, approved_by, approved_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '', '', NULL, ?, ?)`,
            [
              crypto.randomUUID(),
              project.id,
              req.id,
              req.dimension || 'scope',
              req.title || req.description || 'Requirement',
              req.status || 'unclear',
              req.status || 'unclear',
              req.quote || '',
              req.sourceMessageId || '',
              now,
              now,
            ]
          );
        } else if (existing.current_status !== 'clarified') {
          db.run(
            `UPDATE project_requirements
             SET dimension = ?, title = ?, original_status = ?, current_status = ?, original_source_text = ?, source_message_id = ?, updated_at = ?
             WHERE id = ?`,
            [
              req.dimension || existing.dimension,
              req.title || existing.title,
              req.status || existing.original_status,
              req.status || existing.current_status,
              req.quote || existing.original_source_text,
              req.sourceMessageId || existing.source_message_id,
              now,
              existing.id,
            ]
          );
        }
      }
    }

    return { project, ownerToken: activeOwnerToken };
  };

  const createSession = ({
    projectId,
    ownerToken,
    projectName,
    projectDescription,
    welcomeMessage,
    expiresInDays = 7,
    requirements = [],
    questions,
  }) => {
    const cleanName = String(projectName || '').trim().slice(0, 120) || 'Client Project';
    const cleanDesc = String(projectDescription || '').trim().slice(0, 500);
    const cleanWelcome =
      String(welcomeMessage || '').trim().slice(0, 600) ||
      'Please answer the questions below so we can finalize your project scope and timeline.';

    const qCheck = sanitizeQuestionsForSession(questions);
    if (!qCheck.valid) {
      return { error: qCheck.error, status: 400 };
    }

    const days = Math.min(Math.max(Number(expiresInDays) || 7, 1), 30);
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + days * 24 * 60 * 60 * 1000).toISOString();

    const projRes = upsertProjectAndRequirements({
      projectId,
      ownerToken,
      projectName: cleanName,
      projectDescription: cleanDesc,
      requirements,
    });
    if (projRes.error) return projRes;

    const { project, ownerToken: resolvedOwnerToken } = projRes;
    const publicToken = generateSecureToken();
    const sessionId = crypto.randomUUID();

    db.transaction(({ run, get, all }) => {
      run(
        `INSERT INTO clarification_sessions (
          id, project_id, public_token_hash, public_token_preview, project_name, project_summary,
          welcome_message, status, expires_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`,
        [
          sessionId,
          project.id,
          hashToken(publicToken),
          `${publicToken.slice(0, 6)}...${publicToken.slice(-4)}`,
          cleanName,
          cleanDesc,
          cleanWelcome,
          expiresAt,
          nowIso,
          nowIso,
        ]
      );

      qCheck.questions.forEach((q, idx) => {
        let targetCode = String(q.requirementCode || '').trim();
        let reqRow =
          targetCode && targetCode !== 'GENERAL'
            ? get(
                'SELECT * FROM project_requirements WHERE project_id = ? AND requirement_code = ?',
                [project.id, targetCode]
              )
            : null;
        if (!reqRow) {
          if (!targetCode || targetCode === 'GENERAL') {
            const existingCustomCount = all(
              `SELECT id FROM project_requirements WHERE project_id = ? AND requirement_code LIKE 'REQ-NEW-%'`,
              [project.id]
            ).length;
            targetCode = `REQ-NEW-${String(existingCustomCount + 1).padStart(3, '0')}`;
          }
          const reqId = crypto.randomUUID();
          run(
            `INSERT INTO project_requirements (
              id, project_id, requirement_code, dimension, title, original_status, current_status,
              original_source_text, source_message_id, clarified_value, approved_by, approved_at, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 'unclear', 'unclear', ?, '', '', '', NULL, ?, ?)`,
            [
              reqId,
              project.id,
              targetCode,
              q.dimension,
              q.question.slice(0, 120),
              q.originalSourceText || '',
              nowIso,
              nowIso,
            ]
          );
          reqRow = { id: reqId, requirement_code: targetCode };
        }

        run(
          `INSERT INTO clarification_questions (
            id, session_id, project_id, question_code, requirement_id, requirement_code,
            dimension, original_source_text, question_text, reason, priority, answer_type,
            options_json, round_number, sort_order, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
          [
            crypto.randomUUID(),
            sessionId,
            project.id,
            q.questionCode,
            reqRow.id,
            reqRow.requirement_code,
            q.dimension,
            q.originalSourceText,
            q.question,
            q.reason,
            q.priority,
            q.answerType,
            JSON.stringify(q.options),
            idx + 1,
            nowIso,
          ]
        );
      });
    });

    return {
      status: 201,
      data: {
        projectId: project.id,
        ownerToken: resolvedOwnerToken,
        sessionId,
        publicToken,
        dashboard: getProjectDashboard(project.id, resolvedOwnerToken),
      },
    };
  };

  const getPublicSession = (publicToken) => {
    if (!publicToken || typeof publicToken !== 'string') {
      return { error: 'Invalid clarification link.', status: 404 };
    }
    const session = db.get(
      'SELECT * FROM clarification_sessions WHERE public_token_hash = ?',
      [hashToken(publicToken.trim())]
    );
    if (!session) {
      return { error: 'Clarification link not found or invalid.', status: 404 };
    }

    const effectiveStatus = computeSessionStatus(session);
    if (effectiveStatus === 'expired') {
      return {
        error: 'This clarification link has expired. Please request a new link from the project owner.',
        status: 410,
      };
    }

    const questions = db.all(
      `SELECT q.id, q.question_code, q.question_text, q.reason, q.priority, q.answer_type,
              q.options_json, q.round_number, q.sort_order,
              r.id AS response_id, r.answer_value, r.answer_json, r.status AS response_status,
              r.rejection_reason, r.submitted_at
       FROM clarification_questions q
       LEFT JOIN client_responses r ON r.question_id = q.id
       WHERE q.session_id = ?
       ORDER BY q.round_number ASC, q.sort_order ASC`,
      [session.id]
    );

    // Explicitly strip internal requirement IDs, project IDs, source quotes, and owner tokens!
    return {
      status: 200,
      data: {
        projectName: session.project_name,
        projectSummary: session.project_summary,
        welcomeMessage: session.welcome_message,
        sessionStatus: effectiveStatus,
        expiresAt: session.expires_at,
        questions: questions.map((q) => ({
          id: q.id,
          questionCode: q.question_code,
          question: q.question_text,
          reason: q.reason,
          priority: q.priority,
          answerType: q.answer_type,
          options: JSON.parse(q.options_json || '[]'),
          roundNumber: q.round_number,
          answered: Boolean(q.response_id),
          submittedAnswer: q.response_id
            ? {
                value: q.answer_value,
                status: q.response_status,
                rejectionReason: q.rejection_reason,
                submittedAt: q.submitted_at,
              }
            : null,
        })),
      },
    };
  };

  const submitPublicResponses = (publicToken, { clientName = '', answers }) => {
    if (!publicToken || typeof publicToken !== 'string') {
      return { error: 'Invalid clarification link.', status: 404 };
    }
    const session = db.get(
      'SELECT * FROM clarification_sessions WHERE public_token_hash = ?',
      [hashToken(publicToken.trim())]
    );
    if (!session) {
      return { error: 'Clarification link not found or invalid.', status: 404 };
    }

    const effectiveStatus = computeSessionStatus(session);
    if (effectiveStatus === 'expired') {
      return { error: 'This clarification link has expired.', status: 410 };
    }

    if (!answers || typeof answers !== 'object') {
      return { error: 'answers object is required.', status: 400 };
    }

    const sessionQuestions = db.all(
      `SELECT q.*, r.id AS existing_response_id
       FROM clarification_questions q
       LEFT JOIN client_responses r ON r.question_id = q.id
       WHERE q.session_id = ?
       ORDER BY q.round_number ASC, q.sort_order ASC`,
      [session.id]
    );

    const unansweredQuestions = sessionQuestions.filter((q) => !q.existing_response_id);
    if (unansweredQuestions.length === 0) {
      return {
        error: 'All questions in this session have already been submitted and cannot be modified.',
        status: 409,
      };
    }

    // Check if client attempted to modify already submitted questions
    for (const q of sessionQuestions) {
      if (q.existing_response_id && Object.prototype.hasOwnProperty.call(answers, q.id)) {
        return {
          error: `Question ${q.question_code} was already submitted and cannot be modified.`,
          status: 409,
        };
      }
    }

    const hasNonEmptyAnswer = (rawVal) => {
      if (Array.isArray(rawVal)) return rawVal.length > 0;
      if (rawVal === undefined || rawVal === null) return false;
      return String(rawVal).trim().length > 0;
    };

    const validatedEntries = [];
    for (const q of unansweredQuestions) {
      if (!Object.prototype.hasOwnProperty.call(answers, q.id) || !hasNonEmptyAnswer(answers[q.id])) {
        // Partial submission allowed: unanswered questions stay Pending Client Response
        continue;
      }
      const check = validateSingleAnswer(q, answers[q.id]);
      if (!check.valid) {
        return { error: check.error, status: 400 };
      }
      validatedEntries.push({
        question: q,
        answerValue: check.answerValue,
        answerJson: check.answerJson,
      });
    }

    if (validatedEntries.length === 0) {
      return {
        error: 'Please provide an answer for at least one clarification question before submitting.',
        status: 400,
      };
    }

    const remainingPendingCount = unansweredQuestions.length - validatedEntries.length;
    const nextSessionStatus = remainingPendingCount === 0 ? 'submitted' : 'active';
    const cleanClientName = String(clientName || '').trim().slice(0, 80);
    const nowIso = new Date().toISOString();

    db.transaction(({ run }) => {
      for (const entry of validatedEntries) {
        run(
          `INSERT INTO client_responses (
            id, session_id, project_id, question_id, requirement_id, answer_value,
            answer_json, client_name, status, rejection_reason, submitted_at, reviewed_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending_review', '', ?, NULL)`,
          [
            crypto.randomUUID(),
            session.id,
            session.project_id,
            entry.question.id,
            entry.question.requirement_id,
            entry.answerValue,
            entry.answerJson,
            cleanClientName,
            nowIso,
          ]
        );
      }

      run(
        `UPDATE clarification_sessions SET status = ?, updated_at = ? WHERE id = ?`,
        [nextSessionStatus, nowIso, session.id]
      );
    });

    return {
      status: 201,
      data: {
        submittedCount: validatedEntries.length,
        pendingClientCount: remainingPendingCount,
        sessionStatus: nextSessionStatus,
        submittedAt: nowIso,
      },
    };
  };

  const getProjectDashboard = (projectId, ownerToken) => {
    const project = verifyOwner(projectId, ownerToken);
    if (!project) return null;

    const requirements = db.all(
      'SELECT * FROM project_requirements WHERE project_id = ? ORDER BY requirement_code ASC',
      [project.id]
    );
    const sessions = db.all(
      'SELECT * FROM clarification_sessions WHERE project_id = ? ORDER BY created_at DESC',
      [project.id]
    );
    const questions = db.all(
      `SELECT q.*, req.title AS requirement_title, req.current_status AS requirement_status,
              req.original_source_text AS req_source_text, req.clarified_value, req.approved_by, req.approved_at
       FROM clarification_questions q
       JOIN project_requirements req ON req.id = q.requirement_id
       WHERE q.project_id = ?
       ORDER BY q.round_number ASC, q.sort_order ASC`,
      [project.id]
    );
    const responses = db.all(
      `SELECT r.*, q.question_code, q.question_text, q.priority, q.answer_type,
              q.original_source_text, q.requirement_code, q.dimension,
              req.title AS requirement_title, req.current_status AS requirement_status
       FROM client_responses r
       JOIN clarification_questions q ON q.id = r.question_id
       JOIN project_requirements req ON req.id = r.requirement_id
       WHERE r.project_id = ?
       ORDER BY r.submitted_at DESC`,
      [project.id]
    );
    const history = db.all(
      `SELECT h.*, q.question_code, q.question_text, req.requirement_code, req.title AS requirement_title
       FROM approval_history h
       JOIN clarification_questions q ON q.id = h.question_id
       JOIN project_requirements req ON req.id = h.requirement_id
       WHERE h.project_id = ?
       ORDER BY h.created_at DESC`,
      [project.id]
    );

    const unresolvedCount = requirements.filter(
      (r) => r.current_status === 'unclear' || r.current_status === 'missing'
    ).length;

    const stats = {
      unresolvedRequirements: unresolvedCount,
      clarifiedRequirements: requirements.filter((r) => r.current_status === 'clarified').length,
      questionsShared: questions.length,
      questionsAnswered: responses.length,
      awaitingApproval: responses.filter((r) => r.status === 'pending_review').length,
      approvedCount: responses.filter((r) => r.status === 'approved').length,
      rejectedCount: responses.filter((r) => r.status === 'rejected').length,
    };

    return {
      project: {
        id: project.id,
        name: project.name,
        description: project.description,
        createdAt: project.created_at,
      },
      stats,
      requirements: requirements.map((r) => ({
        id: r.id,
        requirementCode: r.requirement_code,
        dimension: r.dimension,
        title: r.title,
        originalStatus: r.original_status,
        currentStatus: r.current_status,
        originalSourceText: r.original_source_text,
        sourceMessageId: r.source_message_id,
        clarifiedValue: r.clarified_value,
        approvedBy: r.approved_by,
        approvedAt: r.approved_at,
      })),
      sessions: sessions.map((s) => ({
        id: s.id,
        projectName: s.project_name,
        status: computeSessionStatus(s),
        tokenPreview: s.public_token_preview,
        expiresAt: s.expires_at,
        createdAt: s.created_at,
        updatedAt: s.updated_at,
      })),
      questions: questions.map((q) => ({
        id: q.id,
        sessionId: q.session_id,
        questionCode: q.question_code,
        requirementId: q.requirement_id,
        requirementCode: q.requirement_code,
        requirementTitle: q.requirement_title,
        requirementStatus: q.requirement_status,
        dimension: q.dimension,
        originalSourceText: q.original_source_text || q.req_source_text,
        question: q.question_text,
        reason: q.reason,
        priority: q.priority,
        answerType: q.answer_type,
        options: JSON.parse(q.options_json || '[]'),
        roundNumber: q.round_number,
      })),
      responses: responses.map((r) => ({
        id: r.id,
        sessionId: r.session_id,
        questionId: r.question_id,
        questionCode: r.question_code,
        question: r.question_text,
        requirementId: r.requirement_id,
        requirementCode: r.requirement_code,
        requirementTitle: r.requirement_title,
        requirementStatus: r.requirement_status,
        dimension: r.dimension,
        originalSourceText: r.original_source_text,
        priority: r.priority,
        answerType: r.answer_type,
        answerValue: r.answer_value,
        clientName: r.client_name,
        status: r.status,
        rejectionReason: r.rejection_reason,
        submittedAt: r.submitted_at,
        reviewedAt: r.reviewed_at,
      })),
      history: history.map((h) => ({
        id: h.id,
        action: h.action,
        actor: h.actor,
        note: h.note,
        questionCode: h.question_code,
        requirementCode: h.requirement_code,
        requirementTitle: h.requirement_title,
        previousStatus: h.previous_status,
        newStatus: h.new_status,
        createdAt: h.created_at,
      })),
    };
  };

  const reviewResponse = ({
    projectId,
    ownerToken,
    sessionId,
    responseId,
    decision,
    reason = '',
    approverName = 'Project Owner',
  }) => {
    const project = verifyOwner(projectId, ownerToken);
    if (!project) return { error: 'Unauthorized.', status: 403 };

    if (decision !== 'approve' && decision !== 'reject') {
      return { error: 'decision must be "approve" or "reject".', status: 400 };
    }

    const resp = db.get(
      `SELECT r.*, q.requirement_id, req.current_status AS req_current_status
       FROM client_responses r
       JOIN clarification_questions q ON q.id = r.question_id
       JOIN project_requirements req ON req.id = r.requirement_id
       WHERE r.id = ? AND r.session_id = ? AND r.project_id = ?`,
      [responseId, sessionId, project.id]
    );
    if (!resp) {
      return { error: 'Response not found for this project/session.', status: 404 };
    }

    const nowIso = new Date().toISOString();
    const cleanActor = String(approverName || 'Project Owner').trim().slice(0, 60) || 'Project Owner';
    const cleanReason = String(reason || '').trim().slice(0, 400);

    db.transaction(({ run, get, all }) => {
      if (decision === 'approve') {
        run(
          `UPDATE client_responses SET status = 'approved', rejection_reason = '', reviewed_at = ? WHERE id = ?`,
          [nowIso, resp.id]
        );
        run(
          `UPDATE project_requirements
           SET current_status = 'clarified', clarified_value = ?, approved_by = ?, approved_at = ?, updated_at = ?
           WHERE id = ? AND project_id = ?`,
          [resp.answer_value, cleanActor, nowIso, nowIso, resp.requirement_id, project.id]
        );
        run(
          `INSERT INTO approval_history (
            id, project_id, session_id, question_id, response_id, requirement_id,
            action, actor, note, previous_status, new_status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'approved', ?, ?, ?, 'clarified', ?)`,
          [
            crypto.randomUUID(),
            project.id,
            sessionId,
            resp.question_id,
            resp.id,
            resp.requirement_id,
            cleanActor,
            `Approved client clarification: "${resp.answer_value}"`,
            resp.req_current_status,
            nowIso,
          ]
        );
      } else {
        run(
          `UPDATE client_responses SET status = 'rejected', rejection_reason = ?, reviewed_at = ? WHERE id = ?`,
          [cleanReason, nowIso, resp.id]
        );
        // Original unresolved requirement remains unchanged
        run(
          `INSERT INTO approval_history (
            id, project_id, session_id, question_id, response_id, requirement_id,
            action, actor, note, previous_status, new_status, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'rejected', ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            project.id,
            sessionId,
            resp.question_id,
            resp.id,
            resp.requirement_id,
            cleanActor,
            cleanReason || 'Response rejected; original unresolved status kept.',
            resp.req_current_status,
            resp.req_current_status,
            nowIso,
          ]
        );
      }

      // Update session status to completed if all questions are answered and none remain pending_review
      const sessionRow = get('SELECT * FROM clarification_sessions WHERE id = ?', [sessionId]);
      if (sessionRow && computeSessionStatus(sessionRow) !== 'expired') {
        const totalQuestions = all(
          'SELECT id FROM clarification_questions WHERE session_id = ?',
          [sessionId]
        ).length;
        const sessionResponses = all(
          'SELECT status FROM client_responses WHERE session_id = ?',
          [sessionId]
        );
        const pendingCount = sessionResponses.filter((r) => r.status === 'pending_review').length;
        const allAnswered = sessionResponses.length >= totalQuestions;

        if (allAnswered && pendingCount === 0) {
          run(
            `UPDATE clarification_sessions SET status = 'completed', updated_at = ? WHERE id = ?`,
            [nowIso, sessionId]
          );
        }
      }
    });

    return { status: 200, data: getProjectDashboard(project.id, ownerToken) };
  };

  const requestFollowUp = ({
    projectId,
    ownerToken,
    sessionId,
    requirementId,
    question,
    reason = '',
    priority = 'High',
    answerType = 'short_text',
    options = [],
    actor = 'Project Owner',
  }) => {
    const project = verifyOwner(projectId, ownerToken);
    if (!project) return { error: 'Unauthorized.', status: 403 };

    const session = db.get(
      'SELECT * FROM clarification_sessions WHERE id = ? AND project_id = ?',
      [sessionId, project.id]
    );
    if (!session) return { error: 'Clarification session not found.', status: 404 };
    if (computeSessionStatus(session) === 'expired') {
      return { error: 'Cannot add follow-up to an expired link.', status: 400 };
    }

    const reqRow = db.get(
      'SELECT * FROM project_requirements WHERE id = ? AND project_id = ?',
      [requirementId, project.id]
    );
    if (!reqRow) return { error: 'Requirement not found for this project.', status: 404 };

    const check = sanitizeQuestionsForSession([
      {
        requirementCode: reqRow.requirement_code,
        dimension: reqRow.dimension,
        originalSourceText: reqRow.original_source_text,
        question,
        reason,
        priority,
        answerType,
        options,
      },
    ]);
    if (!check.valid) return { error: check.error, status: 400 };

    const existingQuestions = db.all(
      'SELECT round_number, sort_order FROM clarification_questions WHERE session_id = ?',
      [session.id]
    );
    const maxRound = existingQuestions.reduce((m, q) => Math.max(m, q.round_number), 1);
    const nextOrder = existingQuestions.length + 1;
    const questionCode = `Q-${String(nextOrder).padStart(3, '0')}`;
    const qSpec = check.questions[0];
    const nowIso = new Date().toISOString();
    const newQuestionId = crypto.randomUUID();

    db.transaction(({ run }) => {
      run(
        `INSERT INTO clarification_questions (
          id, session_id, project_id, question_code, requirement_id, requirement_code,
          dimension, original_source_text, question_text, reason, priority, answer_type,
          options_json, round_number, sort_order, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          newQuestionId,
          session.id,
          project.id,
          questionCode,
          reqRow.id,
          reqRow.requirement_code,
          reqRow.dimension,
          reqRow.original_source_text,
          qSpec.question,
          qSpec.reason,
          qSpec.priority,
          qSpec.answerType,
          JSON.stringify(qSpec.options),
          maxRound + 1,
          nextOrder,
          nowIso,
        ]
      );

      run(
        `UPDATE clarification_sessions SET status = 'active', updated_at = ? WHERE id = ?`,
        [nowIso, session.id]
      );

      run(
        `INSERT INTO approval_history (
          id, project_id, session_id, question_id, response_id, requirement_id,
          action, actor, note, previous_status, new_status, created_at
        ) VALUES (?, ?, ?, ?, NULL, ?, 'follow_up_requested', ?, ?, ?, ?, ?)`,
        [
          crypto.randomUUID(),
          project.id,
          session.id,
          newQuestionId,
          reqRow.id,
          String(actor || 'Project Owner').slice(0, 60),
          qSpec.question,
          reqRow.current_status,
          reqRow.current_status,
          nowIso,
        ]
      );
    });

    return { status: 201, data: getProjectDashboard(project.id, ownerToken) };
  };

  const expireSession = ({ projectId, ownerToken, sessionId }) => {
    const project = verifyOwner(projectId, ownerToken);
    if (!project) return { error: 'Unauthorized.', status: 403 };
    const session = db.get(
      'SELECT * FROM clarification_sessions WHERE id = ? AND project_id = ?',
      [sessionId, project.id]
    );
    if (!session) return { error: 'Session not found.', status: 404 };

    const nowIso = new Date().toISOString();
    db.run(
      `UPDATE clarification_sessions SET status = 'expired', updated_at = ? WHERE id = ?`,
      [nowIso, session.id]
    );
    return { status: 200, data: getProjectDashboard(project.id, ownerToken) };
  };

  return {
    createSession,
    getProjectDashboard,
    getPublicSession,
    submitPublicResponses,
    reviewResponse,
    requestFollowUp,
    expireSession,
  };
}
