import crypto from 'node:crypto';
import { DIMENSION_LABELS } from './schema.js';
import { generateSecureToken, hashToken } from './clarifications.js';

const DELIVERABLE_STATUSES = ['Pending', 'In Progress', 'Completed'];
const ACCEPTANCE_STATUSES = ['Pending', 'In Progress', 'Completed'];

function cleanClarifiedTitle(req) {
  const baseTitle = String(req.title || req.requirement_code || '').trim();
  const clarified = String(req.clarified_value || '').trim();
  if (!clarified) return baseTitle;

  const cleaned = baseTitle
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

  const label = cleaned || DIMENSION_LABELS[req.dimension] || req.requirement_code || 'Requirement';
  return `${label}: ${clarified}`;
}

function generateDeliverableSpec(req) {
  const isClarified = req.current_status === 'clarified' && Boolean(req.clarified_value);
  const title = isClarified ? cleanClarifiedTitle(req) : String(req.title || 'Deliverable').trim();
  const description = isClarified
    ? `Owner-approved specification: ${req.clarified_value}${req.original_source_text ? ` (Original note: "${req.original_source_text}")` : ''}`
    : req.original_source_text
      ? `Based on source: "${req.original_source_text}"`
      : title;
  const acceptanceCriteria = isClarified
    ? `Verified implementation matching ${req.requirement_code}: ${req.clarified_value}`
    : `Verified implementation matching ${req.requirement_code}`;
  return { title, description, acceptanceCriteria };
}

function generateAcceptanceSpec(req) {
  const val = String(req.clarified_value || '').trim();
  const rawTitle = cleanClarifiedTitle(req);
  const primaryText = `${rawTitle} ${val}`.toLowerCase();
  const fullText = `${rawTitle} ${req.original_source_text || ''} ${val}`.toLowerCase();

  const matchFeature = (text) => {
    if (/\b(?:gps|tracking|track order|order status|location|map)\b/.test(text)) {
      return {
        criterion: val
          ? `Order tracking delivers ${val} accurately for active customer orders.`
          : `Order tracking updates display accurate customer order status transitions.`,
        verificationMethod: 'Test order status updates and tracking visibility across states.',
      };
    }
    if (/\b(?:payment|gateway|razorpay|paypal|stripe|checkout|cod|cash on delivery)\b/.test(text)) {
      return {
        criterion: val
          ? `Online checkout and payment workflow supports ${val} reliably with confirmation.`
          : `Checkout payment flow (${rawTitle}) processes transactions and handles errors cleanly.`,
        verificationMethod: 'Run end-to-end payment gateway sandbox and confirmation tests.',
      };
    }
    if (/\b(?:cart|order confirmation|place order)\b/.test(text)) {
      return {
        criterion: 'Customers can manage cart items, submit orders, and receive confirmation.',
        verificationMethod: 'Execute end-to-end cart manipulation and order placement QA tests.',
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
        criterion: 'Users can successfully register, log in, and access authenticated features.',
        verificationMethod: 'Test user registration, login validation, and session flows.',
      };
    }
    return null;
  };

  if (req.dimension === 'technology') {
    return {
      criterion: val
        ? `Application architecture and deployment align with approved stack: ${val}.`
        : `Implementation conforms to specified technology requirement (${rawTitle}).`,
      verificationMethod: 'Audit repository stack, dependencies, and hosting configuration.',
    };
  }
  if (req.dimension === 'budget') {
    return {
      criterion: val
        ? `Delivered project scope and milestones remain within approved budget (${val}).`
        : `Delivered scope aligns with approved budget constraint (${rawTitle}).`,
      verificationMethod: 'Milestone billing and commercial scope sign-off.',
    };
  }
  if (req.dimension === 'timeline') {
    return {
      criterion: val
        ? `Production release and handover complete on or before target date (${val}).`
        : `Project milestones complete within confirmed delivery timeline (${rawTitle}).`,
      verificationMethod: 'Schedule milestone review and final launch sign-off.',
    };
  }
  if (req.dimension === 'assets') {
    return {
      criterion: val
        ? `Content and visual assets (${val}) are integrated accurately across views.`
        : `Confirmed content and branding assets (${rawTitle}) are reviewed and placed.`,
      verificationMethod: 'Content & brand visual QA review before release.',
    };
  }

  const matched = matchFeature(primaryText);
  if (matched) return matched;

  return {
    criterion: val
      ? `${rawTitle} works as specified and meets owner-approved clarification.`
      : `${rawTitle} is implemented according to the confirmed project brief.`,
    verificationMethod: 'Functional QA review and owner acceptance sign-off.',
  };
}

function buildLiveProjectSummary({
  projectName,
  confirmedRequirements = [],
  unresolvedRequirements = [],
  baseDescription = '',
}) {
  const cleanedSentences = String(baseDescription || '')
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
    );

  const uniqueSentences = [...new Set(cleanedSentences)];
  let leadTopic = uniqueSentences.slice(0, 2).join(' ').trim();
  if (
    !leadTopic ||
    /^(?:It also includes|Also,|Additionally,|Furthermore,|Moreover,)\b/i.test(leadTopic)
  ) {
    const scopeParts = confirmedRequirements
      .filter((r) => r.dimension === 'scope' || r.dimension === 'features')
      .slice(0, 4)
      .map((r) => r.description);
    const opener = `${projectName || 'This project'} covers verified project requirements`;
    leadTopic =
      scopeParts.length > 0 ? `${opener}: ${scopeParts.join('; ')}.` : `${opener}.`;
  }

  const clarifiedItems = confirmedRequirements.filter((r) => r.currentStatus === 'clarified');
  const confirmedOnly = confirmedRequirements.filter((r) => r.currentStatus === 'confirmed');

  const cleanEnd = (txt) => String(txt || '').replace(/\.+$/, '').trim();

  const parts = [leadTopic];
  if (clarifiedItems.length > 0) {
    parts.push(
      `Approved decisions: ${clarifiedItems.map((c) => cleanEnd(c.description)).join('; ')}.`
    );
  }
  if (confirmedOnly.length > 0 && clarifiedItems.length === 0) {
    parts.push(
      `Confirmed scope includes ${confirmedOnly
        .slice(0, 4)
        .map((c) => cleanEnd(c.description))
        .join('; ')}.`
    );
  }
  if (unresolvedRequirements.length > 0) {
    parts.push(
      `Pending confirmation (${unresolvedRequirements.length}): ${unresolvedRequirements
        .map((u) => cleanEnd(u.description))
        .join('; ')}.`
    );
  } else if (confirmedRequirements.length > 0) {
    parts.push('All identified requirements are confirmed or owner-approved.');
  }

  return parts.join(' ').replace(/\.{2,}/g, '.');
}

