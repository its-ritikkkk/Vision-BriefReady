import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase } from '../src/db.js';
import { createApp } from '../src/index.js';
import {
  recomputePendingQuestions,
  runDeterministicExtraction,
  verifyAndEnrichAnalysis,
} from '../src/verifier.js';
import {
  deriveSuggestedAcceptanceChecklist,
  normalizeDeliverableItem,
  recomputePendingQuestionsClient,
  syncAnalysisWithDashboard,
} from '../../client/src/utils/syncAnalysis.js';
import { formatBriefAsMarkdown } from '../../client/src/utils/markdown.js';

describe('Review & Export Synchronization Workflow (Improvement 1 + 2 + 3)', () => {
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

  it('removes payment gateway and order tracking questions once owner-approved while keeping budget and timeline blockers, and preserves audit history', async () => {
    const requestText = [
      'Hi, I want to develop an online food ordering website.',
      'Customers should be able to register, log in, search food items, add items to cart and place orders.',
      "The website should support online payments, but I haven't decided which payment gateway to use yet.",
      "I also want users to track their orders, although I'm not sure whether live GPS tracking is necessary or just basic order status updates will be sufficient.",
    ].join('\n');

    // Simulate realistic Gemini extraction matching the exact scenario (with undecided payment + tracking, missing budget + timeline)
    const rawExtraction = {
      summary: 'Online food ordering website with undecided payment gateway and order tracking mode.',
      items: [
        {
          dimension: 'scope',
          status: 'confirmed',
          title: 'Online food ordering website',
          detail: 'Core web platform for food ordering.',
          quote: 'online food ordering website',
          negated: false,
        },
        {
          dimension: 'features',
          status: 'confirmed',
          title: 'Customer login, search, and cart',
          detail: 'Core customer browsing and cart flow.',
          quote: 'register, log in, search food items, add items to cart',
          negated: false,
        },
        {
          dimension: 'features',
          status: 'unclear',
          title: 'Online payment gateway selection undecided',
          detail: 'Online payments wanted, payment gateway undecided.',
          quote: "haven't decided which payment gateway to use yet",
          negated: false,
        },
        {
          dimension: 'features',
          status: 'unclear',
          title: 'Order tracking method undecided (Live GPS vs basic status)',
          detail: 'Unclear whether live GPS tracking or basic order status updates is needed.',
          quote: "not sure whether live GPS tracking is necessary or just basic order status updates will be sufficient",
          negated: false,
        },
      ],
      questions: [
        {
          priority: 'blocker',
          dimension: 'budget',
          question: 'What is your target budget range for this food ordering website?',
          reason: 'Budget is completely missing, which is critical for scoping development work.',
        },
        {
          priority: 'blocker',
          dimension: 'timeline',
          question: 'By when do you need this website launched or delivered?',
          reason: 'Delivery timeline is currently undecided.',
        },
        {
          priority: 'important',
          dimension: 'features',
          question: 'Which payment gateway(s) would you prefer to integrate (e.g., Razorpay, Stripe, PayPal)?',
          reason: 'Payment gateway selection is pending decision.',
        },
        {
          priority: 'important',
          dimension: 'features',
          question: 'Would you prefer live GPS tracking or basic order status updates for the initial release?',
          reason: 'Order tracking complexity significantly affects scope and cost.',
        },
      ],
    };

    const initialAnalysis = verifyAndEnrichAnalysis(requestText, rawExtraction, 'test-ai');
    initialAnalysis.baseQuestions = initialAnalysis.questions;

    // Initial state must have Budget, Timeline, Payment gateway, and Order tracking questions
    assert.equal(initialAnalysis.metadata.counts.unclear, 2);
    assert.equal(initialAnalysis.metadata.counts.missing, 4); // budget, timeline, technology, assets
    assert.ok(initialAnalysis.questions.some((q) => /payment gateway/i.test(q.question)));
    assert.ok(initialAnalysis.questions.some((q) => /gps tracking|order status/i.test(q.question)));
    assert.ok(initialAnalysis.questions.some((q) => /budget/i.test(q.question)));
    assert.ok(initialAnalysis.questions.some((q) => /launched|timeline/i.test(q.question)));

    const paymentItem = initialAnalysis.items.find((i) => /payment gateway/i.test(i.title));
    const trackingItem = initialAnalysis.items.find((i) => /order tracking/i.test(i.title));
    const budgetItem = initialAnalysis.items.find((i) => i.dimension === 'budget');
    const timelineItem = initialAnalysis.items.find((i) => i.dimension === 'timeline');
    assert.ok(paymentItem && trackingItem && budgetItem && timelineItem);

    // Create Clarification Session in Improvement 2 DB
    const sessionRes = await fetch(`${baseUrl}/api/clarifications/sessions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'Food Ordering App',
        projectDescription: 'Food delivery website',
        requirements: initialAnalysis.items,
        questions: [
          {
            requirementCode: paymentItem.id,
            dimension: 'features',
            originalSourceText: paymentItem.quote,
            question: 'Which payment gateway(s) would you prefer to integrate?',
            reason: 'Payment gateway selection is pending decision.',
            priority: 'important',
            answerType: 'short_text',
          },
          {
            requirementCode: trackingItem.id,
            dimension: 'features',
            originalSourceText: trackingItem.quote,
            question: 'Would you prefer live GPS tracking or basic order status updates?',
            reason: 'Order tracking method affects scope.',
            priority: 'important',
            answerType: 'short_text',
          },
          {
            requirementCode: budgetItem.id,
            dimension: 'budget',
            originalSourceText: '',
            question: 'What is your target budget range?',
            reason: 'Budget is missing.',
            priority: 'blocker',
            answerType: 'short_text',
          },
        ],
      }),
    });
    assert.equal(sessionRes.status, 201);
    const { projectId, ownerToken, publicToken, dashboard: createdDash } = await sessionRes.json();

    const payQ = createdDash.questions.find((q) => q.requirementCode === paymentItem.id);
    const trackQ = createdDash.questions.find((q) => q.requirementCode === trackingItem.id);
    const budgetQ = createdDash.questions.find((q) => q.requirementCode === budgetItem.id);

    // Client submits Razorpay, Live GPS tracking, and a disputed budget guess
    const submitRes = await fetch(`${baseUrl}/api/public/clarify/${publicToken}/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientName: 'Restaurant Founder',
        answers: {
          [payQ.id]: 'Razorpay',
          [trackQ.id]: 'Live GPS tracking',
          [budgetQ.id]: 'Not sure yet',
        },
      }),
    });
    assert.equal(submitRes.status, 201);

    // BEFORE OWNER APPROVAL: pending_review must NOT confirm requirements or remove pending questions
    const pendingDashRes = await fetch(`${baseUrl}/api/clarifications/projects/${projectId}`, {
      headers: { 'X-Owner-Token': ownerToken },
    });
    const pendingDash = await pendingDashRes.json();
    assert.equal(pendingDash.stats.awaitingApproval, 3);
    assert.equal(pendingDash.stats.clarifiedRequirements, 0);

    const syncedBeforeApproval = syncAnalysisWithDashboard({
      analysis: initialAnalysis,
      brief: initialAnalysis.brief,
      checklist: initialAnalysis.checklist,
      approvedIds: [],
      dashboard: pendingDash,
    });
    assert.ok(
      syncedBeforeApproval.analysis.questions.some((q) => /payment gateway/i.test(q.question)),
      'Payment gateway question must remain while pending_review'
    );
    assert.ok(
      syncedBeforeApproval.analysis.questions.some((q) => /gps tracking/i.test(q.question)),
      'Order tracking question must remain while pending_review'
    );

    const payResp = pendingDash.responses.find((r) => r.requirementCode === paymentItem.id);
    const trackResp = pendingDash.responses.find((r) => r.requirementCode === trackingItem.id);
    const budgetResp = pendingDash.responses.find((r) => r.requirementCode === budgetItem.id);
    const activeSessionId = pendingDash.sessions[0].id;

    // Owner approves Payment Gateway = Razorpay and Order Tracking = Live GPS tracking, rejects "Not sure yet" budget
    const approvePayRes = await fetch(`${baseUrl}/api/clarifications/sessions/${activeSessionId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
      body: JSON.stringify({
        projectId,
        responseId: payResp.id,
        decision: 'approve',
        approverName: 'Lead PM',
      }),
    });
    assert.equal(approvePayRes.status, 200);

    const approveTrackRes = await fetch(`${baseUrl}/api/clarifications/sessions/${activeSessionId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
      body: JSON.stringify({
        projectId,
        responseId: trackResp.id,
        decision: 'approve',
        approverName: 'Lead PM',
      }),
    });
    assert.equal(approveTrackRes.status, 200);

    const rejectBudgetRes = await fetch(`${baseUrl}/api/clarifications/sessions/${activeSessionId}/review`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
      body: JSON.stringify({
        projectId,
        responseId: budgetResp.id,
        decision: 'reject',
        reason: 'Need a concrete USD or INR range.',
        approverName: 'Lead PM',
      }),
    });
    assert.equal(rejectBudgetRes.status, 200);
    const approvedDash = await rejectBudgetRes.json();

    // Historical questions & client responses must still be preserved in audit history
    assert.equal(approvedDash.questions.length, 3);
    assert.equal(approvedDash.responses.length, 3);
    assert.equal(approvedDash.history.length, 3);

    // Sync frontend analysis & check recomputed questions
    const syncedAfterApproval = syncAnalysisWithDashboard({
      analysis: initialAnalysis,
      brief: initialAnalysis.brief,
      checklist: initialAnalysis.checklist,
      approvedIds: [],
      dashboard: approvedDash,
    });

    // Payment gateway and Order tracking questions MUST be removed; Budget and Timeline MUST stay pending!
    const remainingQTexts = syncedAfterApproval.analysis.questions.map((q) => q.question);
    assert.equal(
      remainingQTexts.some((t) => /payment gateway/i.test(t)),
      false,
      `Expected payment gateway question to be removed, got: ${remainingQTexts.join(' | ')}`
    );
    assert.equal(
      remainingQTexts.some((t) => /gps tracking|order status/i.test(t)),
      false,
      `Expected order tracking question to be removed, got: ${remainingQTexts.join(' | ')}`
    );
    assert.equal(
      remainingQTexts.some((t) => /budget/i.test(t)),
      true,
      'Budget question must still be pending after budget answer rejection'
    );
    assert.equal(
      remainingQTexts.some((t) => /launched|timeline/i.test(t)),
      true,
      'Timeline question must still be pending'
    );

    // Counts must reflect updated clarified requirements consistently
    assert.equal(syncedAfterApproval.analysis.metadata.counts.clarified, 2);
    assert.equal(syncedAfterApproval.analysis.metadata.counts.unclear, 0);
    assert.equal(syncedAfterApproval.analysis.metadata.counts.missing, 4);
    assert.equal(syncedAfterApproval.analysis.metadata.counts.confirmed, 4); // 2 initial + 2 clarified

    // Backend /api/analyze/sync-questions endpoint must return identical synchronized questions and counts
    const syncApiRes = await fetch(`${baseUrl}/api/analyze/sync-questions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        items: syncedAfterApproval.analysis.items,
        questions: initialAnalysis.baseQuestions,
        approvedIds: [],
        negations: initialAnalysis.negations,
      }),
    });
    assert.equal(syncApiRes.status, 200);
    const syncApiBody = await syncApiRes.json();
    assert.deepEqual(
      syncApiBody.questions.map((q) => q.question),
      syncedAfterApproval.analysis.questions.map((q) => q.question)
    );
    assert.deepEqual(syncApiBody.counts, syncedAfterApproval.analysis.metadata.counts);

    // Exported Markdown in Documentation system reflects Razorpay & Live GPS tracking as Clarified,
    // while keeping Budget and Timeline as Pending Decisions
    const genDocRes = await fetch(`${baseUrl}/api/documentation/projects/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
      body: JSON.stringify({
        projectId,
        projectName: 'Food Ordering App',
        analysis: syncedAfterApproval.analysis,
      }),
    });
    assert.equal(genDocRes.status, 200);

    const mdRes = await fetch(`${baseUrl}/api/documentation/projects/${projectId}/export/markdown`, {
      headers: { 'X-Owner-Token': ownerToken },
    });
    assert.equal(mdRes.status, 200);
    const { markdown } = await mdRes.json();
    assert.match(markdown, /Razorpay/);
    assert.match(markdown, /Live GPS tracking/);
    assert.match(markdown, /Pending Decisions/i);
  });

  it('clears all pending questions when all items are confirmed/approved and restores them cleanly if an item becomes unresolved again', () => {
    const raw = runDeterministicExtraction(
      'Build a website with online payments, but I have not decided the payment gateway yet. Also need live tracking or basic status updates, not sure.'
    );
    const analysis = verifyAndEnrichAnalysis(
      'Build a website with online payments, but I have not decided the payment gateway yet. Also need live tracking or basic status updates, not sure.',
      raw,
      'deterministic'
    );
    const baseQuestions = analysis.questions;
    const allIds = analysis.items.map((i) => i.id);

    // Manually approving every unresolved item leaves 0 unclear, 0 missing, and 0 pending questions
    const allApproved = recomputePendingQuestionsClient({
      items: analysis.items,
      questions: baseQuestions,
      approvedIds: allIds,
    });
    assert.equal(allApproved.counts.unclear, 0);
    assert.equal(allApproved.counts.missing, 0);
    assert.equal(allApproved.questions.length, 0);

    // Server helper agrees
    const serverAllApproved = recomputePendingQuestions({
      items: analysis.items,
      questions: baseQuestions,
      approvedIds: allIds,
    });
    assert.equal(serverAllApproved.questions.length, 0);
    assert.equal(serverAllApproved.counts.confirmed, analysis.items.length);

    // Reopening Budget + Timeline puts only Budget & Timeline blockers back
    const budgetItem = analysis.items.find((i) => i.dimension === 'budget');
    const timelineItem = analysis.items.find((i) => i.dimension === 'timeline');
    const keptApprovedIds = allIds.filter(
      (id) => id !== budgetItem.id && id !== timelineItem.id
    );
    const partial = recomputePendingQuestionsClient({
      items: analysis.items,
      questions: baseQuestions,
      approvedIds: keptApprovedIds,
    });
    assert.equal(partial.counts.missing, 2);
    assert.equal(partial.questions.length, 2);
    assert.ok(partial.questions.every((q) => q.dimension === 'budget' || q.dimension === 'timeline'));
  });

  it('prevents duplicate summary sentences across repeated sync polls, normalizes legacy checked deliverables to Pending, and includes Acceptance Checklist + real version metadata in Markdown', () => {
    const baseAnalysis = {
      projectSummary: 'Online Food Ordering System specification.',
      items: [
        { id: 'REQ-001', dimension: 'scope', status: 'confirmed', title: 'Online Food Ordering Website', quote: 'food ordering website' },
        { id: 'REQ-002', dimension: 'features', status: 'unclear', title: 'Payment Gateway', quote: 'gateway undecided' },
        { id: 'REQ-003', dimension: 'features', status: 'unclear', title: 'Order Tracking', quote: 'tracking' },
      ],
      questions: [
        { id: 'q-1', priority: 'important', dimension: 'features', question: 'Which payment gateway?', relatedRequirementIds: ['REQ-002'] },
        { id: 'q-2', priority: 'important', dimension: 'features', question: 'Which order tracking?', relatedRequirementIds: ['REQ-003'] },
      ],
      negations: [],
    };
    const dashboard = {
      requirements: [
        { requirementCode: 'REQ-001', dimension: 'scope', title: 'Online Food Ordering Website', originalStatus: 'confirmed', currentStatus: 'confirmed' },
        { requirementCode: 'REQ-002', dimension: 'features', title: 'Payment Gateway', originalStatus: 'unclear', currentStatus: 'clarified', clarifiedValue: 'PayPal', approvedBy: 'Owner' },
        { requirementCode: 'REQ-003', dimension: 'features', title: 'Order Tracking', originalStatus: 'unclear', currentStatus: 'clarified', clarifiedValue: 'Live GPS tracking on a map', approvedBy: 'Owner' },
      ],
    };

    // Simulate legacy auto-checked localStorage deliverables alongside one manually Completed and one In Progress
    const legacyChecklist = [
      { id: 'deliv-1', text: 'Online Food Ordering Website', status: 'confirmed', checked: true },
      { id: 'deliv-2', text: 'Customer Core Features', status: 'clarified', checked: true },
      { id: 'deliv-3', text: 'Admin Dashboard', status: 'Completed', checked: true },
      { id: 'deliv-4', text: 'Restaurant Owner Portal', status: 'In Progress', checked: false },
    ].map(normalizeDeliverableItem);

    assert.equal(legacyChecklist[0].status, 'Pending');
    assert.equal(legacyChecklist[0].checked, false);
    assert.equal(legacyChecklist[1].status, 'Pending');
    assert.equal(legacyChecklist[1].checked, false);
    assert.equal(legacyChecklist[2].status, 'Completed');
    assert.equal(legacyChecklist[2].checked, true);
    assert.equal(legacyChecklist[3].status, 'In Progress');
    assert.equal(legacyChecklist[3].checked, false);

    // Run 4 repeated polling cycles (15s dashboard refresh) and verify summary sentence never duplicates!
    let state = {
      analysis: baseAnalysis,
      brief: {
        projectSummary: baseAnalysis.projectSummary,
        confirmedScope: 'Online Food Ordering Website',
        confirmedFeatures: 'To be confirmed',
        timeline: '2026-12-18',
        budget: '5000',
        technology: 'React.js, Node.js, Express.js and MongoDB',
        contentAndAssets: 'To be confirmed',
        definitionOfDone: 'To be confirmed',
      },
      checklist: legacyChecklist,
    };

    for (let i = 0; i < 4; i++) {
      state = syncAnalysisWithDashboard({ ...state, dashboard });
    }

    const summary = state.analysis.projectSummary;
    const dupMatches = summary.match(/All identified requirements are confirmed or owner-approved/gi) || [];
    assert.equal(dupMatches.length, 1, `Expected sentence once, got ${dupMatches.length}: ${summary}`);
    assert.equal(state.analysis.questions.length, 0);

    // Derived acceptance checklist items all start Pending
    const acceptance = deriveSuggestedAcceptanceChecklist(state.analysis.items, []);
    assert.equal(acceptance.length, 3);
    assert.ok(acceptance.every((a) => a.status === 'Pending'));

    // Markdown export preserves [ ] Pending, [~] In Progress, [x] Completed, Acceptance Checklist & actual version metadata
    const md = formatBriefAsMarkdown({
      originalRequest: 'Online Food Ordering request',
      brief: state.brief,
      checklist: state.checklist,
      acceptanceChecklist: acceptance,
      docWorkspace: { versions: [{ versionLabel: 'v4', createdAt: '2026-12-17T14:00:00.000Z' }] },
      items: state.analysis.items,
      questions: state.analysis.questions,
    });
    assert.match(md, /Documentation Version.*`v4`/);
    assert.match(md, /- \[ \] \*\*Pending:\*\* Online Food Ordering Website/);
    assert.match(md, /- \[~\] \*\*In Progress:\*\* Restaurant Owner Portal/);
    assert.match(md, /- \[x\] \*\*Completed:\*\* Admin Dashboard/);
    assert.match(md, /## Acceptance Checklist/);
    assert.match(md, /REQ-002/);
  });
});
