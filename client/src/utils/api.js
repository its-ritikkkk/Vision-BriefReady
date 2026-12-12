const API_BASE = import.meta.env.VITE_API_URL || '';

export async function checkApiHealth() {
  const res = await fetch(`${API_BASE}/api/health`);
  if (!res.ok) throw new Error('API health check failed');
  return res.json();
}

export async function analyzeProjectRequest(requestText) {
  const res = await fetch(`${API_BASE}/api/analyze`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ requestText }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Analysis failed (HTTP ${res.status})`);
  }
  return data;
}