function buildLiveScopeSummary(confirmedRequirements = []) {
  const scopeItems = confirmedRequirements.filter(
    (r) =>
      r.dimension === 'scope' ||
      r.dimension === 'features' ||
      r.dimension === 'technology'
  );
  if (scopeItems.length > 0) {
    return scopeItems.map((r) => r.description).join('; ');
  }
  if (confirmedRequirements.length > 0) {
    return confirmedRequirements.map((r) => r.description).join('; ');
  }
  return 'To be confirmed';
}

function sha256(str) {
  return crypto.createHash('sha256').update(str).digest('hex');
}

function safeParseJson(str, fallback) {
  try {
    return str ? JSON.parse(str) : fallback;
  } catch {
    return fallback;
  }
}

function mapRequirementStatusLabel(req) {
  if (req.current_status === 'clarified') return 'Clarified (Owner-Approved)';
  if (req.current_status === 'confirmed') return 'Confirmed';
  if (req.current_status === 'missing') return 'Missing';
  return 'Unclear';
}

function suggestedActionForUnresolved(req) {
  if (req.current_status === 'missing') {
    return `Send clarification question for ${DIMENSION_LABELS[req.dimension] || req.dimension} and obtain owner approval before development.`;
  }
  return `Clarify ambiguous wording (${req.original_source_text ? `"${req.original_source_text}"` : 'open point'}) with the client.`;
}

function computeSnapshotContentHash(snapshot) {
  // Hash only meaningful documentation content (exclude volatile version/timestamps)
  const stable = {
    overview: {
      projectName: snapshot.overview.projectName,
      projectDescription: snapshot.overview.projectDescription,
      objectives: snapshot.overview.objectives,
      scope: snapshot.overview.scope,
    },
    confirmedRequirements: snapshot.confirmedRequirements,
    unresolvedRequirements: snapshot.unresolvedRequirements,
    sourceEvidence: snapshot.sourceEvidence,
    approvedClarifications: snapshot.approvedClarifications,
    pendingAndRejectedClarifications: snapshot.pendingAndRejectedClarifications,
    deliverables: snapshot.deliverables.map((d) => ({
      requirementCode: d.requirementCode,
      title: d.title,
      description: d.description,
      status: d.status,
      acceptanceCriteria: d.acceptanceCriteria,
    })),
    acceptanceChecklist: snapshot.acceptanceChecklist.map((a) => ({
      requirementCode: a.requirementCode,
      criterion: a.criterion,
      verificationMethod: a.verificationMethod,
      status: a.status,
    })),
    decisionsAndScopeNotes: snapshot.decisionsAndScopeNotes,
  };
  return sha256(JSON.stringify(stable));
}

