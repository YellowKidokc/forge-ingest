/**
 * FORGE API Client
 * Connects frontend to the Cloudflare Worker backend
 */

const API_BASE = import.meta.env.VITE_FORGE_API_URL || 'https://forge-api.davidokc28.workers.dev';

async function apiFetch(path: string, options?: RequestInit) {
  const resp = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      ...options?.headers,
    },
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({ error: resp.statusText }));
    throw new Error(err.error || `API error: ${resp.status}`);
  }
  return resp;
}

// ─── Upload ────────────────────────────────────────────────

export async function uploadFile(file: File) {
  const formData = new FormData();
  formData.append('file', file);
  const resp = await apiFetch('/api/upload', { method: 'POST', body: formData });
  return resp.json();
}

export async function ingestUrl(url: string) {
  const resp = await apiFetch('/api/url-ingest', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  return resp.json();
}

export async function ingestYouTube(url: string) {
  const resp = await apiFetch('/api/youtube', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  return resp.json();
}

// ─── Process ───────────────────────────────────────────────

export interface ProcessOptions {
  summary?: boolean;
  summaryLength?: 'short' | 'medium' | 'long';
  markdown?: boolean;
  tts?: boolean;
  ttsVoice?: string;
  wordDoc?: boolean;
}

export async function processJob(jobId: string, options?: ProcessOptions) {
  const resp = await apiFetch('/api/process', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId, options }),
  });
  return resp.json();
}

// ─── Jobs ──────────────────────────────────────────────────

export async function listJobs() {
  const resp = await apiFetch('/api/jobs');
  return resp.json();
}

export async function getJob(id: string) {
  const resp = await apiFetch(`/api/jobs/${id}`);
  return resp.json();
}

// ─── Library ───────────────────────────────────────────────

export async function listLibrary() {
  const resp = await apiFetch('/api/library');
  return resp.json();
}

export function getDownloadUrl(key: string) {
  return `${API_BASE}/api/download/${encodeURIComponent(key)}`;
}

// ─── Swarm ─────────────────────────────────────────────────

export interface SwarmAgent {
  id: string;
  name: string;
  prompt: string;
}

export async function runSwarm(text: string, agents?: SwarmAgent[]) {
  const resp = await apiFetch('/api/swarm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, agents }),
  });
  return resp.json();
}

export async function runSwarmOnJob(jobId: string, agents?: SwarmAgent[]) {
  const resp = await apiFetch('/api/swarm', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jobId, agents }),
  });
  return resp.json();
}

// ─── TTS ───────────────────────────────────────────────────

export async function generateTTS(text: string, voice = 'alloy'): Promise<Blob> {
  const resp = await fetch(`${API_BASE}/api/tts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, voice }),
  });
  if (!resp.ok) throw new Error('TTS generation failed');
  return resp.blob();
}

// ─── Status ────────────────────────────────────────────────

export async function getStatus() {
  const resp = await apiFetch('/api/status');
  return resp.json();
}
