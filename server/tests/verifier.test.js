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