export function createDocumentationStore(db) {
  const verifyOwner = (projectId, ownerToken) => {
    if (!projectId || !ownerToken) return null;
    const project = db.get('SELECT * FROM projects WHERE id = ?', [projectId]);
    if (!project) return null;
    if (project.owner_token_hash !== hashToken(ownerToken)) return null;
    return project;
  };

  const ensureProjectAndSyncAnalysis = ({
    projectId,
    ownerToken,
    projectName,
    projectDescription,
    analysis,
    preferences = {},
  }) => {
    const now = new Date().toISOString();
    let project = projectId && ownerToken ? verifyOwner(projectId, ownerToken) : null;
    let resolvedOwnerToken = ownerToken;

    if (projectId && !project) {
      return { error: 'Unauthorized or invalid project credentials.', status: 403 };
    }

    const cleanName =
      String(projectName || '').trim().slice(0, 140) ||
      project?.name ||
      'Vision Project Brief';
    const cleanDesc =
      String(projectDescription || '').trim().slice(0, 800) ||
      project?.description ||
      analysis?.projectSummary ||
      analysis?.brief?.projectSummary ||
      '';

    if (!project) {
      const newProjectId = crypto.randomUUID();
      resolvedOwnerToken = generateSecureToken();
      db.run(
        `INSERT INTO projects (id, name, description, owner_token_hash, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [newProjectId, cleanName, cleanDesc, hashToken(resolvedOwnerToken), now, now]
      );
      project = db.get('SELECT * FROM projects WHERE id = ?', [newProjectId]);
    } else if (projectName || projectDescription) {
      db.run(
        `UPDATE projects SET name = ?, description = ?, updated_at = ? WHERE id = ?`,
        [cleanName, cleanDesc, now, project.id]
      );
      project = db.get('SELECT * FROM projects WHERE id = ?', [project.id]);
    }

    // Sync requirements from analysis if provided (without overwriting clarified approvals!)
    const items = Array.isArray(analysis?.items) ? analysis.items : [];
    for (const item of items) {
      if (!item || !item.id) continue;
      const existing = db.get(
        'SELECT * FROM project_requirements WHERE project_id = ? AND requirement_code = ?',
        [project.id, item.id]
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
            item.id,
            item.dimension || 'scope',
            item.title || item.description || 'Requirement',
            item.status || 'unclear',
            item.status || 'unclear',
            item.quote || '',
            item.sourceMessageId || '',
            now,
            now,
          ]
        );
      } else if (existing.current_status !== 'clarified') {
        db.run(
          `UPDATE project_requirements
           SET dimension = ?, title = ?, original_status = ?, current_status = ?,
               original_source_text = ?, source_message_id = ?, updated_at = ?
           WHERE id = ?`,
          [
            item.dimension || existing.dimension,
            item.title || existing.title,
            item.status || existing.original_status,
            item.status || existing.current_status,
            item.quote || existing.original_source_text,
            item.sourceMessageId || existing.source_message_id,
            now,
            existing.id,
          ]
        );
      }
    }

    // Merge and persist document preferences (objectives, scope, assumptions, exclusions)
    const existingSettings = db.get(
      'SELECT * FROM project_document_settings WHERE project_id = ?',
      [project.id]
    );
    const currentPrefs = safeParseJson(existingSettings?.documentation_preferences, {});
    const derivedExclusions = items
      .filter(
        (it) =>
          it.negated ||
          it.changeType === 'cancelled' ||
          it.changeType === 'deferred' ||
          it.changeType === 'superseded'
      )
      .map((it) => `${it.title}${it.changeExplanation ? ` (${it.changeExplanation})` : ''}`);

    const nextPrefs = {
      objectives:
        typeof preferences.objectives === 'string' && preferences.objectives.trim()
          ? preferences.objectives.trim()
          : currentPrefs.objectives ||
            'Deliver verified project scope based strictly on confirmed and owner-approved requirements.',
      customScope:
        typeof preferences.scope === 'string' && preferences.scope.trim()
          ? preferences.scope.trim()
          : currentPrefs.customScope || '',
      assumptions: Array.isArray(preferences.assumptions)
        ? preferences.assumptions
        : currentPrefs.assumptions || [
            'Unresolved fields marked Pending Decision require explicit client confirmation before work begins.',
          ],
      exclusions: Array.isArray(preferences.exclusions)
        ? preferences.exclusions
        : derivedExclusions.length > 0
          ? derivedExclusions
          : currentPrefs.exclusions || [],
    };

    if (!existingSettings) {
      db.run(
        `INSERT INTO project_document_settings (id, project_id, documentation_preferences, updated_at)
         VALUES (?, ?, ?, ?)`,
        [crypto.randomUUID(), project.id, JSON.stringify(nextPrefs), now]
      );
    } else {
      db.run(
        `UPDATE project_document_settings SET documentation_preferences = ?, updated_at = ? WHERE project_id = ?`,
        [JSON.stringify(nextPrefs), now, project.id]
      );
    }

    // Seed deliverables & acceptance checklist from confirmed/clarified requirements if none exist yet,
    // or add newly confirmed/clarified scope/feature/technology requirements cleanly (status always starts Pending!)
    seedDeliverablesAndAcceptance(db, project.id, now);

    return { project, ownerToken: resolvedOwnerToken };
  };

  function seedDeliverablesAndAcceptance(database, projectId, nowIso) {
    const reqs = database.all(
      'SELECT * FROM project_requirements WHERE project_id = ? ORDER BY requirement_code ASC',
      [projectId]
    );
    const existingDeliverables = database.all(
      'SELECT * FROM deliverables WHERE project_id = ? ORDER BY sort_order ASC',
      [projectId]
    );
    const existingAcceptance = database.all(
      'SELECT * FROM acceptance_checklist WHERE project_id = ? ORDER BY sort_order ASC',
      [projectId]
    );

    const existingDelivByReqId = new Map(
      existingDeliverables.filter((d) => d.requirement_id).map((d) => [d.requirement_id, d])
    );
    const existingAccByReqId = new Map(
      existingAcceptance.filter((a) => a.requirement_id).map((a) => [a.requirement_id, a])
    );

    let delivOrder = existingDeliverables.length;
    let accOrder = existingAcceptance.length;

    for (const req of reqs) {
      const isConfirmedOrClarified =
        req.current_status === 'confirmed' || req.current_status === 'clarified';
      if (!isConfirmedOrClarified) continue;

      const isDeliverableDim =
        req.dimension === 'scope' ||
        req.dimension === 'features' ||
        req.dimension === 'technology';

      if (isDeliverableDim) {
        const delivSpec = generateDeliverableSpec(req);
        const existingDeliv = existingDelivByReqId.get(req.id);
        if (!existingDeliv) {
          delivOrder += 1;
          // New deliverables ALWAYS default to Pending (never auto-Completed)
          database.run(
            `INSERT INTO deliverables (
              id, project_id, requirement_id, requirement_code, title, description,
              status, acceptance_criteria, sort_order, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?)`,
            [
              crypto.randomUUID(),
              projectId,
              req.id,
              req.requirement_code,
              delivSpec.title,
              delivSpec.description,
              delivSpec.acceptanceCriteria,
              delivOrder,
              nowIso,
              nowIso,
            ]
          );
        } else if (req.current_status === 'clarified' && req.clarified_value) {
          // Refresh specification text if newly clarified while preserving manual status
          database.run(
            `UPDATE deliverables
             SET title = ?, description = ?, acceptance_criteria = ?, updated_at = ?
             WHERE id = ?`,
            [
              delivSpec.title,
              delivSpec.description,
              delivSpec.acceptanceCriteria,
              nowIso,
              existingDeliv.id,
            ]
          );
        }
      }

      const accSpec = generateAcceptanceSpec(req);
      const existingAcc = existingAccByReqId.get(req.id);
      if (!existingAcc) {
        accOrder += 1;
        // New acceptance criteria ALWAYS default to Pending (never auto-Completed)
        database.run(
          `INSERT INTO acceptance_checklist (
            id, project_id, requirement_id, requirement_code, criterion,
            verification_method, status, sort_order, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?)`,
          [
            crypto.randomUUID(),
            projectId,
            req.id,
            req.requirement_code,
            accSpec.criterion,
            accSpec.verificationMethod,
            accOrder,
            nowIso,
            nowIso,
          ]
        );
      } else if (req.current_status === 'clarified' && req.clarified_value) {
        database.run(
          `UPDATE acceptance_checklist
           SET criterion = ?, verification_method = ?, updated_at = ?
           WHERE id = ?`,
          [accSpec.criterion, accSpec.verificationMethod, nowIso, existingAcc.id]
        );
      }
    }
  }

  const assembleDocumentData = (projectId, versionOverride = null) => {
    const project = db.get('SELECT * FROM projects WHERE id = ?', [projectId]);
    if (!project) return null;

    const settingsRow = db.get(
      'SELECT * FROM project_document_settings WHERE project_id = ?',
      [projectId]
    );
    const prefs = safeParseJson(settingsRow?.documentation_preferences, {});
    const reqs = db.all(
      'SELECT * FROM project_requirements WHERE project_id = ? ORDER BY requirement_code ASC',
      [projectId]
    );
    const responses = db.all(
      `SELECT r.*, q.question_code, q.question_text, q.requirement_code, q.original_source_text
       FROM client_responses r
       JOIN clarification_questions q ON q.id = r.question_id
       WHERE r.project_id = ?
       ORDER BY r.submitted_at ASC`,
      [projectId]
    );
    const approvalLogs = db.all(
      `SELECT h.*, req.requirement_code
       FROM approval_history h
       JOIN project_requirements req ON req.id = h.requirement_id
       WHERE h.project_id = ?
       ORDER BY h.created_at ASC`,
      [projectId]
    );
    const deliverableRows = db.all(
      'SELECT * FROM deliverables WHERE project_id = ? ORDER BY sort_order ASC',
      [projectId]
    );
    const acceptanceRows = db.all(
      'SELECT * FROM acceptance_checklist WHERE project_id = ? ORDER BY sort_order ASC',
      [projectId]
    );
    const versionRows = db.all(
      `SELECT version_number, change_summary, change_type, created_by, created_at
       FROM project_brief_versions
       WHERE project_id = ?
       ORDER BY version_number DESC`,
      [projectId]
    );

    const activeVersionRow = versionOverride
      ? versionRows.find((v) => v.version_number === Number(versionOverride)) || versionRows[0]
      : versionRows[0];

    const versionNumber = versionOverride ?? (activeVersionRow?.version_number || 1);
    const versionLabel = `v${versionNumber}`;

    const confirmedRequirements = reqs
      .filter((r) => r.current_status === 'confirmed' || r.current_status === 'clarified')
      .map((r) => ({
        id: r.id,
        requirementCode: r.requirement_code,
        description: r.clarified_value ? cleanClarifiedTitle(r) : r.title,
        title: r.title,
        category: DIMENSION_LABELS[r.dimension] || r.dimension,
        dimension: r.dimension,
        originalSourceReference: r.original_source_text
          ? `${r.source_message_id ? `${r.source_message_id}: ` : ''}"${r.original_source_text}"`
          : 'Approved via client clarification',
        confirmationStatus: mapRequirementStatusLabel(r),
        currentStatus: r.current_status,
        clarifiedValue: r.clarified_value || '',
        approvedBy: r.approved_by || '',
        approvedAt: r.approved_at || null,
      }));

    const pendingResponseByReq = new Map();
    for (const resp of responses) {
      if (resp.status === 'pending_review') {
        pendingResponseByReq.set(resp.requirement_id, resp);
      }
    }

    const unresolvedRequirements = reqs
      .filter((r) => r.current_status === 'unclear' || r.current_status === 'missing')
      .map((r) => {
        const pendingResp = pendingResponseByReq.get(r.id);
        return {
          id: r.id,
          requirementCode: r.requirement_code,
          description: r.title,
          category: DIMENSION_LABELS[r.dimension] || r.dimension,
          dimension: r.dimension,
          missingInformation:
            r.current_status === 'missing'
              ? `${DIMENSION_LABELS[r.dimension] || r.dimension} has not been specified.`
              : `Wording requires confirmation (${r.original_source_text ? `"${r.original_source_text}"` : 'unclear statement'}).`,
          whyNecessary: `Clarifying ${DIMENSION_LABELS[r.dimension] || r.dimension} avoids scope disputes and rework.`,
          relatedSourceEvidence: r.original_source_text
            ? `${r.source_message_id ? `${r.source_message_id}: ` : ''}"${r.original_source_text}"`
            : 'Not specified in original request',
          currentStatus: pendingResp ? 'Pending Owner Approval' : r.current_status === 'missing' ? 'Missing' : 'Unclear',
          suggestedNextAction: pendingResp
            ? `Review submitted client answer ("${pendingResp.answer_value}") in Client Clarifications.`
            : suggestedActionForUnresolved(r),
        };
      });

    const approvedClarificationByReq = new Map();
    for (const resp of responses) {
      if (resp.status === 'approved') {
        approvedClarificationByReq.set(resp.requirement_id, resp);
      }
    }

    const sourceEvidence = reqs.map((r) => {
      const approvedResp = approvedClarificationByReq.get(r.id);
      const originType =
        r.current_status === 'clarified'
          ? 'Client-Provided & Owner-Approved'
          : r.original_source_text
            ? 'Original Client Request'
            : 'Gap Analysis (Unstated)';

      return {
        requirementCode: r.requirement_code,
        requirementTitle: r.title,
        originalSourceText: r.original_source_text || 'Not specified in original request',
        sourceReference: r.source_message_id || (r.original_source_text ? 'MSG-001' : 'Gap Check'),
        originType,
        linkedClarification: approvedResp
          ? `Approved (${approvedResp.question_code}): "${approvedResp.answer_value}"`
          : r.clarified_value
            ? `Approved clarification: "${r.clarified_value}"`
            : null,
      };
    });

    const approvedClarifications = responses
      .filter((r) => r.status === 'approved')
      .map((r) => {
        const req = reqs.find((it) => it.id === r.requirement_id);
        return {
          responseId: r.id,
          requirementCode: r.requirement_code,
          originalRequirement: req?.title || r.requirement_code,
          questionCode: r.question_code,
          question: r.question_text,
          clientResponse: r.answer_value,
          approvalStatus: 'Approved',
          approvedBy: req?.approved_by || 'Project Owner',
          approvedAt: r.reviewed_at || req?.approved_at || r.submitted_at,
        };
      });

    const pendingAndRejectedClarifications = responses
      .filter((r) => r.status !== 'approved')
      .map((r) => {
        const req = reqs.find((it) => it.id === r.requirement_id);
        return {
          responseId: r.id,
          requirementCode: r.requirement_code,
          originalRequirement: req?.title || r.requirement_code,
          questionCode: r.question_code,
          question: r.question_text,
          clientResponse: r.answer_value,
          status: r.status === 'rejected' ? 'Rejected' : 'Pending Review',
          rejectionReason: r.rejection_reason || '',
          submittedAt: r.submitted_at,
        };
      });

    const deliverables = deliverableRows.map((d) => ({
      id: d.id,
      requirementId: d.requirement_id,
      requirementCode: d.requirement_code,
      title: d.title,
      description: d.description,
      status: d.status,
      acceptanceCriteria: d.acceptance_criteria,
    }));

    const acceptanceChecklist = acceptanceRows.map((a) => ({
      id: a.id,
      requirementId: a.requirement_id,
      requirementCode: a.requirement_code,
      criterion: a.criterion,
      verificationMethod: a.verification_method,
      status: a.status,
    }));

    const decisionsAndScopeNotes = {
      confirmedDecisions: confirmedRequirements.map(
        (r) => `${r.requirementCode}: ${r.description} (${r.confirmationStatus})`
      ),
      pendingDecisions: unresolvedRequirements.map(
        (r) => `${r.requirementCode}: ${r.description} (${r.currentStatus})`
      ),
      approvedScopeChanges: approvalLogs
        .filter((h) => h.action === 'approved')
        .map((h) => `${h.requirement_code}: ${h.note} (${h.actor}, ${h.created_at})`),
      assumptions: Array.isArray(prefs.assumptions) ? prefs.assumptions : [],
      exclusions: Array.isArray(prefs.exclusions) ? prefs.exclusions : [],
    };

    const liveSummary = buildLiveProjectSummary({
      projectName: project.name,
      confirmedRequirements,
      unresolvedRequirements,
      baseDescription: project.description || '',
    });

    const liveScope = prefs.customScope || buildLiveScopeSummary(confirmedRequirements);
    const lastUpdatedTimestamp = activeVersionRow?.created_at || project.updated_at;

    return {
      projectId: project.id,
      overview: {
        projectName: project.name,
        projectDescription: liveSummary,
        projectSummary: liveSummary,
        objectives:
          prefs.objectives ||
          'Deliver verified project scope based strictly on confirmed and owner-approved requirements.',
        scope: liveScope,
        versionNumber,
        versionLabel,
        changeSummary:
          activeVersionRow?.change_summary || 'Project brief synchronized from latest requirements.',
        changeType: activeVersionRow?.change_type || 'initial_brief',
        createdBy: activeVersionRow?.created_by || 'Project Owner',
        lastUpdatedAt: lastUpdatedTimestamp,
        generatedAt: new Date().toISOString(),
      },
      versionMetadata: {
        versionNumber,
        versionLabel,
        lastUpdatedAt: lastUpdatedTimestamp,
        changeSummary:
          activeVersionRow?.change_summary || 'Project brief synchronized from latest requirements.',
        changeType: activeVersionRow?.change_type || 'initial_brief',
        createdBy: activeVersionRow?.created_by || 'Project Owner',
        recentVersions: versionRows.slice(0, 8).map((v) => ({
          versionNumber: v.version_number,
          versionLabel: `v${v.version_number}`,
          changeSummary: v.change_summary,
          changeType: v.change_type,
          createdBy: v.created_by,
          createdAt: v.created_at,
        })),
      },
      confirmedRequirements,
      unresolvedRequirements,
      sourceEvidence,
      approvedClarifications,
      pendingAndRejectedClarifications,
      deliverables,
      acceptanceChecklist,
      decisionsAndScopeNotes,
    };
  };

  const createVersionSnapshotIfChanged = ({
    projectId,
    changeSummary,
    changeType,
    requirementIds = [],
    restoredFromVersion = null,
    createdBy = 'Project Owner',
    forceNewVersion = false,
  }) => {
    const latest = db.get(
      'SELECT * FROM project_brief_versions WHERE project_id = ? ORDER BY version_number DESC LIMIT 1',
      [projectId]
    );
    const nextVersionNumber = (latest?.version_number || 0) + 1;
    const snapshot = assembleDocumentData(projectId, nextVersionNumber);
    if (!snapshot) return { error: 'Project not found.', status: 404 };

    const contentHash = computeSnapshotContentHash(snapshot);

    if (!forceNewVersion && latest && latest.content_hash === contentHash) {
      return {
        created: false,
        version: {
          id: latest.id,
          projectId: latest.project_id,
          versionNumber: latest.version_number,
          versionLabel: `v${latest.version_number}`,
          changeSummary: latest.change_summary,
          changeType: latest.change_type,
          requirementIds: safeParseJson(latest.requirement_ids_json, []),
          restoredFromVersion: latest.restored_from_version,
          createdBy: latest.created_by,
          createdAt: latest.created_at,
          snapshot: safeParseJson(latest.snapshot_json, snapshot),
        },
      };
    }

    const nowIso = new Date().toISOString();
    const versionId = crypto.randomUUID();
    const resolvedSummary = String(changeSummary || `Version v${nextVersionNumber}`).slice(0, 300);
    const resolvedType = changeType || 'scope_updated';
    const resolvedActor = String(createdBy || 'Project Owner').slice(0, 80);

    snapshot.overview.versionNumber = nextVersionNumber;
    snapshot.overview.versionLabel = `v${nextVersionNumber}`;
    snapshot.overview.changeSummary = resolvedSummary;
    snapshot.overview.changeType = resolvedType;
    snapshot.overview.createdBy = resolvedActor;
    snapshot.overview.lastUpdatedAt = nowIso;
    snapshot.overview.generatedAt = nowIso;

    if (snapshot.versionMetadata) {
      snapshot.versionMetadata.versionNumber = nextVersionNumber;
      snapshot.versionMetadata.versionLabel = `v${nextVersionNumber}`;
      snapshot.versionMetadata.changeSummary = resolvedSummary;
      snapshot.versionMetadata.changeType = resolvedType;
      snapshot.versionMetadata.createdBy = resolvedActor;
      snapshot.versionMetadata.lastUpdatedAt = nowIso;
      snapshot.versionMetadata.recentVersions = [
        {
          versionNumber: nextVersionNumber,
          versionLabel: `v${nextVersionNumber}`,
          changeSummary: resolvedSummary,
          changeType: resolvedType,
          createdBy: resolvedActor,
          createdAt: nowIso,
        },
        ...(snapshot.versionMetadata.recentVersions || []),
      ].slice(0, 8);
    }

    db.run(
      `INSERT INTO project_brief_versions (
        id, project_id, version_number, snapshot_json, content_hash,
        change_summary, change_type, requirement_ids_json, restored_from_version, created_by, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        versionId,
        projectId,
        nextVersionNumber,
        JSON.stringify(snapshot),
        contentHash,
        String(changeSummary || `Version v${nextVersionNumber}`).slice(0, 300),
        changeType || 'scope_updated',
        JSON.stringify(requirementIds),
        restoredFromVersion,
        String(createdBy || 'Project Owner').slice(0, 80),
        nowIso,
      ]
    );

    return {
      created: true,
      version: {
        id: versionId,
        projectId,
        versionNumber: nextVersionNumber,
        versionLabel: `v${nextVersionNumber}`,
        changeSummary,
        changeType,
        requirementIds,
        restoredFromVersion,
        createdBy,
        createdAt: nowIso,
        snapshot,
      },
    };
  };

  const generateOrUpdateBrief = ({
    projectId,
    ownerToken,
    projectName,
    projectDescription,
    analysis,
    preferences,
    changeSummary,
    changeType,
    createdBy = 'Project Owner',
  }) => {
    const syncRes = ensureProjectAndSyncAnalysis({
      projectId,
      ownerToken,
      projectName,
      projectDescription,
      analysis,
      preferences,
    });
    if (syncRes.error) return syncRes;

    const { project, ownerToken: resolvedOwnerToken } = syncRes;
    const existingVersions = db.all(
      'SELECT id FROM project_brief_versions WHERE project_id = ?',
      [project.id]
    );

    const vRes = createVersionSnapshotIfChanged({
      projectId: project.id,
      changeSummary:
        changeSummary ||
        (existingVersions.length === 0
          ? 'Initial Project Brief generated'
          : 'Project Brief regenerated with latest confirmed changes'),
      changeType:
        changeType || (existingVersions.length === 0 ? 'initial_brief' : 'scope_updated'),
      requirementIds: (analysis?.items || []).map((i) => i.id).filter(Boolean),
      createdBy,
    });

    return {
      status: existingVersions.length === 0 ? 201 : 200,
      data: {
        projectId: project.id,
        ownerToken: resolvedOwnerToken,
        versionCreated: vRes.created,
        currentVersion: vRes.version,
        documentation: getDocumentationWorkspace(project.id, resolvedOwnerToken),
      },
    };
  };

  const getDocumentationWorkspace = (projectId, ownerToken) => {
    const project = verifyOwner(projectId, ownerToken);
    if (!project) return null;

    const versions = db.all(
      `SELECT id, project_id, version_number, change_summary, change_type,
              requirement_ids_json, restored_from_version, created_by, created_at
       FROM project_brief_versions
       WHERE project_id = ?
       ORDER BY version_number DESC`,
      [project.id]
    );

    const currentSnapshot = assembleDocumentData(
      project.id,
      versions[0]?.version_number || 1
    );

    return {
      project: {
        id: project.id,
        name: project.name,
        description: project.description,
      },
      currentBrief: currentSnapshot,
      versions: versions.map((v) => ({
        id: v.id,
        versionNumber: v.version_number,
        versionLabel: `v${v.version_number}`,
        changeSummary: v.change_summary,
        changeType: v.change_type,
        requirementIds: safeParseJson(v.requirement_ids_json, []),
        restoredFromVersion: v.restored_from_version,
        createdBy: v.created_by,
        createdAt: v.created_at,
      })),
    };
  };

  const getVersionSnapshot = (projectId, ownerToken, versionNumber) => {
    const project = verifyOwner(projectId, ownerToken);
    if (!project) return { error: 'Unauthorized.', status: 403 };

    const row = db.get(
      'SELECT * FROM project_brief_versions WHERE project_id = ? AND version_number = ?',
      [project.id, Number(versionNumber)]
    );
    if (!row) return { error: 'Version not found.', status: 404 };

    return {
      status: 200,
      data: {
        id: row.id,
        versionNumber: row.version_number,
        versionLabel: `v${row.version_number}`,
        changeSummary: row.change_summary,
        changeType: row.change_type,
        requirementIds: safeParseJson(row.requirement_ids_json, []),
        restoredFromVersion: row.restored_from_version,
        createdBy: row.created_by,
        createdAt: row.created_at,
        snapshot: safeParseJson(row.snapshot_json, null),
      },
    };
  };

  const compareVersions = (projectId, ownerToken, fromVersionNum, toVersionNum) => {
    const project = verifyOwner(projectId, ownerToken);
    if (!project) return { error: 'Unauthorized.', status: 403 };

    const fromRow = db.get(
      'SELECT * FROM project_brief_versions WHERE project_id = ? AND version_number = ?',
      [project.id, Number(fromVersionNum)]
    );
    const toRow = db.get(
      'SELECT * FROM project_brief_versions WHERE project_id = ? AND version_number = ?',
      [project.id, Number(toVersionNum)]
    );

    if (!fromRow || !toRow) {
      return { error: 'One or both selected versions were not found.', status: 404 };
    }

    const fromSnap = safeParseJson(fromRow.snapshot_json, {});
    const toSnap = safeParseJson(toRow.snapshot_json, {});

    const indexReqs = (snap) => {
      const map = new Map();
      for (const r of snap.confirmedRequirements || []) {
        map.set(r.requirementCode, {
          code: r.requirementCode,
          description: r.description,
          status: r.confirmationStatus,
          clarifiedValue: r.clarifiedValue || '',
          category: r.category,
        });
      }
      for (const u of snap.unresolvedRequirements || []) {
        map.set(u.requirementCode, {
          code: u.requirementCode,
          description: u.description,
          status: u.currentStatus,
          clarifiedValue: '',
          category: u.category,
        });
      }
      return map;
    };

    const fromReqs = indexReqs(fromSnap);
    const toReqs = indexReqs(toSnap);

    const addedRequirements = [];
    const modifiedRequirements = [];
    const removedRequirements = [];
    const unchangedRequirements = [];
    const resolvedPendingDecisions = [];

    for (const [code, toItem] of toReqs.entries()) {
      const fromItem = fromReqs.get(code);
      if (!fromItem) {
        addedRequirements.push({ code, previousValue: null, newValue: toItem });
      } else if (
        fromItem.description !== toItem.description ||
        fromItem.status !== toItem.status ||
        fromItem.clarifiedValue !== toItem.clarifiedValue
      ) {
        modifiedRequirements.push({ code, previousValue: fromItem, newValue: toItem });
        const wasUnresolved =
          fromItem.status === 'Unclear' ||
          fromItem.status === 'Missing' ||
          fromItem.status === 'Pending Owner Approval';
        const isNowResolved =
          toItem.status === 'Confirmed' || toItem.status === 'Clarified (Owner-Approved)';
        if (wasUnresolved && isNowResolved) {
          resolvedPendingDecisions.push({
            code,
            previousValue: `${fromItem.description} (${fromItem.status})`,
            newValue: `${toItem.description} (${toItem.status})`,
          });
        }
      } else {
        unchangedRequirements.push({ code, value: toItem });
      }
    }

    for (const [code, fromItem] of fromReqs.entries()) {
      if (!toReqs.has(code)) {
        removedRequirements.push({ code, previousValue: fromItem, newValue: null });
      }
    }

    const fromApprovedIds = new Set(
      (fromSnap.approvedClarifications || []).map((c) => c.responseId || `${c.requirementCode}:${c.clientResponse}`)
    );
    const newlyApprovedClarifications = (toSnap.approvedClarifications || []).filter(
      (c) => !fromApprovedIds.has(c.responseId || `${c.requirementCode}:${c.clientResponse}`)
    );

    const diffList = (fromArr, toArr, keyFn, labelFn) => {
      const fromMap = new Map(fromArr.map((x) => [keyFn(x), x]));
      const toMap = new Map(toArr.map((x) => [keyFn(x), x]));
      const added = [];
      const modified = [];
      const removed = [];

      for (const [k, item] of toMap.entries()) {
        if (!fromMap.has(k)) added.push({ key: k, previousValue: null, newValue: item });
        else if (labelFn(fromMap.get(k)) !== labelFn(item)) {
          modified.push({ key: k, previousValue: fromMap.get(k), newValue: item });
        }
      }
      for (const [k, item] of fromMap.entries()) {
        if (!toMap.has(k)) removed.push({ key: k, previousValue: item, newValue: null });
      }
      return { added, modified, removed };
    };

    const deliverablesDiff = diffList(
      fromSnap.deliverables || [],
      toSnap.deliverables || [],
      (d) => d.requirementCode || d.title,
      (d) => `${d.title}|${d.description}|${d.status}|${d.acceptanceCriteria}`
    );

    const acceptanceDiff = diffList(
      fromSnap.acceptanceChecklist || [],
      toSnap.acceptanceChecklist || [],
      (a) => a.requirementCode || a.criterion,
      (a) => `${a.criterion}|${a.verificationMethod}|${a.status}`
    );

    const scopeChanges = [];
    if ((fromSnap.overview?.scope || '') !== (toSnap.overview?.scope || '')) {
      scopeChanges.push({
        field: 'Project Scope',
        previousValue: fromSnap.overview?.scope || '',
        newValue: toSnap.overview?.scope || '',
      });
    }
    if ((fromSnap.overview?.projectDescription || '') !== (toSnap.overview?.projectDescription || '')) {
      scopeChanges.push({
        field: 'Project Description',
        previousValue: fromSnap.overview?.projectDescription || '',
        newValue: toSnap.overview?.projectDescription || '',
      });
    }

    return {
      status: 200,
      data: {
        fromVersion: {
          versionNumber: fromRow.version_number,
          versionLabel: `v${fromRow.version_number}`,
          changeSummary: fromRow.change_summary,
          createdAt: fromRow.created_at,
        },
        toVersion: {
          versionNumber: toRow.version_number,
          versionLabel: `v${toRow.version_number}`,
          changeSummary: toRow.change_summary,
          createdAt: toRow.created_at,
        },
        requirements: {
          added: addedRequirements,
          modified: modifiedRequirements,
          removed: removedRequirements,
          unchanged: unchangedRequirements,
        },
        newlyApprovedClarifications,
        resolvedPendingDecisions,
        deliverables: deliverablesDiff,
        acceptanceChecklist: acceptanceDiff,
        scopeChanges,
      },
    };
  };

  const restoreVersion = ({
    projectId,
    ownerToken,
    targetVersionNumber,
    actor = 'Project Owner',
  }) => {
    const project = verifyOwner(projectId, ownerToken);
    if (!project) return { error: 'Unauthorized.', status: 403 };

    const targetRow = db.get(
      'SELECT * FROM project_brief_versions WHERE project_id = ? AND version_number = ?',
      [project.id, Number(targetVersionNumber)]
    );
    if (!targetRow) return { error: 'Target version not found.', status: 404 };

    const snap = safeParseJson(targetRow.snapshot_json, null);
    if (!snap) return { error: 'Corrupted version snapshot.', status: 500 };

    const nowIso = new Date().toISOString();

    db.transaction(({ run, all }) => {
      run(
        `UPDATE projects SET name = ?, description = ?, updated_at = ? WHERE id = ?`,
        [
          snap.overview?.projectName || project.name,
          snap.overview?.projectDescription || project.description,
          nowIso,
          project.id,
        ]
      );

      const nextPrefs = {
        objectives: snap.overview?.objectives || '',
        scope: snap.overview?.scope || '',
        assumptions: snap.decisionsAndScopeNotes?.assumptions || [],
        exclusions: snap.decisionsAndScopeNotes?.exclusions || [],
      };
      run(
        `UPDATE project_document_settings SET documentation_preferences = ?, updated_at = ? WHERE project_id = ?`,
        [JSON.stringify(nextPrefs), nowIso, project.id]
      );

      // Restore requirement statuses to match snapshot without deleting rows referenced by FKs
      const reqSnapshotMap = new Map();
      for (const r of snap.confirmedRequirements || []) {
        reqSnapshotMap.set(r.requirementCode, {
          status: r.currentStatus || (r.clarifiedValue ? 'clarified' : 'confirmed'),
          clarifiedValue: r.clarifiedValue || '',
          approvedBy: r.approvedBy || '',
          approvedAt: r.approvedAt || null,
        });
      }
      for (const u of snap.unresolvedRequirements || []) {
        reqSnapshotMap.set(u.requirementCode, {
          status: u.currentStatus === 'Missing' ? 'missing' : 'unclear',
          clarifiedValue: '',
          approvedBy: '',
          approvedAt: null,
        });
      }

      const existingReqs = all(
        'SELECT * FROM project_requirements WHERE project_id = ?',
        [project.id]
      );
      for (const req of existingReqs) {
        const targetState = reqSnapshotMap.get(req.requirement_code);
        if (targetState) {
          run(
            `UPDATE project_requirements
             SET current_status = ?, clarified_value = ?, approved_by = ?, approved_at = ?, updated_at = ?
             WHERE id = ?`,
            [
              targetState.status,
              targetState.clarifiedValue,
              targetState.approvedBy,
              targetState.approvedAt,
              nowIso,
              req.id,
            ]
          );
        }
      }

      // Restore deliverables & acceptance checklist
      run('DELETE FROM deliverables WHERE project_id = ?', [project.id]);
      (snap.deliverables || []).forEach((d, idx) => {
        run(
          `INSERT INTO deliverables (
            id, project_id, requirement_id, requirement_code, title, description,
            status, acceptance_criteria, sort_order, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            project.id,
            d.requirementId || null,
            d.requirementCode || '',
            d.title,
            d.description || '',
            DELIVERABLE_STATUSES.includes(d.status) ? d.status : 'Pending',
            d.acceptanceCriteria || '',
            idx + 1,
            nowIso,
            nowIso,
          ]
        );
      });

      run('DELETE FROM acceptance_checklist WHERE project_id = ?', [project.id]);
      (snap.acceptanceChecklist || []).forEach((a, idx) => {
        run(
          `INSERT INTO acceptance_checklist (
            id, project_id, requirement_id, requirement_code, criterion,
            verification_method, status, sort_order, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            crypto.randomUUID(),
            project.id,
            a.requirementId || null,
            a.requirementCode || '',
            a.criterion,
            a.verificationMethod || '',
            ACCEPTANCE_STATUSES.includes(a.status) ? a.status : 'Pending',
            idx + 1,
            nowIso,
            nowIso,
          ]
        );
      });
    });

    // Always create a NEW immutable version entry recording the restoration!
    const restoredVersionRes = createVersionSnapshotIfChanged({
      projectId: project.id,
      changeSummary: `Restored from v${targetRow.version_number}`,
      changeType: 'version_restored',
      requirementIds: safeParseJson(targetRow.requirement_ids_json, []),
      restoredFromVersion: targetRow.version_number,
      createdBy: actor,
      forceNewVersion: true,
    });

    return {
      status: 201,
      data: {
        restoredFromVersion: targetRow.version_number,
        newVersion: restoredVersionRes.version,
        documentation: getDocumentationWorkspace(project.id, ownerToken),
      },
    };
  };

  const updateDeliverable = ({
    projectId,
    ownerToken,
    deliverableId,
    patch,
    actor = 'Project Owner',
  }) => {
    const project = verifyOwner(projectId, ownerToken);
    if (!project) return { error: 'Unauthorized.', status: 403 };

    const row = db.get(
      'SELECT * FROM deliverables WHERE id = ? AND project_id = ?',
      [deliverableId, project.id]
    );
    if (!row) return { error: 'Deliverable not found.', status: 404 };

    const title =
      typeof patch.title === 'string' && patch.title.trim()
        ? patch.title.trim().slice(0, 200)
        : row.title;
    const description =
      typeof patch.description === 'string'
        ? patch.description.trim().slice(0, 600)
        : row.description;
    const status = DELIVERABLE_STATUSES.includes(patch.status) ? patch.status : row.status;
    const acceptanceCriteria =
      typeof patch.acceptanceCriteria === 'string'
        ? patch.acceptanceCriteria.trim().slice(0, 400)
        : row.acceptance_criteria;

    const nowIso = new Date().toISOString();
    db.run(
      `UPDATE deliverables
       SET title = ?, description = ?, status = ?, acceptance_criteria = ?, updated_at = ?
       WHERE id = ? AND project_id = ?`,
      [title, description, status, acceptanceCriteria, nowIso, row.id, project.id]
    );

    const vRes = createVersionSnapshotIfChanged({
      projectId: project.id,
      changeSummary: `Deliverable "${title}" updated (${status})`,
      changeType: 'deliverable_updated',
      requirementIds: row.requirement_code ? [row.requirement_code] : [],
      createdBy: actor,
    });

    return {
      status: 200,
      data: {
        versionCreated: vRes.created,
        documentation: getDocumentationWorkspace(project.id, ownerToken),
      },
    };
  };

  const addDeliverable = ({
    projectId,
    ownerToken,
    title,
    description = '',
    requirementCode = '',
    acceptanceCriteria = '',
    actor = 'Project Owner',
  }) => {
    const project = verifyOwner(projectId, ownerToken);
    if (!project) return { error: 'Unauthorized.', status: 403 };

    const cleanTitle = String(title || '').trim().slice(0, 200);
    if (cleanTitle.length < 2) {
      return { error: 'Deliverable title must be at least 2 characters.', status: 400 };
    }

    const existingCount = db.all('SELECT id FROM deliverables WHERE project_id = ?', [project.id]).length;
    const reqRow = requirementCode
      ? db.get(
          'SELECT id FROM project_requirements WHERE project_id = ? AND requirement_code = ?',
          [project.id, requirementCode]
        )
      : null;

    const nowIso = new Date().toISOString();
    db.run(
      `INSERT INTO deliverables (
        id, project_id, requirement_id, requirement_code, title, description,
        status, acceptance_criteria, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        project.id,
        reqRow?.id || null,
        requirementCode,
        cleanTitle,
        String(description || '').trim().slice(0, 600),
        String(acceptanceCriteria || '').trim().slice(0, 400),
        existingCount + 1,
        nowIso,
        nowIso,
      ]
    );

    createVersionSnapshotIfChanged({
      projectId: project.id,
      changeSummary: `Added deliverable "${cleanTitle}"`,
      changeType: 'deliverable_updated',
      requirementIds: requirementCode ? [requirementCode] : [],
      createdBy: actor,
    });

    return { status: 201, data: getDocumentationWorkspace(project.id, ownerToken) };
  };

  const updateAcceptanceItem = ({
    projectId,
    ownerToken,
    itemId,
    patch,
    actor = 'Project Owner',
  }) => {
    const project = verifyOwner(projectId, ownerToken);
    if (!project) return { error: 'Unauthorized.', status: 403 };

    const row = db.get(
      'SELECT * FROM acceptance_checklist WHERE id = ? AND project_id = ?',
      [itemId, project.id]
    );
    if (!row) return { error: 'Acceptance checklist item not found.', status: 404 };

    const criterion =
      typeof patch.criterion === 'string' && patch.criterion.trim()
        ? patch.criterion.trim().slice(0, 300)
        : row.criterion;
    const verificationMethod =
      typeof patch.verificationMethod === 'string'
        ? patch.verificationMethod.trim().slice(0, 200)
        : row.verification_method;
    const status = ACCEPTANCE_STATUSES.includes(patch.status) ? patch.status : row.status;

    const nowIso = new Date().toISOString();
    db.run(
      `UPDATE acceptance_checklist
       SET criterion = ?, verification_method = ?, status = ?, updated_at = ?
       WHERE id = ? AND project_id = ?`,
      [criterion, verificationMethod, status, nowIso, row.id, project.id]
    );

    const vRes = createVersionSnapshotIfChanged({
      projectId: project.id,
      changeSummary: `Acceptance criterion updated (${status})`,
      changeType: 'acceptance_updated',
      requirementIds: row.requirement_code ? [row.requirement_code] : [],
      createdBy: actor,
    });

    return {
      status: 200,
      data: {
        versionCreated: vRes.created,
        documentation: getDocumentationWorkspace(project.id, ownerToken),
      },
    };
  };

  const addAcceptanceItem = ({
    projectId,
    ownerToken,
    criterion,
    verificationMethod = 'Manual QA verification',
    requirementCode = '',
    actor = 'Project Owner',
  }) => {
    const project = verifyOwner(projectId, ownerToken);
    if (!project) return { error: 'Unauthorized.', status: 403 };

    const cleanCriterion = String(criterion || '').trim().slice(0, 300);
    if (cleanCriterion.length < 3) {
      return { error: 'Acceptance criterion must be at least 3 characters.', status: 400 };
    }

    const existingCount = db.all(
      'SELECT id FROM acceptance_checklist WHERE project_id = ?',
      [project.id]
    ).length;
    const reqRow = requirementCode
      ? db.get(
          'SELECT id FROM project_requirements WHERE project_id = ? AND requirement_code = ?',
          [project.id, requirementCode]
        )
      : null;

    const nowIso = new Date().toISOString();
    db.run(
      `INSERT INTO acceptance_checklist (
        id, project_id, requirement_id, requirement_code, criterion,
        verification_method, status, sort_order, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'Pending', ?, ?, ?)`,
      [
        crypto.randomUUID(),
        project.id,
        reqRow?.id || null,
        requirementCode,
        cleanCriterion,
        String(verificationMethod || 'Manual QA verification').trim().slice(0, 200),
        existingCount + 1,
        nowIso,
        nowIso,
      ]
    );

    createVersionSnapshotIfChanged({
      projectId: project.id,
      changeSummary: `Added acceptance criterion "${cleanCriterion.slice(0, 60)}"`,
      changeType: 'acceptance_updated',
      requirementIds: requirementCode ? [requirementCode] : [],
      createdBy: actor,
    });

    return { status: 201, data: getDocumentationWorkspace(project.id, ownerToken) };
  };

  // Called automatically when Improvement 2 approves a client clarification
  const recordClarificationApprovalVersion = ({
    projectId,
    requirementCode,
    answerValue,
    approverName = 'Project Owner',
  }) => {
    const nowIso = new Date().toISOString();
    db.run('UPDATE projects SET updated_at = ? WHERE id = ?', [nowIso, projectId]);
    seedDeliverablesAndAcceptance(db, projectId, nowIso);
    return createVersionSnapshotIfChanged({
      projectId,
      changeSummary: `Client clarification approved for ${requirementCode}: "${String(answerValue).slice(0, 80)}"`,
      changeType: 'clarification_approved',
      requirementIds: requirementCode ? [requirementCode] : [],
      createdBy: approverName,
    });
  };

  return {
    generateOrUpdateBrief,
    getDocumentationWorkspace,
    getVersionSnapshot,
    compareVersions,
    restoreVersion,
    updateDeliverable,
    addDeliverable,
    updateAcceptanceItem,
    addAcceptanceItem,
    recordClarificationApprovalVersion,
    assembleDocumentData,
  };
}
