import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  findQuoteInSource,
  runDeterministicExtraction,
  verifyAndEnrichAnalysis,
} from '../src/verifier.js';
import { validateAnalyzeInput } from '../src/schema.js';

describe('Input validation', () => {
  it('rejects empty or oversized requests', () => {
    assert.equal(validateAnalyzeInput({ requestText: 'hi' }).valid, false);
    assert.equal(validateAnalyzeInput({ requestText: 'a'.repeat(8001) }).valid, false);
    assert.equal(validateAnalyzeInput({ requestText: 'Need a modern website for my store.' }).valid, true);
  });
});

describe('Exact quote verification (Slide 8 & 10)', () => {
  it('rejects fabricated quotes so they never enter confirmed brief or checklist', () => {
    const source = 'Need a modern website for my store by next month.';
    const fabricatedExtraction = {
      summary: 'Store website',
      items: [
        {
          dimension: 'scope',
          status: 'confirmed',
          title: 'Store website',
          detail: 'Website for store',
          quote: 'website for my store',
          negated: false,
        },
        {
          dimension: 'budget',
          status: 'confirmed',
          title: 'Budget $2,000',
          detail: 'Invented by AI',
          quote: 'our budget is $2,000',
          negated: false,
        },
      ],
      questions: [],
    };

    const result = verifyAndEnrichAnalysis(source, fabricatedExtraction, 'test-ai');
    assert.equal(result.metadata.rejectedQuotesCount, 1);

    const budgetItem = result.items.find((i) => i.title === 'Budget $2,000');
    assert.equal(budgetItem.status, 'unclear');
    assert.equal(budgetItem.quoteVerified, false);
    assert.match(budgetItem.verificationNote, /Rejected unverified quote/i);

    assert.equal(result.brief.budget, 'To be confirmed');
    assert.equal(
      result.checklist.some((c) => c.text.includes('2,000')),
      false
    );
  });

  it('finds smart-quote normalized exact slices', () => {
    const source = 'We need a “booking calendar” by May 15.';
    const match = findQuoteInSource(source, '"booking calendar"');
    assert.equal(match.found, true);
    assert.equal(match.exactSlice, '“booking calendar”');
  });
});

describe('Vague deadlines & vague wording (Slide 6 & 10)', () => {
  it('downgrades vague timeline claims like "by next month" and flags "modern"', () => {
    const source = 'Need a modern website for my store by next month.';
    const aiExtraction = {
      summary: 'Store website',
      items: [
        {
          dimension: 'scope',
          status: 'confirmed',
          title: 'Website for a store',
          detail: 'Store website requested',
          quote: 'website for my store',
          negated: false,
        },
        {
          dimension: 'timeline',
          status: 'confirmed',
          title: 'Launch next month',
          detail: 'Relative deadline',
          quote: 'by next month',
          negated: false,
        },
      ],
      questions: [],
    };

    const result = verifyAndEnrichAnalysis(source, aiExtraction, 'test-ai');
    const timelineItem = result.items.find((i) => i.dimension === 'timeline');
    assert.equal(timelineItem.status, 'unclear');
    assert.equal(result.brief.timeline, 'To be confirmed');
    assert.equal(result.brief.budget, 'To be confirmed');
    assert.ok(result.vagueTerms.some((v) => v.term.toLowerCase() === 'modern'));
    assert.ok(result.vagueTerms.some((v) => v.term.toLowerCase() === 'next month'));
    assert.equal(result.questions[0].priority, 'blocker');
  });
});

describe('Negation handling (Slide 10)', () => {
  it('recognizes explicit exclusions like "no payments needed" and does not add them to deliverables', () => {
    const source = 'Build a 3 pages website for our bakery with a contact form. No payments needed.';
    const raw = runDeterministicExtraction(source);
    const result = verifyAndEnrichAnalysis(source, raw, 'deterministic');

    const excluded = result.items.find((i) => i.negated === true);
    assert.ok(excluded, 'Expected a negated exclusion item');
    assert.match(excluded.quote.toLowerCase(), /no payments needed/);

    // Excluded feature must not appear as an active deliverable in the checklist
    assert.equal(
      result.checklist.some((c) => c.text.toLowerCase().includes('excluded')),
      false
    );
    // Contact form should be in checklist
    assert.equal(
      result.checklist.some((c) => c.text.toLowerCase().includes('contact form')),
      true
    );
  });
});

