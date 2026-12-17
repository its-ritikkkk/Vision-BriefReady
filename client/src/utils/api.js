const API_BASE = import.meta.env.VITE_API_URL || '';

async function requestJson(url, options = {}) {
  const res = await fetch(`${API_BASE}${url}`, options);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (HTTP ${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export function checkApiHealth() {
  return requestJson('/api/health');
}

export function analyzeProjectRequest(payload) {
  const body =
    typeof payload === 'string'
      ? { requestText: payload }
      : Array.isArray(payload)
        ? { messages: payload }
        : payload;

  return requestJson('/api/analyze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export function generateDraftClarificationQuestions(analysis) {
  return requestJson('/api/clarifications/draft-questions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ analysis }),
  });
}

export function createClarificationSession(payload, ownerToken = '') {
  const headers = { 'Content-Type': 'application/json' };
  if (ownerToken) headers['X-Owner-Token'] = ownerToken;
  return requestJson('/api/clarifications/sessions', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
}

export function fetchClarificationDashboard(projectId, ownerToken) {
  return requestJson(`/api/clarifications/projects/${encodeURIComponent(projectId)}`, {
    headers: { 'X-Owner-Token': ownerToken },
  });
}

export function reviewClarificationResponse(sessionId, payload, ownerToken) {
  return requestJson(`/api/clarifications/sessions/${encodeURIComponent(sessionId)}/review`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Owner-Token': ownerToken,
    },
    body: JSON.stringify(payload),
  });
}

export function requestFollowUpClarification(sessionId, payload, ownerToken) {
  return requestJson(`/api/clarifications/sessions/${encodeURIComponent(sessionId)}/follow-up`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Owner-Token': ownerToken,
    },
    body: JSON.stringify(payload),
  });
}

export function expireClarificationSession(sessionId, projectId, ownerToken) {
  return requestJson(`/api/clarifications/sessions/${encodeURIComponent(sessionId)}/expire`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Owner-Token': ownerToken,
    },
    body: JSON.stringify({ projectId }),
  });
}

export function fetchPublicClarificationSession(publicToken) {
  return requestJson(`/api/public/clarify/${encodeURIComponent(publicToken)}`);
}

export function submitPublicClarificationResponses(publicToken, payload) {
  return requestJson(`/api/public/clarify/${encodeURIComponent(publicToken)}/responses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
}

// ==================== IMPROVEMENT 3: DOCUMENTATION & VERSIONING ====================

export function generateProjectBrief(payload, ownerToken = '') {
  const headers = { 'Content-Type': 'application/json' };
  if (ownerToken) headers['X-Owner-Token'] = ownerToken;
  return requestJson('/api/documentation/projects/generate', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
}

export function fetchDocumentationWorkspace(projectId, ownerToken) {
  return requestJson(`/api/documentation/projects/${encodeURIComponent(projectId)}`, {
    headers: { 'X-Owner-Token': ownerToken },
  });
}

export function fetchBriefVersion(projectId, versionNumber, ownerToken) {
  return requestJson(
    `/api/documentation/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionNumber)}`,
    { headers: { 'X-Owner-Token': ownerToken } }
  );
}

export function compareBriefVersions(projectId, fromVersion, toVersion, ownerToken) {
  return requestJson(
    `/api/documentation/projects/${encodeURIComponent(projectId)}/compare?from=${encodeURIComponent(fromVersion)}&to=${encodeURIComponent(toVersion)}`,
    { headers: { 'X-Owner-Token': ownerToken } }
  );
}

export function restoreBriefVersion(projectId, versionNumber, ownerToken, actor = 'Project Owner') {
  return requestJson(
    `/api/documentation/projects/${encodeURIComponent(projectId)}/versions/${encodeURIComponent(versionNumber)}/restore`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Token': ownerToken,
      },
      body: JSON.stringify({ actor }),
    }
  );
}

export function exportBriefMarkdown(projectId, ownerToken, versionNumber = null) {
  const qs = versionNumber ? `?version=${encodeURIComponent(versionNumber)}` : '';
  return requestJson(
    `/api/documentation/projects/${encodeURIComponent(projectId)}/export/markdown${qs}`,
    { headers: { 'X-Owner-Token': ownerToken } }
  );
}

export async function exportBriefPdfBlob(projectId, ownerToken, versionNumber = null) {
  const qs = versionNumber ? `?version=${encodeURIComponent(versionNumber)}` : '';
  const res = await fetch(
    `${API_BASE}/api/documentation/projects/${encodeURIComponent(projectId)}/export/pdf${qs}`,
    { headers: { 'X-Owner-Token': ownerToken } }
  );
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || `PDF export failed (HTTP ${res.status})`);
  }
  const disposition = res.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="([^"]+)"/);
  const filename = match ? match[1] : 'vision-project-brief.pdf';
  const blob = await res.blob();
  return { blob, filename };
}

export function addDeliverableItem(projectId, payload, ownerToken) {
  return requestJson(`/api/documentation/projects/${encodeURIComponent(projectId)}/deliverables`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Owner-Token': ownerToken,
    },
    body: JSON.stringify(payload),
  });
}

export function updateDeliverableItem(projectId, deliverableId, patch, ownerToken) {
  return requestJson(
    `/api/documentation/projects/${encodeURIComponent(projectId)}/deliverables/${encodeURIComponent(deliverableId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Token': ownerToken,
      },
      body: JSON.stringify(patch),
    }
  );
}

export function addAcceptanceChecklistItem(projectId, payload, ownerToken) {
  return requestJson(`/api/documentation/projects/${encodeURIComponent(projectId)}/acceptance`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Owner-Token': ownerToken,
    },
    body: JSON.stringify(payload),
  });
}

export function updateAcceptanceChecklistItem(projectId, itemId, patch, ownerToken) {
  return requestJson(
    `/api/documentation/projects/${encodeURIComponent(projectId)}/acceptance/${encodeURIComponent(itemId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Token': ownerToken,
      },
      body: JSON.stringify(patch),
    }
  );
}
