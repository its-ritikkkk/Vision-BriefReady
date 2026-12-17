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

export function formatBriefAsMarkdown({
  originalRequest,
  isConversation,
  messages,
  brief,
  checklist,
  acceptanceChecklist = [],
  docWorkspace = null,
  items,
  approvedIds = [],
  contradictions,
  supersededRequirements,
  timeline,
  questions,
}) {
  const approvedSet = new Set(approvedIds);
  const unresolvedItems = (items || []).filter(
    (i) => (i.status === 'unclear' || i.status === 'missing') && !approvedSet.has(i.id)
  );

  const overview = docWorkspace?.currentBrief?.overview;
  const latestVersion = docWorkspace?.versions?.[0];
  const versionLabel = overview?.versionLabel || latestVersion?.versionLabel || 'Unversioned Local Draft';
  const lastUpdatedAt = overview?.lastUpdatedAt || latestVersion?.createdAt || null;
  const generatedAt = overview?.generatedAt || new Date().toISOString();

  const cleanSummary = String(brief.projectSummary || 'To be confirmed')
    .replace(
      /(\s*All identified requirements are confirmed or owner-approved\.?){2,}/gi,
      ' All identified requirements are confirmed or owner-approved.'
    )
    .trim();

  const lines = [
    '# Project Brief — Vision (BriefReady)',
    '',
    `> **Documentation Version:** \`${versionLabel}\` · **Generated:** \`${generatedAt}\`${
      lastUpdatedAt ? ` · **Last Updated:** \`${lastUpdatedAt}\`` : ''
    }`,
    '',
  ];

  if (isConversation && Array.isArray(messages) && messages.length > 0) {
    lines.push('## Client Conversation Thread');
    for (const msg of messages) {
      lines.push(`### ${msg.id} (${msg.timestamp || `Message ${msg.sequence}`})`);
      lines.push(`> ${msg.text.replace(/\n/g, '\n> ')}`, '');
    }
  } else {
    lines.push('## Original Client Request');
    lines.push(`> ${(originalRequest || '').replace(/\n/g, '\n> ')}`, '');
  }

  lines.push(
    '## Confirmed Brief',
    `- **Project Summary:** ${cleanSummary}`,
    `- **Scope & Pages:** ${brief.confirmedScope || 'To be confirmed'}`,
    `- **Features & Exclusions:** ${brief.confirmedFeatures || 'To be confirmed'}`,
    `- **Timeline & Deadline:** ${brief.timeline || 'To be confirmed'}`,
    `- **Budget & Pricing:** ${brief.budget || 'To be confirmed'}`,
    `- **Technology & Hosting:** ${brief.technology || 'To be confirmed'}`,
    `- **Content & Assets:** ${brief.contentAndAssets || 'To be confirmed'}`,
    `- **Definition of Done:** ${brief.definitionOfDone || 'To be confirmed'}`,
    '',
    '## Deliverables Checklist'
  );

  if (checklist && checklist.length > 0) {
    for (const item of checklist) {
      const status =
        item.status === 'Completed'
          ? 'Completed'
          : item.status === 'In Progress'
            ? 'In Progress'
            : item.checked && item.status === 'Completed'
              ? 'Completed'
              : 'Pending';
      const mark = status === 'Completed' ? 'x' : status === 'In Progress' ? '~' : ' ';
      const msgRef = item.sourceMessageId ? `${item.sourceMessageId}: ` : '';
      const quoteText = item.sourceQuote ? ` _(Source: ${msgRef}"${item.sourceQuote}")_` : '';
      lines.push(`- [${mark}] **${status}:** ${item.text}${quoteText}`);
    }
  } else {
    lines.push('- [ ] To be confirmed — no verified deliverables approved yet.');
  }

  lines.push('', '## Acceptance Checklist');
  if (acceptanceChecklist && acceptanceChecklist.length > 0) {
    lines.push(
      '| Status | Req ID | Acceptance Criterion | Verification Method |',
      '| --- | --- | --- | --- |'
    );
    for (const acc of acceptanceChecklist) {
      const st = acc.status || 'Pending';
      lines.push(
        `| ${st} | ${acc.requirementCode || '—'} | ${acc.criterion} | ${acc.verificationMethod || 'QA Review'} |`
      );
    }
  } else {
    lines.push('- [ ] Pending — add acceptance criteria once requirements are confirmed.');
  }

  if (isConversation && contradictions?.length > 0) {
    lines.push('', '## Contradictions & Conflicts');
    for (const c of contradictions) {
      lines.push(`- **${c.id} (${c.title}):** ${c.changeExplanation || c.detail}`);
    }
  }

  if (isConversation && supersededRequirements?.length > 0) {
    lines.push('', '## Superseded & Postponed Requirements');
    for (const s of supersededRequirements) {
      lines.push(
        `- **[${(s.changeType || 'superseded').toUpperCase()}] ${s.id} (${s.title}):** ${s.changeExplanation || s.detail}`
      );
    }
  }

  if (isConversation && timeline?.length > 0) {
    lines.push('', '## Conversation Timeline');
    for (const ev of timeline) {
      lines.push(`${ev.step}. **[${ev.messageId}]** ${ev.title} — ${ev.detail}`);
    }
  }

  lines.push('', '## Open & Unresolved Items');
  if (unresolvedItems.length > 0) {
    for (const item of unresolvedItems) {
      const tag = (item.changeType && item.changeType !== item.status
        ? `${item.status}/${item.changeType}`
        : item.status
      ).toUpperCase();
      const quoteText = item.quote
        ? ` — Quote (${item.sourceMessageId || 'MSG-001'}): "${item.quote}"`
        : '';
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
