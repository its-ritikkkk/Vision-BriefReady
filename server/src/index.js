import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import { fileURLToPath } from 'node:url';
import { validateAnalyzeInput } from './schema.js';
import {
  extractWithGemini,
  generateClarificationQuestionsWithGemini,
} from './gemini.js';
import {
  recomputePendingQuestions,
  runDeterministicExtraction,
  verifyAndEnrichAnalysis,
} from './verifier.js';
import { createDatabase } from './db.js';
import {
  buildDraftClarificationQuestions,
  createClarificationStore,
} from './clarifications.js';
import { createDocumentationStore } from './documentation.js';
import { generateBriefMarkdown, generateBriefPdfBuffer } from './exporters.js';

dotenv.config({ path: fileURLToPath(new URL("../.env", import.meta.url)) });

function createRateLimiter({ windowMs = 60_000, maxRequests = 30 } = {}) {
  const hits = new Map();

  return (req, res, next) => {
    const now = Date.now();
    const key = req.ip || "local";
    const recent = (hits.get(key) || []).filter((ts) => now - ts < windowMs);

    if (recent.length >= maxRequests) {
      return res.status(429).json({
        error: 'Too many requests. Please wait a minute and try again.',
      });
    }

    recent.push(now);
    hits.set(key, recent);
    next();
  };
}