describe('Conflicting requirements detection (Slide 10)', () => {
  it('flags conflicting single-page vs multi-page and static vs login requirements', () => {
    const source =
      'We want a single-page static website with 5 pages and user accounts for customers ASAP.';
    const raw = runDeterministicExtraction(source);
    const result = verifyAndEnrichAnalysis(source, raw, 'deterministic');

    assert.ok(result.conflicts.length >= 2);
    assert.ok(result.items.some((i) => i.status === 'unclear' && /conflicting/i.test(i.title)));
    assert.ok(result.questions.some((q) => q.priority === 'blocker'));
  });

  it('does not duplicate a scope conflict question when AI already supplies a blocker for that dimension', () => {
    const source = 'Need a single-page website with 4 pages (Home, Services, Doctors, Contact).';
    const aiExtraction = {
      summary: 'Website request with conflicting layout.',
      items: [],
      questions: [
        {
          priority: 'blocker',
          dimension: 'scope',
          question:
            'Should the site be a single-page scrolling website or a multi-page website with 4 distinct pages (Home, Services, Doctors, Contact)?',
          reason: 'Conflicting layout cues.',
        },
      ],
    };

    const result = verifyAndEnrichAnalysis(source, aiExtraction, 'test-ai');
    const scopeBlockers = result.questions.filter(
      (q) => q.dimension === 'scope' && q.priority === 'blocker'
    );
    assert.equal(scopeBlockers.length, 1);
    assert.match(scopeBlockers[0].question, /Home, Services, Doctors, Contact/);
  });
});

