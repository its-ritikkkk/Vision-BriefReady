import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { createDatabase } from '../src/db.js';
import { createApp } from '../src/index.js';
import { runDeterministicExtraction, verifyAndEnrichAnalysis } from '../src/verifier.js';
import { buildDraftClarificationQuestions } from '../src/clarifications.js';

function extractPdfStrings(pdfBuf) {
  const raw = pdfBuf.toString('latin1');
  const streamRegex = /stream\r?\n([\s\S]*?)endstream/g;
  const parts = [];
  let match;
  while ((match = streamRegex.exec(raw)) !== null) {
    const slice = Buffer.from(match[1], 'latin1');
    let content;
    try {
      content = zlib.inflateSync(slice).toString('latin1');
    } catch {
      content = match[1];
    }
    // Decode PDFKit hex-encoded glyph runs (<50617950616c>) inside TJ/Tj text operators
    const hexRuns = [...content.matchAll(/<([0-9a-fA-F]+)>/g)]
      .map((m) => Buffer.from(m[1], 'hex').toString('utf8'))
      .join('');
    parts.push(`${content}\n${hexRuns}`);
  }
  return parts.join('\n');
}

describe('Project Documentation, Export & Version History System (Tests 1-18)', () => {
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

  it('supports end-to-end documentation generation, PDF/Markdown export, version snapshots, diff, restore, checklists, and isolation', async () => {
    // Prepare analyzed request with confirmed + unresolved + negation
    const source =
      'Build a website for our dental clinic with a contact form. No payments needed. Launch next month.';
    const raw = runDeterministicExtraction(source);
    const analysis = verifyAndEnrichAnalysis(source, raw, 'deterministic');

    // 1 & 9. Generate initial project brief -> creates v1
    const genRes = await fetch(`${baseUrl}/api/documentation/projects/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'Dental Clinic Portal',
        projectDescription: 'Clinic website with contact form and confirmed timeline.',
        analysis,
      }),
    });
    assert.equal(genRes.status, 201);
    const genData = await genRes.json();
    assert.equal(genData.versionCreated, true);
    assert.equal(genData.currentVersion.versionNumber, 1);

    const { projectId, ownerToken } = genData;
    const v1Brief = genData.currentVersion.snapshot;

    // 1-3. Verify confirmed, unresolved pending decisions, source evidence, and initial Pending status on deliverables/acceptance
    assert.ok(v1Brief.confirmedRequirements.length >= 2);
    assert.ok(v1Brief.unresolvedRequirements.length >= 2);
    assert.ok(v1Brief.sourceEvidence.length >= 3);
    assert.ok(v1Brief.deliverables.every((d) => d.status === 'Pending'));
    assert.ok(v1Brief.acceptanceChecklist.every((a) => a.status === 'Pending'));

    // 17. Regenerating unchanged brief does NOT create a duplicate version
    const regenRes = await fetch(`${baseUrl}/api/documentation/projects/generate`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Token': ownerToken,
      },
      body: JSON.stringify({
        projectId,
        projectName: 'Dental Clinic Portal',
        projectDescription: 'Clinic website with contact form and confirmed timeline.',
        analysis,
      }),
    });
    assert.equal(regenRes.status, 200);
    const regenData = await regenRes.json();
    assert.equal(regenData.versionCreated, false);
    assert.equal(regenData.currentVersion.versionNumber, 1);

    // 4, 5, 10. Integration with Improvement 2: create clarification session, submit client answers, approve 1 & reject 1
    const draftQs = buildDraftClarificationQuestions({ analysis });
    const sessionRes = await fetch(`${baseUrl}/api/clarifications/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Token': ownerToken,
      },
      body: JSON.stringify({
        projectId,
        projectName: 'Dental Clinic Portal',
        questions: draftQs,
      }),
    });
    assert.equal(sessionRes.status, 201);
    const sessionData = await sessionRes.json();

    const pubRes = await fetch(`${baseUrl}/api/public/clarify/${sessionData.publicToken}`);
    const pubData = await pubRes.json();
    const answers = {};
    for (const q of pubData.questions) {
      if (q.answerType === 'date') answers[q.id] = '2026-08-15';
      else if (q.answerType === 'number') answers[q.id] = '1500';
      else if (q.answerType === 'single_choice') answers[q.id] = q.options[0];
      else if (q.answerType === 'multiple_choice') answers[q.id] = [q.options[0]];
      else if (q.answerType === 'yes_no') answers[q.id] = 'Yes';
      else answers[q.id] = 'WordPress on Cloudways';
    }

    const submitRes = await fetch(
      `${baseUrl}/api/public/clarify/${sessionData.publicToken}/responses`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientName: 'Dr. Mehta', answers }),
      }
    );
    assert.equal(submitRes.status, 201);

    const dashRes = await fetch(`${baseUrl}/api/clarifications/projects/${projectId}`, {
      headers: { 'X-Owner-Token': ownerToken },
    });
    const dashData = await dashRes.json();
    const timelineResp = dashData.responses.find((r) => r.answerType === 'date');
    const budgetResp = dashData.responses.find((r) => r.answerType === 'number');

    // Reject budget response -> must NOT create confirmed decision
    const rejectRes = await fetch(
      `${baseUrl}/api/clarifications/sessions/${sessionData.sessionId}/review`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': ownerToken,
        },
        body: JSON.stringify({
          projectId,
          responseId: budgetResp.id,
          decision: 'reject',
          reason: 'Currency not specified.',
        }),
      }
    );
    assert.equal(rejectRes.status, 200);

    // Approve timeline response -> must create v2 automatically!
    const approveRes = await fetch(
      `${baseUrl}/api/clarifications/sessions/${sessionData.sessionId}/review`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': ownerToken,
        },
        body: JSON.stringify({
          projectId,
          responseId: timelineResp.id,
          decision: 'approve',
          approverName: 'Ritik',
        }),
      }
    );
    assert.equal(approveRes.status, 200);
    const approvePayload = await approveRes.json();
    assert.equal(approvePayload.documentation.versions[0].versionNumber, 2);
    assert.equal(approvePayload.documentation.versions[0].changeType, 'clarification_approved');

    const v2Brief = approvePayload.documentation.currentBrief;
    assert.equal(v2Brief.approvedClarifications.length, 1);
    assert.equal(v2Brief.approvedClarifications[0].clientResponse, '2026-08-15');
    // Rejected response stays in pendingAndRejectedClarifications, NOT approvedClarifications
    assert.ok(
      v2Brief.pendingAndRejectedClarifications.some(
        (p) => p.status === 'Rejected' && p.clientResponse === '1500'
      )
    );

    // 11. Verify v1 snapshot remained completely immutable!
    const v1CheckRes = await fetch(
      `${baseUrl}/api/documentation/projects/${projectId}/versions/1`,
      { headers: { 'X-Owner-Token': ownerToken } }
    );
    const v1Check = await v1CheckRes.json();
    assert.equal(v1Check.snapshot.approvedClarifications.length, 0);

    // 12. Compare v1 and v2
    const cmpRes = await fetch(
      `${baseUrl}/api/documentation/projects/${projectId}/compare?from=1&to=2`,
      { headers: { 'X-Owner-Token': ownerToken } }
    );
    assert.equal(cmpRes.status, 200);
    const cmp = await cmpRes.json();
    assert.equal(cmp.newlyApprovedClarifications.length, 1);
    assert.equal(cmp.resolvedPendingDecisions.length, 1);
    assert.ok(cmp.requirements.modified.length >= 1);

    // 14. Update deliverable status -> creates v3
    const firstDeliv = v2Brief.deliverables[0];
    const updDelivRes = await fetch(
      `${baseUrl}/api/documentation/projects/${projectId}/deliverables/${firstDeliv.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': ownerToken,
        },
        body: JSON.stringify({ status: 'In Progress' }),
      }
    );
    assert.equal(updDelivRes.status, 200);
    const afterDeliv = await updDelivRes.json();
    assert.equal(afterDeliv.versionCreated, true);
    assert.equal(afterDeliv.documentation.versions[0].versionNumber, 3);

    // 15. Update acceptance checklist item -> creates v4
    const firstAcc = v2Brief.acceptanceChecklist[0];
    const updAccRes = await fetch(
      `${baseUrl}/api/documentation/projects/${projectId}/acceptance/${firstAcc.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': ownerToken,
        },
        body: JSON.stringify({ status: 'Completed' }),
      }
    );
    assert.equal(updAccRes.status, 200);
    const afterAcc = await updAccRes.json();
    assert.equal(afterAcc.documentation.versions[0].versionNumber, 4);

    // 7. Export Markdown & verify Sections A-H and zero secret leakage
    const mdRes = await fetch(
      `${baseUrl}/api/documentation/projects/${projectId}/export/markdown`,
      { headers: { 'X-Owner-Token': ownerToken } }
    );
    assert.equal(mdRes.status, 200);
    const mdPayload = await mdRes.json();
    assert.match(mdPayload.markdown, /# Dental Clinic Portal \(v4\)/);
    assert.match(mdPayload.markdown, /## A\. Project Overview/);
    assert.match(mdPayload.markdown, /## B\. Confirmed Requirements/);
    assert.match(mdPayload.markdown, /## C\. Unresolved Requirements & Pending Decisions/);
    assert.match(mdPayload.markdown, /## D\. Source Evidence & Traceability/);
    assert.match(mdPayload.markdown, /## E\. Client-Approved Clarifications/);
    assert.match(mdPayload.markdown, /2026-08-15/);
    assert.match(mdPayload.markdown, /## F\. Deliverables Checklist/);
    assert.match(mdPayload.markdown, /## G\. Acceptance Checklist/);
    assert.match(mdPayload.markdown, /## H\. Important Decisions & Scope Notes/);
    assert.equal(mdPayload.markdown.includes(ownerToken), false);

    // 6 & 8. Export PDF & verify valid multi-page PDF binary without secret leakage
    const pdfRes = await fetch(
      `${baseUrl}/api/documentation/projects/${projectId}/export/pdf`,
      { headers: { 'X-Owner-Token': ownerToken } }
    );
    assert.equal(pdfRes.status, 200);
    assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    const pdfText = pdfBuf.toString('latin1');
    assert.ok(pdfText.startsWith('%PDF-1.'));
    assert.ok(pdfText.includes('%%EOF'));
    assert.ok(pdfBuf.length > 3000);
    assert.equal(pdfText.includes(ownerToken), false);
    // Verify multiple PDF Page objects exist (Cover + TOC + Sections)
    const pageMatches = pdfText.match(/\/Type \/Page\b/g) || [];
    assert.ok(pageMatches.length >= 3, `Expected >= 3 PDF pages, got ${pageMatches.length}`);

    // 13. Restore v1 -> creates v5 without deleting v1..v4
    const restoreRes = await fetch(
      `${baseUrl}/api/documentation/projects/${projectId}/versions/1/restore`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': ownerToken,
        },
        body: JSON.stringify({ actor: 'Ritik' }),
      }
    );
    assert.equal(restoreRes.status, 201);
    const restoreData = await restoreRes.json();
    assert.equal(restoreData.restoredFromVersion, 1);
    assert.equal(restoreData.newVersion.versionNumber, 5);
    assert.equal(restoreData.newVersion.changeType, 'version_restored');
    assert.equal(restoreData.documentation.versions.length, 5);

    // 16. Cross-project authorization isolation
    const projectBRes = await fetch(`${baseUrl}/api/documentation/projects/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'Project B',
        analysis,
      }),
    });
    const projectB = await projectBRes.json();

    const crossDocRead = await fetch(`${baseUrl}/api/documentation/projects/${projectId}`, {
      headers: { 'X-Owner-Token': projectB.ownerToken },
    });
    assert.equal(crossDocRead.status, 403);

    const crossPdf = await fetch(
      `${baseUrl}/api/documentation/projects/${projectId}/export/pdf`,
      { headers: { 'X-Owner-Token': projectB.ownerToken } }
    );
    assert.equal(crossPdf.status, 403);

    const crossRestore = await fetch(
      `${baseUrl}/api/documentation/projects/${projectId}/versions/1/restore`,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': projectB.ownerToken,
        },
      }
    );
    assert.equal(crossRestore.status, 403);
  });

  it('maintains summary, deliverable status, acceptance criteria, pagination, and version consistency for Online Food Ordering System', async () => {
    const requestText = [
      'Hi, I want to develop an online food ordering website.',
      'Customers should be able to register, log in, search food items, add to cart, and place orders.',
      "The website should support online payments, but I haven't decided which payment gateway to use yet.",
      "I also want users to track their orders, although I'm not sure whether live GPS tracking is necessary.",
    ].join('\n');

    const rawExtraction = {
      summary:
        'Online food ordering website with undecided payment gateway and order tracking mode. Technology stack, budget, and delivery timeline require confirmation.',
      items: [
        {
          dimension: 'scope',
          status: 'confirmed',
          title: 'Online food ordering website',
          detail: 'Core customer food ordering platform.',
          quote: 'online food ordering website',
          negated: false,
        },
        {
          dimension: 'features',
          status: 'confirmed',
          title: 'Customer Registration & Login',
          detail: 'Customers register and log in.',
          quote: 'register, log in',
          negated: false,
        },
        {
          dimension: 'features',
          status: 'unclear',
          title: 'Payment gateway selection undecided',
          detail: 'Payment gateway pending client choice.',
          quote: "haven't decided which payment gateway to use yet",
          negated: false,
        },
        {
          dimension: 'features',
          status: 'unclear',
          title: 'Order tracking method undecided',
          detail: 'GPS vs basic updates pending.',
          quote: "not sure whether live GPS tracking is necessary",
          negated: false,
        },
      ],
      questions: [],
    };

    const initialAnalysis = verifyAndEnrichAnalysis(requestText, rawExtraction, 'test-ai');
    // Deliverables from initial analysis must NOT be auto-checked
    assert.ok(initialAnalysis.checklist.every((c) => c.checked === false && c.status === 'Pending'));

    // Generate v1 project documentation
    const genRes = await fetch(`${baseUrl}/api/documentation/projects/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectName: 'Online Food Ordering System',
        projectDescription:
          'The client wants to build a responsive online food ordering website supporting customer registration, search, cart management, online payments (gateway undecided), order confirmation, and order tracking (unsure between live GPS or basic status). It also includes restaurant owner controls. Technology stack, budget, and timeline are currently undecided.',
        analysis: initialAnalysis,
      }),
    });
    assert.equal(genRes.status, 201);
    const { projectId, ownerToken, documentation: v1Doc } = await genRes.json();

    const v1SummarySnap = v1Doc.currentBrief;
    assert.equal(v1SummarySnap.unresolvedRequirements.length, 6); // payment, tracking, tech, timeline, budget, assets

    // Create Improvement 2 Clarification Session for all 5 approved topics
    const payItem = initialAnalysis.items.find((i) => /payment gateway/i.test(i.title));
    const trackItem = initialAnalysis.items.find((i) => /order tracking/i.test(i.title));
    const techItem = initialAnalysis.items.find((i) => i.dimension === 'technology');
    const budgetItem = initialAnalysis.items.find((i) => i.dimension === 'budget');
    const timelineItem = initialAnalysis.items.find((i) => i.dimension === 'timeline');

    const sessionRes = await fetch(`${baseUrl}/api/clarifications/sessions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Token': ownerToken,
      },
      body: JSON.stringify({
        projectId,
        projectName: 'Online Food Ordering System',
        questions: [
          { requirementCode: payItem.id, dimension: 'features', question: 'Which payment gateway?', answerType: 'short_text' },
          { requirementCode: trackItem.id, dimension: 'features', question: 'Which order tracking mode?', answerType: 'short_text' },
          { requirementCode: techItem.id, dimension: 'technology', question: 'Preferred technology stack?', answerType: 'short_text' },
          { requirementCode: budgetItem.id, dimension: 'budget', question: 'Target budget?', answerType: 'number' },
          { requirementCode: timelineItem.id, dimension: 'timeline', question: 'Target delivery date?', answerType: 'date' },
        ],
      }),
    });
    assert.equal(sessionRes.status, 201);
    const { sessionId, publicToken, dashboard } = await sessionRes.json();

    const qPay = dashboard.questions.find((q) => q.requirementCode === payItem.id);
    const qTrack = dashboard.questions.find((q) => q.requirementCode === trackItem.id);
    const qTech = dashboard.questions.find((q) => q.requirementCode === techItem.id);
    const qBudget = dashboard.questions.find((q) => q.requirementCode === budgetItem.id);
    const qTimeline = dashboard.questions.find((q) => q.requirementCode === timelineItem.id);

    // Client submits the 5 specified answers
    const subRes = await fetch(`${baseUrl}/api/public/clarify/${publicToken}/responses`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        clientName: 'FoodCo Owner',
        answers: {
          [qPay.id]: 'PayPal',
          [qTrack.id]: 'Live GPS tracking on a map',
          [qTech.id]: 'React.js, Node.js, Express.js and MongoDB',
          [qBudget.id]: '5000',
          [qTimeline.id]: '2026-12-18',
        },
      }),
    });
    assert.equal(subRes.status, 201);

    const dashRes = await fetch(`${baseUrl}/api/clarifications/projects/${projectId}`, {
      headers: { 'X-Owner-Token': ownerToken },
    });
    const dash = await dashRes.json();

    // Owner approves every response sequentially (creating immutable snapshots v2..v6)
    for (const resp of dash.responses) {
      const revRes = await fetch(`${baseUrl}/api/clarifications/sessions/${sessionId}/review`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': ownerToken,
        },
        body: JSON.stringify({
          projectId,
          responseId: resp.id,
          decision: 'approve',
          approverName: 'Engineering Lead',
        }),
      });
      assert.equal(revRes.status, 200);
    }

    // Fetch latest documentation workspace
    const docRes = await fetch(`${baseUrl}/api/documentation/projects/${projectId}`, {
      headers: { 'X-Owner-Token': ownerToken },
    });
    const docData = await docRes.json();
    const latestBrief = docData.currentBrief;

    // 1 & 2. Project Summary starts cleanly (never truncated to "It also includes..."), displays all 5 approved values & never repeats "undecided"
    const summaryLower = latestBrief.overview.projectSummary.toLowerCase();
    assert.ok(
      latestBrief.overview.projectSummary.startsWith('The client wants to build'),
      `Expected complete opening sentence, got: ${latestBrief.overview.projectSummary}`
    );
    assert.equal(/\s\./.test(latestBrief.overview.projectSummary), false);
    assert.ok(latestBrief.overview.projectSummary.includes('PayPal'));
    assert.ok(latestBrief.overview.projectSummary.includes('Live GPS tracking on a map'));
    assert.ok(latestBrief.overview.projectSummary.includes('React.js, Node.js, Express.js and MongoDB'));
    assert.ok(latestBrief.overview.projectSummary.includes('5000'));
    assert.ok(latestBrief.overview.projectSummary.includes('2026-12-18'));
    assert.equal(/\bundecided\b/i.test(summaryLower), false);

    // No approved requirement description still claims undecided/not specified
    for (const cr of latestBrief.confirmedRequirements) {
      assert.equal(/\bundecided|not specified\b/i.test(cr.description), false);
    }

    // 3. All deliverables default strictly to Pending (never auto-Completed on approval)
    assert.ok(latestBrief.deliverables.length >= 4);
    assert.ok(latestBrief.deliverables.every((d) => d.status === 'Pending'));

    // 4. Acceptance criteria generated for confirmed & clarified requirements (all Pending)
    assert.ok(latestBrief.acceptanceChecklist.length >= 7);
    assert.ok(latestBrief.acceptanceChecklist.every((a) => a.status === 'Pending'));
    const regCriterion = latestBrief.acceptanceChecklist.find((a) =>
      /register|log in/i.test(a.criterion)
    );
    assert.ok(regCriterion, 'Expected registration/login acceptance criterion');

    // Manually update ONE deliverable to Completed and ONE acceptance criterion to In Progress; verify both persist cleanly
    const firstDeliv = latestBrief.deliverables[0];
    await fetch(`${baseUrl}/api/documentation/projects/${projectId}/deliverables/${firstDeliv.id}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Token': ownerToken,
      },
      body: JSON.stringify({ status: 'Completed' }),
    });
    const firstAccItem = latestBrief.acceptanceChecklist[0];
    const accInProgRes = await fetch(
      `${baseUrl}/api/documentation/projects/${projectId}/acceptance/${firstAccItem.id}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Token': ownerToken,
        },
        body: JSON.stringify({ status: 'In Progress' }),
      }
    );
    assert.equal(accInProgRes.status, 200);

    // 5. Export Markdown & verify identical summary, deliverable marks, and version metadata
    const mdRes = await fetch(`${baseUrl}/api/documentation/projects/${projectId}/export/markdown`, {
      headers: { 'X-Owner-Token': ownerToken },
    });
    const { markdown } = await mdRes.json();
    assert.match(markdown, /PayPal/);
    assert.match(markdown, /Live GPS tracking on a map/);
    assert.match(markdown, /React\.js, Node\.js, Express\.js and MongoDB/);
    assert.match(markdown, /5000/);
    assert.match(markdown, /2026-12-18/);
    assert.match(markdown, /## I\. Documentation Version & Audit Metadata/);
    // New/untouched deliverables stay unchecked [ ] in Markdown; only the manually Completed one is [x]
    const checkedDelivsMd = (markdown.match(/^- \[x\] /gm) || []).length;
    const uncheckedDelivsMd = (markdown.match(/^- \[ \] /gm) || []).length;
    assert.equal(checkedDelivsMd, 1);
    assert.ok(uncheckedDelivsMd >= 3);

    // 6 & 7. Export PDF & inspect actual inflated PDF streams for approved values, Pending deliverables, Acceptance, Version metadata & balanced pages
    const pdfRes = await fetch(`${baseUrl}/api/documentation/projects/${projectId}/export/pdf`, {
      headers: { 'X-Owner-Token': ownerToken },
    });
    assert.equal(pdfRes.status, 200);
    const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
    const pdfText = extractPdfStrings(pdfBuf);

    const pageMatches = pdfBuf.toString('latin1').match(/\/Type \/Page\b/g) || [];
    assert.ok(pageMatches.length >= 3 && pageMatches.length <= 7, `Expected balanced 3-7 pages, got ${pageMatches.length}`);

    assert.match(pdfText, /PayPal/);
    assert.match(pdfText, /Live GPS tracking on a map/);
    assert.match(pdfText, /React\.js, Node\.js, Express\.js and MongoDB/);
    assert.match(pdfText, /5000/);
    assert.match(pdfText, /2026-12-18/);
    assert.match(pdfText, /\[ \] Pending/);
    assert.match(pdfText, /\[~\] In Progress/);
    assert.match(pdfText, /Documentation Version & Audit Metadata/);

    // 8. Ordinary export does NOT create duplicate versions; v1 historical snapshot stays unchanged!
    const docAfterExportRes = await fetch(`${baseUrl}/api/documentation/projects/${projectId}`, {
      headers: { 'X-Owner-Token': ownerToken },
    });
    const docAfterExport = await docAfterExportRes.json();
    const latestNum = docAfterExport.versions[0].versionNumber;
    assert.equal(latestNum, 8); // v1 initial + v2..v6 clarifications + v7 deliverable update + v8 acceptance In Progress update

    const v1CheckRes = await fetch(`${baseUrl}/api/documentation/projects/${projectId}/versions/1`, {
      headers: { 'X-Owner-Token': ownerToken },
    });
    const v1Check = await v1CheckRes.json();
    assert.equal(v1Check.snapshot.unresolvedRequirements.length, 6);
    assert.equal(v1Check.snapshot.approvedClarifications.length, 0);
  });
});