export function createApp(db = null) {
  const app = express();
  const store = db ? createClarificationStore(db) : null;
  const docStore = db ? createDocumentationStore(db) : null;

  const allowedOrigins = (process.env.ALLOWED_ORIGIN || 'http://localhost:5173,http://localhost:5174')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  app.use(
    cors({
      origin(origin, callback) {
        const isLocalDev =
          process.env.NODE_ENV !== 'production' &&
          /^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/.test(origin || '');
        if (!origin || allowedOrigins.includes(origin) || isLocalDev) {
          return callback(null, true);
        }
        return callback(new Error("Origin not allowed by CORS policy."));
      },
      methods: ['GET', 'POST', 'PATCH'],
      allowedHeaders: ['Content-Type', 'X-Owner-Token'],
    })
  );

  app.use(express.json({ limit: '128kb' }));

  app.get("/health", (req, res) => {
    res.status(200).json({
      status: "Server is running",
    });
  });
  
  app.get("/api/health", (_req, res) => {
    res.json({
      status: "ok",
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      databaseReady: Boolean(store && docStore),
    });
  });

  app.post("/api/analyze", createRateLimiter(), async (req, res) => {
    const check = validateAnalyzeInput(req.body);
    if (!check.valid) {
      return res.status(400).json({ error: check.error });
    }

    const geminiResult = await extractWithGemini(check);
    let rawExtraction;
    let engineLabel;
    let notice = null;

    if (geminiResult.ok) {
      rawExtraction = geminiResult.data;
      engineLabel = `gemini (${geminiResult.model}) + rules`;
    } else {
      rawExtraction = runDeterministicExtraction(check);
      engineLabel = 'deterministic rules';
      notice = geminiResult.reason;
    }

    const analysis = verifyAndEnrichAnalysis(check, rawExtraction, engineLabel);
    if (notice) {
      analysis.metadata.notice = notice;
    }

    return res.json(analysis);
  });

  app.post('/api/analyze/sync-questions', (req, res) => {
    const items = Array.isArray(req.body?.items) ? req.body.items : null;
    if (!items) {
      return res.status(400).json({ error: 'items array is required.' });
    }
    const result = recomputePendingQuestions({
      items,
      questions: Array.isArray(req.body?.questions) ? req.body.questions : [],
      approvedIds: Array.isArray(req.body?.approvedIds) ? req.body.approvedIds : [],
      negations: Array.isArray(req.body?.negations) ? req.body.negations : [],
    });
    return res.json(result);
  });

  const requireStore = (_req, res, next) => {
    if (!store || !docStore) {
      return res.status(503).json({ error: 'Database is not initialized.' });
    }
    next();
  };

  // ==================== IMPROVEMENT 2: CLARIFICATION ROUTES ====================

  app.post('/api/clarifications/draft-questions', createRateLimiter(), async (req, res) => {
    const analysis = req.body?.analysis;
    if (!analysis || !Array.isArray(analysis.items)) {
      return res.status(400).json({ error: 'analysis object with items is required.' });
    }

    const unresolved = analysis.items.filter(
      (it) =>
        (it.status === 'unclear' || it.status === 'missing') &&
        it.changeType !== 'deferred' &&
        it.changeType !== 'cancelled' &&
        it.changeType !== 'superseded'
    );

    const geminiQ = await generateClarificationQuestionsWithGemini({
      projectSummary: analysis.projectSummary || analysis.brief?.projectSummary || '',
      unresolvedItems: unresolved,
    });

    const questions = buildDraftClarificationQuestions({
      analysis,
      aiQuestions: geminiQ.ok ? geminiQ.data?.questions : null,
    });

    return res.json({
      questions,
      engine: geminiQ.ok ? `gemini (${geminiQ.model}) + rules` : 'deterministic rules',
    });
  });

  app.post('/api/clarifications/sessions', requireStore, createRateLimiter(), (req, res) => {
    const ownerToken = req.get('X-Owner-Token') || req.body?.ownerToken || '';
    const result = store.createSession({
      projectId: req.body?.projectId || '',
      ownerToken,
      projectName: req.body?.projectName,
      projectDescription: req.body?.projectDescription,
      welcomeMessage: req.body?.welcomeMessage,
      expiresInDays: req.body?.expiresInDays,
      requirements: req.body?.requirements || [],
      questions: req.body?.questions,
    });

    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.status(result.status).json(result.data);
  });

  app.get('/api/clarifications/projects/:projectId', requireStore, (req, res) => {
    const ownerToken = req.get('X-Owner-Token') || '';
    const dashboard = store.getProjectDashboard(req.params.projectId, ownerToken);
    if (!dashboard) {
      return res.status(403).json({ error: 'Unauthorized or project not found.' });
    }
    return res.json(dashboard);
  });

  // Integrates Improvement 2 approval directly with Improvement 3 version history
  app.post('/api/clarifications/sessions/:sessionId/review', requireStore, (req, res) => {
    const ownerToken = req.get('X-Owner-Token') || '';
    const result = store.reviewResponse({
      projectId: req.body?.projectId,
      ownerToken,
      sessionId: req.params.sessionId,
      responseId: req.body?.responseId,
      decision: req.body?.decision,
      reason: req.body?.reason,
      approverName: req.body?.approverName,
    });
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }

    if (req.body?.decision === 'approve') {
      const reviewedResp = result.data.responses.find((r) => r.id === req.body?.responseId);
      docStore.recordClarificationApprovalVersion({
        projectId: req.body?.projectId,
        requirementCode: reviewedResp?.requirementCode || '',
        answerValue: reviewedResp?.answerValue || '',
        approverName: req.body?.approverName || 'Project Owner',
      });
    }

    return res.json({
      ...result.data,
      documentation: docStore.getDocumentationWorkspace(req.body?.projectId, ownerToken),
    });
  });

  app.post('/api/clarifications/sessions/:sessionId/follow-up', requireStore, (req, res) => {
    const ownerToken = req.get('X-Owner-Token') || '';
    const result = store.requestFollowUp({
      projectId: req.body?.projectId,
      ownerToken,
      sessionId: req.params.sessionId,
      requirementId: req.body?.requirementId,
      question: req.body?.question,
      reason: req.body?.reason,
      priority: req.body?.priority,
      answerType: req.body?.answerType,
      options: req.body?.options,
      actor: req.body?.actor,
    });
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.status(result.status).json(result.data);
  });

  app.post('/api/clarifications/sessions/:sessionId/expire', requireStore, (req, res) => {
    const ownerToken = req.get('X-Owner-Token') || '';
    const result = store.expireSession({
      projectId: req.body?.projectId,
      ownerToken,
      sessionId: req.params.sessionId,
    });
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json(result.data);
  });

  app.get(
    '/api/public/clarify/:token',
    requireStore,
    createRateLimiter({ maxRequests: 60 }),
    (req, res) => {
      const result = store.getPublicSession(req.params.token);
      if (result.error) {
        return res.status(result.status || 404).json({ error: result.error });
      }
      return res.json(result.data);
    }
  );

  app.post(
    '/api/public/clarify/:token/responses',
    requireStore,
    createRateLimiter({ maxRequests: 20 }),
    (req, res) => {
      const result = store.submitPublicResponses(req.params.token, {
        clientName: req.body?.clientName,
        answers: req.body?.answers,
      });
      if (result.error) {
        return res.status(result.status || 400).json({ error: result.error });
      }
      return res.status(result.status).json(result.data);
    }
  );

  // ==================== IMPROVEMENT 3: DOCUMENTATION & VERSIONING ====================

  app.post('/api/documentation/projects/generate', requireStore, createRateLimiter(), (req, res) => {
    const ownerToken = req.get('X-Owner-Token') || req.body?.ownerToken || '';
    const result = docStore.generateOrUpdateBrief({
      projectId: req.body?.projectId || '',
      ownerToken,
      projectName: req.body?.projectName,
      projectDescription: req.body?.projectDescription,
      analysis: req.body?.analysis,
      preferences: req.body?.preferences,
      changeSummary: req.body?.changeSummary,
      changeType: req.body?.changeType,
      createdBy: req.body?.createdBy,
    });
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.status(result.status).json(result.data);
  });

  app.get('/api/documentation/projects/:projectId', requireStore, (req, res) => {
    const ownerToken = req.get('X-Owner-Token') || '';
    const docData = docStore.getDocumentationWorkspace(req.params.projectId, ownerToken);
    if (!docData) {
      return res.status(403).json({ error: 'Unauthorized or project not found.' });
    }
    return res.json(docData);
  });

  app.get(
    '/api/documentation/projects/:projectId/versions/:versionNumber',
    requireStore,
    (req, res) => {
      const ownerToken = req.get('X-Owner-Token') || '';
      const result = docStore.getVersionSnapshot(
        req.params.projectId,
        ownerToken,
        req.params.versionNumber
      );
      if (result.error) {
        return res.status(result.status || 404).json({ error: result.error });
      }
      return res.json(result.data);
    }
  );

  app.get('/api/documentation/projects/:projectId/compare', requireStore, (req, res) => {
    const ownerToken = req.get('X-Owner-Token') || '';
    const fromV = req.query.from;
    const toV = req.query.to;
    if (!fromV || !toV) {
      return res.status(400).json({ error: 'Both "from" and "to" version query parameters are required.' });
    }
    const result = docStore.compareVersions(req.params.projectId, ownerToken, fromV, toV);
    if (result.error) {
      return res.status(result.status || 400).json({ error: result.error });
    }
    return res.json(result.data);
  });

  app.post(
    '/api/documentation/projects/:projectId/versions/:versionNumber/restore',
    requireStore,
    (req, res) => {
      const ownerToken = req.get('X-Owner-Token') || '';
      const result = docStore.restoreVersion({
        projectId: req.params.projectId,
        ownerToken,
        targetVersionNumber: req.params.versionNumber,
        actor: req.body?.actor || 'Project Owner',
      });
      if (result.error) {
        return res.status(result.status || 400).json({ error: result.error });
      }
      return res.status(result.status).json(result.data);
    }
  );

  app.get('/api/documentation/projects/:projectId/export/markdown', requireStore, (req, res) => {
    const ownerToken = req.get('X-Owner-Token') || '';
    const docData = docStore.getDocumentationWorkspace(req.params.projectId, ownerToken);
    if (!docData) {
      return res.status(403).json({ error: 'Unauthorized or project not found.' });
    }

    let snapshot = docData.currentBrief;
    if (req.query.version) {
      const vRes = docStore.getVersionSnapshot(
        req.params.projectId,
        ownerToken,
        req.query.version
      );
      if (vRes.error) return res.status(vRes.status).json({ error: vRes.error });
      snapshot = vRes.data.snapshot;
    }

    const markdown = generateBriefMarkdown(snapshot);
    const vLabel = snapshot?.overview?.versionLabel || 'v1';
    const slug = (snapshot?.overview?.projectName || 'vision-project-brief')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    if (req.query.download === '1') {
      res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${slug || 'project-brief'}-${vLabel}.md"`);
      return res.send(markdown);
    }

    return res.json({
      filename: `${slug || 'project-brief'}-${vLabel}.md`,
      versionLabel: vLabel,
      markdown,
    });
  });

  app.get('/api/documentation/projects/:projectId/export/pdf', requireStore, async (req, res) => {
    const ownerToken = req.get('X-Owner-Token') || '';
    const docData = docStore.getDocumentationWorkspace(req.params.projectId, ownerToken);
    if (!docData) {
      return res.status(403).json({ error: 'Unauthorized or project not found.' });
    }

    let snapshot = docData.currentBrief;
    if (req.query.version) {
      const vRes = docStore.getVersionSnapshot(
        req.params.projectId,
        ownerToken,
        req.query.version
      );
      if (vRes.error) return res.status(vRes.status).json({ error: vRes.error });
      snapshot = vRes.data.snapshot;
    }

    const pdfBuffer = await generateBriefPdfBuffer(snapshot);
    const vLabel = snapshot?.overview?.versionLabel || 'v1';
    const slug = (snapshot?.overview?.projectName || 'vision-project-brief')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${slug || 'project-brief'}-${vLabel}.pdf"`
    );
    return res.send(pdfBuffer);
  });

  app.post('/api/documentation/projects/:projectId/deliverables', requireStore, (req, res) => {
    const ownerToken = req.get('X-Owner-Token') || '';
    const result = docStore.addDeliverable({
      projectId: req.params.projectId,
      ownerToken,
      title: req.body?.title,
      description: req.body?.description,
      requirementCode: req.body?.requirementCode,
      acceptanceCriteria: req.body?.acceptanceCriteria,
      actor: req.body?.actor,
    });
    if (result.error) return res.status(result.status || 400).json({ error: result.error });
    return res.status(result.status).json(result.data);
  });

  app.patch(
    '/api/documentation/projects/:projectId/deliverables/:deliverableId',
    requireStore,
    (req, res) => {
      const ownerToken = req.get('X-Owner-Token') || '';
      const result = docStore.updateDeliverable({
        projectId: req.params.projectId,
        ownerToken,
        deliverableId: req.params.deliverableId,
        patch: req.body || {},
        actor: req.body?.actor,
      });
      if (result.error) return res.status(result.status || 400).json({ error: result.error });
      return res.status(result.status).json(result.data);
    }
  );

  app.post('/api/documentation/projects/:projectId/acceptance', requireStore, (req, res) => {
    const ownerToken = req.get('X-Owner-Token') || '';
    const result = docStore.addAcceptanceItem({
      projectId: req.params.projectId,
      ownerToken,
      criterion: req.body?.criterion,
      verificationMethod: req.body?.verificationMethod,
      requirementCode: req.body?.requirementCode,
      actor: req.body?.actor,
    });
    if (result.error) return res.status(result.status || 400).json({ error: result.error });
    return res.status(result.status).json(result.data);
  });

  app.patch(
    '/api/documentation/projects/:projectId/acceptance/:itemId',
    requireStore,
    (req, res) => {
      const ownerToken = req.get('X-Owner-Token') || '';
      const result = docStore.updateAcceptanceItem({
        projectId: req.params.projectId,
        ownerToken,
        itemId: req.params.itemId,
        patch: req.body || {},
        actor: req.body?.actor,
      });
      if (result.error) return res.status(result.status || 400).json({ error: result.error });
      return res.status(result.status).json(result.data);
    }
  );

  // Clean JSON error handler (handles malformed JSON & CORS errors)
  app.use((err, _req, res, _next) => {
    const status = err.message?.includes("CORS") ? 403 : 400;
    res.status(status).json({ error: err.message || "Bad request." });
  });

  return app;
}

const isMainModule =
  process.argv[1] &&
  import.meta.url.endsWith(
    process.argv[1].replace(/\\/g, "/").split("/").pop(),
  );

if (isMainModule) {
  const port = Number(process.env.PORT) || 3001;
  const db = await createDatabase();
  const app = createApp(db);
  app.listen(port, () => {
    console.log(`Vision API listening on http://localhost:${port}`);
  });
}