describe('Round 3 Multi-Message & Conversation Intelligence (Tests 1-10)', () => {
  it('Test 1: Multiple messages introducing new requirements consolidate into one brief', () => {
    const input = validateAnalyzeInput({
      messages: [
        { text: 'Build an e-commerce website with a product catalog.' },
        { text: 'Please also add a contact form and SEO setup.' },
        { text: 'Target launch is May 20, 2026 and budget is $1,500.' },
      ],
    });
    assert.equal(input.valid, true);
    const raw = runDeterministicExtraction(input);
    const result = verifyAndEnrichAnalysis(input, raw, 'deterministic');

    assert.equal(result.isConversation, true);
    assert.equal(result.messages.length, 3);
    assert.equal(result.timeline.length, 3);
    assert.ok(result.checklist.some((c) => /product catalog/i.test(c.text)));
    assert.ok(result.checklist.some((c) => /contact form/i.test(c.text)));
    assert.ok(result.checklist.some((c) => /seo/i.test(c.text)));
    assert.match(result.brief.timeline, /May 20, 2026/);
    assert.match(result.brief.budget, /\$1,500/);
  });

  it('Test 2: Multiple messages containing duplicate requirements consolidate evidence', () => {
    const input = validateAnalyzeInput({
      messages: [
        { text: 'Build a clinic website with an appointment booking system.' },
        { text: 'Just confirming again that we need a booking system for patients.' },
      ],
    });
    const raw = runDeterministicExtraction(input);
    const result = verifyAndEnrichAnalysis(input, raw, 'deterministic');

    const bookingItems = result.items.filter((i) => /booking/i.test(i.title));
    assert.equal(bookingItems.length, 1);
    assert.deepEqual(bookingItems[0].sourceMessageIds, ['MSG-001', 'MSG-002']);
    assert.equal(bookingItems[0].evidence.length, 2);
  });

  it('Test 3: Later message explicitly modifying an earlier requirement tracks previousValue', () => {
    const input = validateAnalyzeInput({
      messages: [
        { text: 'We want a store website with a budget of $1,000.' },
        { text: 'Actually, we updated to $1,800 for the budget.' },
      ],
    });
    const raw = runDeterministicExtraction(input);
    const result = verifyAndEnrichAnalysis(input, raw, 'deterministic');

    const budgetItem = result.items.find((i) => i.dimension === 'budget');
    assert.equal(budgetItem.status, 'confirmed');
    assert.equal(budgetItem.changeType, 'modified');
    assert.match(budgetItem.previousValue, /\$1,000/);
    assert.match(budgetItem.quote, /\$1,800/);
    assert.match(budgetItem.changeExplanation, /MSG-001.*MSG-002/);
  });

  it('Test 4: Contradictory messages without resolution are flagged with blocker questions', () => {
    const input = validateAnalyzeInput({
      messages: [
        { text: 'We need a single-page website for our agency.' },
        { text: 'Please build 5 pages for Home, About, Services, Team, and Contact.' },
      ],
    });
    const raw = runDeterministicExtraction(input);
    const result = verifyAndEnrichAnalysis(input, raw, 'deterministic');

    assert.ok(result.contradictions.length >= 1);
    assert.ok(result.questions.some((q) => q.priority === 'blocker'));
    assert.equal(
      result.checklist.some((c) => c.dimension === 'scope' && /5 pages/i.test(c.text)),
      false
    );
  });

  it('Test 5: Client cancelling an earlier requirement removes it from active deliverables', () => {
    const input = validateAnalyzeInput({
      messages: [
        { text: 'Build a bakery website with a blog and a contact form.' },
        { text: 'Please cancel blog — we will not write posts.' },
      ],
    });
    const raw = runDeterministicExtraction(input);
    const result = verifyAndEnrichAnalysis(input, raw, 'deterministic');

    const blogItem = result.supersededRequirements.find((i) => /blog/i.test(i.title));
    assert.ok(blogItem, 'Cancelled blog should be preserved in supersededRequirements');
    assert.equal(blogItem.changeType, 'cancelled');
    assert.equal(
      result.checklist.some((c) => /blog/i.test(c.text)),
      false
    );
    assert.equal(
      result.checklist.some((c) => /contact form/i.test(c.text)),
      true
    );
  });

  it('Test 6: Client postponing Razorpay to future release keeps Cash on Delivery active', () => {
    const input = validateAnalyzeInput({
      messages: [
        { text: 'Build an e-commerce website. It should support cash on delivery.' },
        { text: 'We also want online payments through Razorpay.' },
        { text: 'Actually, for the first release, we only want cash on delivery. Online payments can be added later.' },
      ],
    });
    const raw = runDeterministicExtraction(input);
    const result = verifyAndEnrichAnalysis(input, raw, 'deterministic');

    const codItem = result.items.find(
      (i) => /cash on delivery/i.test(i.title) && i.status === 'confirmed'
    );
    assert.ok(codItem, 'Cash on delivery must remain confirmed and active');
    assert.equal(
      result.checklist.some((c) => /cash on delivery/i.test(c.text)),
      true
    );

    const deferredItem = result.supersededRequirements.find((i) => /razorpay/i.test(i.title));
    assert.ok(deferredItem, 'Razorpay must appear in superseded/deferred requirements');
    assert.equal(deferredItem.changeType, 'deferred');
    assert.match(deferredItem.changeExplanation, /MSG-002.*MSG-003/);
    assert.equal(
      result.checklist.some((c) => /razorpay/i.test(c.text)),
      false
    );
  });

  it('Test 7: Vague requirements inside a conversation remain Unclear', () => {
    const input = validateAnalyzeInput({
      messages: [
        { text: 'Build a modern website for our cafe.' },
        { text: 'We need it launched ASAP.' },
      ],
    });
    const raw = runDeterministicExtraction(input);
    const result = verifyAndEnrichAnalysis(input, raw, 'deterministic');

    assert.ok(result.vagueTerms.some((v) => v.term.toLowerCase() === 'modern'));
    assert.ok(result.vagueTerms.some((v) => v.term.toLowerCase() === 'asap'));
    assert.equal(result.brief.timeline, 'To be confirmed');
  });

  it('Test 8: Invalid and empty conversation inputs are rejected cleanly', () => {
    assert.equal(validateAnalyzeInput({ messages: [] }).valid, false);
    assert.equal(validateAnalyzeInput({ messages: [{ text: '' }] }).valid, false);
    assert.equal(validateAnalyzeInput({ messages: [{ text: 'hi' }] }).valid, false);
    assert.equal(
      validateAnalyzeInput({
        messages: [
          { text: 'Valid first message.' },
          { text: '   ' },
        ],
      }).valid,
      false
    );
  });

  it('Test 9: Source quotation verification rejects quotes not found in cited messageId', () => {
    const input = validateAnalyzeInput({
      messages: [
        { text: 'Build a website for our dental clinic.' },
        { text: 'Budget is $800.' },
      ],
    });
    const fakeAiExtraction = {
      summary: 'Dental website',
      items: [
        {
          dimension: 'budget',
          status: 'confirmed',
          changeType: 'confirmed',
          title: 'Budget is $800',
          detail: 'Budget from wrong message',
          quote: 'Budget is $800.',
          sourceMessageId: 'MSG-001',
          evidence: [{ messageId: 'MSG-001', quote: 'Budget is $800.' }],
          previousValue: '',
          changeExplanation: '',
          negated: false,
        },
      ],
      timelineEvents: [],
      questions: [],
    };

    const result = verifyAndEnrichAnalysis(input, fakeAiExtraction, 'test-ai');
    assert.equal(result.metadata.rejectedQuotesCount, 1);
    const item = result.items.find((i) => i.title === 'Budget is $800');
    assert.equal(item.status, 'unclear');
    assert.equal(item.quoteVerified, false);
    assert.equal(result.brief.budget, 'To be confirmed');
  });

  it('Test 10: Single-message workflow stays backward compatible', () => {
    const input = validateAnalyzeInput({
      requestText: 'Need a modern website for my store by next month.',
    });
    assert.equal(input.valid, true);
    assert.equal(input.mode, 'single');
    const raw = runDeterministicExtraction(input);
    const result = verifyAndEnrichAnalysis(input, raw, 'deterministic');

    assert.equal(result.isConversation, false);
    assert.equal(result.messages.length, 1);
    assert.equal(result.brief.timeline, 'To be confirmed');
    assert.equal(result.brief.budget, 'To be confirmed');
  });

  it('BUG-01: distinguishes borrowing period, ₹5/day fine, ₹1,00,000 budget, undecided deadline, and tech stack', () => {
    const libraryPrompt = [
      'I want to build an online library management system for college students.',
      'Students should be able to register, log in, search books and borrow or return books.',
      'Librarians should manage books and track issued books.',
      'The system should calculate late return fines automatically.',
      'Students should receive notifications when reserved books become available.',
      'The technology stack will be React.js, Spring Boot and PostgreSQL.',
      'The borrowing period should be 14 days, with a late fine of ₹5 per day.',
      'The budget is ₹1,00,000.',
      'The delivery deadline has not been decided yet.',
    ].join('\n');

    const input = validateAnalyzeInput({ requestText: libraryPrompt });
    assert.equal(input.valid, true);
    const raw = runDeterministicExtraction(input);
    const result = verifyAndEnrichAnalysis(input, raw, 'deterministic');

    assert.match(result.brief.budget, /₹1,00,000/);
    assert.equal(result.brief.timeline, 'To be confirmed');
    assert.match(result.brief.technology, /React\.js/i);
    assert.match(result.brief.technology, /Spring Boot/i);
    assert.match(result.brief.technology, /PostgreSQL/i);

    const timelineItems = result.items.filter((i) => i.dimension === 'timeline');
    assert.equal(timelineItems.length, 1);
    assert.equal(timelineItems[0].status, 'unclear');
    assert.equal(timelineItems[0].negated, false);

    assert.ok(result.items.some((i) => /Borrowing period/i.test(i.title) && i.status === 'confirmed'));
    assert.ok(result.items.some((i) => /late fine/i.test(i.title) && i.status === 'confirmed'));
    assert.ok(
      result.checklist.every((c) => !/not been decided/i.test(c.text)),
      'Undecided delivery deadline must never appear as an exclusion or deliverable'
    );
  });
});

