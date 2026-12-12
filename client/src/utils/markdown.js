export function formatQuestionsForClient(questions, format = 'email') {
  if (!questions?.length) return '';

  const groups = {
    blocker: [],
    important: [],
    polish: [],
  };

  for (const q of questions) {
    (groups[q.priority] || groups.important).push(q.question);
  }

  if (format === 'chat') {
    const chatLines = ['Quick clarifications before we finalize scope & timeline:', ''];
    let idx = 1;
    for (const list of [groups.blocker, groups.important, groups.polish]) {
      for (const q of list) {
        chatLines.push(`${idx}) ${q}`);
        idx += 1;
      }
    }
    return chatLines.join('\n');
  }

  const lines = [
    'Hi! Thanks for sharing your project details. Before we lock scope and timeline, could you confirm a few quick items?',
    '',
  ];

  let idx = 1;
  for (const [label, list] of [
    ['Key Blockers', groups.blocker],
    ['Important Details', groups.important],
    ['Design & Polish', groups.polish],
  ]) {
    if (list.length === 0) continue;
    lines.push(`${label}:`);
    for (const q of list) {
      lines.push(`${idx}. ${q}`);
      idx += 1;
    }
    lines.push('');
  }

  lines.push('Once these are confirmed, we can finalize the deliverables brief and timeline.');
  return lines.join('\n');
}

export function formatBriefAsMarkdown({ originalRequest, brief, checklist, items, questions }) {
  const unresolvedItems = (items || []).filter((i) => i.status === 'unclear' || i.status === 'missing');

  const lines = [
    '# Project Brief — Vision (BriefReady)',
    '',
    '## Original Client Request',
    `> ${originalRequest.replace(/\n/g, '\n> ')}`,
    '',
    '## Confirmed Brief',
    `- **Project Summary:** ${brief.projectSummary || 'To be confirmed'}`,
    `- **Scope & Pages:** ${brief.confirmedScope || 'To be confirmed'}`,
    `- **Features & Exclusions:** ${brief.confirmedFeatures || 'To be confirmed'}`,
    `- **Timeline & Deadline:** ${brief.timeline || 'To be confirmed'}`,
    `- **Budget & Pricing:** ${brief.budget || 'To be confirmed'}`,
    `- **Technology & Hosting:** ${brief.technology || 'To be confirmed'}`,
    `- **Content & Assets:** ${brief.contentAndAssets || 'To be confirmed'}`,
    `- **Definition of Done:** ${brief.definitionOfDone || 'To be confirmed'}`,
    '',
    '## Deliverables Checklist',
  ];

  if (checklist && checklist.length > 0) {
    for (const item of checklist) {
      const mark = item.checked ? 'x' : ' ';
      const quoteText = item.sourceQuote ? ` _(Source: "${item.sourceQuote}")_` : '';
      lines.push(`- [${mark}] ${item.text}${quoteText}`);
    }
  } else {
    lines.push('- [ ] To be confirmed — no verified deliverables approved yet.');
  }

  lines.push('', '## Open & Unresolved Items');
  if (unresolvedItems.length > 0) {
    for (const item of unresolvedItems) {
      const tag = item.status.toUpperCase();
      const quoteText = item.quote ? ` — Quote: "${item.quote}"` : '';
      lines.push(`- **[${tag}]** ${item.title}${quoteText}`);
    }
  } else {
    lines.push('- None');
  }

  lines.push('', '## Prioritized Questions for Client');
  if (questions && questions.length > 0) {
    questions.forEach((q, idx) => {
      lines.push(`${idx + 1}. **[${q.priority.toUpperCase()}]** ${q.question}`);
    });
  } else {
    lines.push('- None');
  }

  return lines.join('\n');
}

