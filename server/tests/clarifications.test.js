import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../src/db.js';
import { createApp } from '../src/index.js';
import { runDeterministicExtraction, verifyAndEnrichAnalysis } from '../src/verifier.js';
import { buildDraftClarificationQuestions } from '../src/clarifications.js';

describe('Interactive Client Clarification & Approval System (E2E API + DB)', () => {
  let db;
  let server;
  let baseUrl;

  before(async () => {
    db = await createDatabase(':memory:');
    const app = createApp(db);
    await new Promise((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address();
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  after(() => {
    server?.close();
    db?.close();
  });

  it('runs the complete owner-to-client-to-owner clarification lifecycle and enforces security isolation', async () => {
    // 1. Analyze a request with unresolved requirements
    const raw = runDeterministicExtraction('Need a modern website for my store by next month.');
    const analysis = verifyAndEnrichAnalysis(
      'Need a modern website for my store by next month.',
      raw,
      'deterministic'
    );
    const draftQuestions = buildDraftClarificationQuestions({ analysis });
    assert.ok(draftQuestions.length >= 3);

    // Ensure multiple answer types are generated cleanly
    const targetDateQ = draftQuestions.find((q) => q.answerType === 'date');
    const budgetNumQ = draftQuestions.find((q) => q.answerType === 'number');
    const scopeMultiQ = draftQuestions.find((q) => q.answerType === 'multiple_choice');
    const styleLongQ = draftQuestions.find((q) => q.answerType === 'long_text');
    assert.ok(targetDateQ && budgetNumQ);

    // Add a yes_no and single_choice question to cover all 7 input types end-to-end
    const sessionQuestions = [
      ...draftQuestions,
      {
        requirementCode: 'REQ-002',
        dimension: 'features',
        originalSourceText: 'Not specified in original request',
        question: 'Do you need user accounts in v1?',
        reason: 'Affects authentication setup.',
        priority: 'High',
        answerType: 'yes_no',
        options: [],
      },
      {
        requirementCode: 'REQ-001',
        dimension: 'scope',
        originalSourceText: 'website for my store',
        question: 'Which layout style do you prefer?',
        reason: 'Clarifies page structure.',
        priority: 'Medium',
        answerType: 'single_choice',
        options: ['Single-page', 'Multi-page'],
      },
    ];

    // 2. Owner creates a clarification session
    const createRes = await fetch(`${baseUrl}/api/clarifications/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'Store Website Launch',
        projectDescription: 'Clarifying scope before build',
        welcomeMessage: 'Please confirm these details.',
        expiresInDays: 7,
        requirements: analysis.items,
        questions: sessionQuestions,
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.ok(created.projectId);
    assert.ok(created.ownerToken);
    assert.ok(created.publicToken);
    assert.equal(created.publicToken.length >= 24, true);

    // 3. Client opens public link without login; verify no internal data leaks
    const pubRes = await fetch(`${baseUrl}/api/public/clarify/${created.publicToken}`);
    assert.equal(pubRes.status, 200);
    const pubData = await pubRes.json();
    assert.equal(pubData.projectName, 'Store Website Launch');
    assert.equal(pubData.projectId, undefined);
    assert.equal(pubData.ownerToken, undefined);
    assert.equal(pubData.questions[0].requirementCode, undefined);
    assert.equal(pubData.questions[0].originalSourceText, undefined);

    // 4. Client submits valid answers
    const answers = {};
    for (const q of pubData.questions) {
      if (q.answerType === 'date') answers[q.id] = '2026-07-15';
      else if (q.answerType === 'number') answers[q.id] = '2500';
      else if (q.answerType === 'yes_no') answers[q.id] = 'Yes';
      else if (q.answerType === 'single_choice') answers[q.id] = q.options[1];
      else if (q.answerType === 'multiple_choice') answers[q.id] = [q.options[0], q.options[1]];
      else if (q.answerType === 'long_text') answers[q.id] = 'Clean minimal look like Apple Store.';
      else answers[q.id] = 'Shopify or Next.js on Vercel';
    }

    const submitRes = await fetch(`${baseUrl}/api/public/clarify/${created.publicToken}/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientName: 'Alex Storeowner', answers }),
    });
    assert.equal(submitRes.status, 201);
    const submitted = await submitRes.json();
    assert.equal(submitted.sessionStatus, 'submitted');

    // 5. Client cannot overwrite already submitted answers
    const resubmitRes = await fetch(`${baseUrl}/api/public/clarify/${created.publicToken}/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientName: 'Alex', answers }),
    });
    assert.equal(resubmitRes.status, 409);

    // 6. Owner checks dashboard: responses remain Pending Review (not auto-approved)
    const dashRes = await fetch(`${baseUrl}/api/clarifications/projects/${created.projectId}`, {
      headers: { 'X-Owner-Token': created.ownerToken },
    });
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.equal(dash.stats.awaitingApproval, pubData.questions.length);
    assert.equal(dash.stats.approvedCount, 0);

    // 7. Owner approves the timeline response -> requirement becomes Clarified, source text preserved
    const timelineResp = dash.responses.find((r) => r.answerType === 'date');
    const approveRes = await fetch(
      `${baseUrl}/api/clarifications/sessions/${created.sessionId}/review`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': created.ownerToken,
        },
        body: JSON.stringify({
          projectId: created.projectId,
          responseId: timelineResp.id,
          decision: 'approve',
          approverName: 'Rishaw',
        }),
      }
    );
    assert.equal(approveRes.status, 200);
    const afterApprove = await approveRes.json();
    assert.equal(afterApprove.stats.approvedCount, 1);
    const clarifiedReq = afterApprove.requirements.find(
      (r) => r.requirementCode === timelineResp.requirementCode
    );
    assert.equal(clarifiedReq.currentStatus, 'clarified');
    assert.equal(clarifiedReq.clarifiedValue, '2026-07-15');
    assert.equal(clarifiedReq.approvedBy, 'Rishaw');
    assert.ok(clarifiedReq.originalSourceText.toLowerCase().includes('next month'));

    // 8. Owner rejects the budget response -> requirement stays unresolved (missing/unclear)
    const budgetResp = afterApprove.responses.find((r) => r.answerType === 'number');
    const rejectRes = await fetch(
      `${baseUrl}/api/clarifications/sessions/${created.sessionId}/review`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': created.ownerToken,
        },
        body: JSON.stringify({
          projectId: created.projectId,
          responseId: budgetResp.id,
          decision: 'reject',
          reason: 'Please confirm currency (USD vs INR).',
        }),
      }
    );
    assert.equal(rejectRes.status, 200);
    const afterReject = await rejectRes.json();
    assert.equal(afterReject.stats.rejectedCount, 1);
    const budgetReq = afterReject.requirements.find(
      (r) => r.requirementCode === budgetResp.requirementCode
    );
    assert.notEqual(budgetReq.currentStatus, 'clarified');

    // 9. Owner requests further clarification on the same public link
    const followUpRes = await fetch(
      `${baseUrl}/api/clarifications/sessions/${created.sessionId}/follow-up`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': created.ownerToken,
        },
        body: JSON.stringify({
          projectId: created.projectId,
          requirementId: budgetReq.id,
          question: 'Is the $2,500 budget in USD or INR?',
          priority: 'High',
          answerType: 'single_choice',
          options: ['USD ($)', 'INR (₹)'],
        }),
      }
    );
    assert.equal(followUpRes.status, 201);

    const pubFollowUpRes = await fetch(`${baseUrl}/api/public/clarify/${created.publicToken}`);
    const pubFollowUp = await pubFollowUpRes.json();
    const unanswered = pubFollowUp.questions.filter((q) => !q.answered);
    assert.equal(unanswered.length, 1);
    assert.equal(unanswered[0].roundNumber, 2);

    // Client answers follow-up question cleanly
    const followUpSubmit = await fetch(
      `${baseUrl}/api/public/clarify/${created.publicToken}/responses`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          answers: { [unanswered[0].id]: 'USD ($)' },
        }),
      }
    );
    assert.equal(followUpSubmit.status, 201);

    // 10. Invalid & expired link handling
    const invalidRes = await fetch(`${baseUrl}/api/public/clarify/nonexistent-fake-token`);
    assert.equal(invalidRes.status, 404);

    const expireRes = await fetch(
      `${baseUrl}/api/clarifications/sessions/${created.sessionId}/expire`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': created.ownerToken,
        },
        body: JSON.stringify({ projectId: created.projectId }),
      }
    );
    assert.equal(expireRes.status, 200);

    const expiredPublicRes = await fetch(`${baseUrl}/api/public/clarify/${created.publicToken}`);
    assert.equal(expiredPublicRes.status, 410);

    // 11. Cross-project authorization isolation: Project B cannot access or review Project A
    const createProjectB = await fetch(`${baseUrl}/api/clarifications/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'Project B',
        questions: [
          {
            requirementCode: 'REQ-001',
            dimension: 'scope',
            question: 'How many pages are needed for Project B?',
            priority: 'High',
            answerType: 'short_text',
          },
        ],
      }),
    });
    assert.equal(createProjectB.status, 201);
    const projectB = await createProjectB.json();

    const crossRead = await fetch(`${baseUrl}/api/clarifications/projects/${created.projectId}`, {
      headers: { 'X-Owner-Token': projectB.ownerToken },
    });
    assert.equal(crossRead.status, 403);

    const crossReview = await fetch(
      `${baseUrl}/api/clarifications/sessions/${created.sessionId}/review`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': projectB.ownerToken,
        },
        body: JSON.stringify({
          projectId: created.projectId,
          responseId: timelineResp.id,
          decision: 'approve',
        }),
      }
    );
    assert.equal(crossReview.status, 403);
  });

  it('BUG-02 & BUG-03: allows partial public clarification submissions and unique REQ-NEW mapping', async () => {
    const createRes = await fetch(`${baseUrl}/api/clarifications/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'Smart Library Partial Test',
        questions: [
          {
            requirementCode: 'REQ-005',
            dimension: 'features',
            question: 'Which notification channel should be used?',
            priority: 'High',
            answerType: 'short_text',
          },
          {
            requirementCode: 'GENERAL',
            dimension: 'features',
            question: 'How long should reserved books be held?',
            priority: 'Medium',
            answerType: 'short_text',
          },
          {
            requirementCode: 'REQ-009',
            dimension: 'timeline',
            question: 'What is the final project delivery deadline?',
            priority: 'High',
            answerType: 'date',
          },
        ],
      }),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();

    const generalQ = created.dashboard.questions.find((q) => /reserved books be held/i.test(q.question));
    assert.match(generalQ.requirementCode, /^REQ-NEW-\d+$/);
    const notifQ = created.dashboard.questions.find((q) => /notification channel/i.test(q.question));
    const deadlineQ = created.dashboard.questions.find((q) => /delivery deadline/i.test(q.question));

    // Partial submission: answer only 2 of 3 questions, leave deadline unanswered
    const partialRes = await fetch(`${baseUrl}/api/public/clarify/${created.publicToken}/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientName: 'Dr. Rao',
        answers: {
          [notifQ.id]: 'Email only',
          [generalQ.id]: '2 days',
        },
      }),
    });
    assert.equal(partialRes.status, 201);
    const partialData = await partialRes.json();
    assert.equal(partialData.sessionStatus, 'active');
    assert.equal(partialData.submittedCount, 2);
    assert.equal(partialData.pendingClientCount, 1);

    // Public session reload shows 2 locked and Q3 still open
    const publicCheck = await fetch(`${baseUrl}/api/public/clarify/${created.publicToken}`);
    const publicJson = await publicCheck.json();
    assert.equal(publicJson.sessionStatus, 'active');
    assert.equal(publicJson.questions.find((q) => q.id === notifQ.id).answered, true);
    assert.equal(publicJson.questions.find((q) => q.id === deadlineQ.id).answered, false);

    // Re-submitting already-answered Q1 is blocked with 409
    const duplicateRes = await fetch(`${baseUrl}/api/public/clarify/${created.publicToken}/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientName: 'Dr. Rao',
        answers: { [notifQ.id]: 'SMS instead' },
      }),
    });
    assert.equal(duplicateRes.status, 409);

    // Later partial submission completes the remaining deadline question
    const completeRes = await fetch(`${baseUrl}/api/public/clarify/${created.publicToken}/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientName: 'Dr. Rao',
        answers: { [deadlineQ.id]: '2026-12-30' },
      }),
    });
    assert.equal(completeRes.status, 201);
    const completeData = await completeRes.json();
    assert.equal(completeData.sessionStatus, 'submitted');
    assert.equal(completeData.submittedCount, 1);
    assert.equal(completeData.pendingClientCount, 0);
  });
});
