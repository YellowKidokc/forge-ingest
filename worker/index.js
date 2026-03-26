/**
 * FORGE Backend Worker
 * ====================
 * Full ingest pipeline: Upload → Extract → Summarize → TTS → Store
 *
 * Bindings required:
 *   R2:  FORGE_BUCKET
 *   D1:  FORGE_DB
 *   AI:  AI (Workers AI)
 *   Vars: ANTHROPIC_API_KEY, OPENAI_API_KEY
 */

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // CORS headers for all responses
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      // Route requests
      if (path === '/api/upload' && request.method === 'POST') {
        return await handleUpload(request, env, corsHeaders);
      }
      if (path === '/api/youtube' && request.method === 'POST') {
        return await handleYouTube(request, env, corsHeaders);
      }
      if (path === '/api/url-ingest' && request.method === 'POST') {
        return await handleUrlIngest(request, env, corsHeaders);
      }
      if (path === '/api/process' && request.method === 'POST') {
        return await handleProcess(request, env, corsHeaders);
      }
      if (path === '/api/jobs' && request.method === 'GET') {
        return await handleListJobs(env, corsHeaders);
      }
      if (path.startsWith('/api/jobs/') && request.method === 'GET') {
        const id = path.split('/api/jobs/')[1];
        return await handleGetJob(id, env, corsHeaders);
      }
      if (path === '/api/library' && request.method === 'GET') {
        return await handleLibrary(env, corsHeaders);
      }
      if (path.startsWith('/api/download/') && request.method === 'GET') {
        const key = path.split('/api/download/')[1];
        return await handleDownload(key, env, corsHeaders);
      }
      if (path === '/api/swarm' && request.method === 'POST') {
        return await handleSwarm(request, env, corsHeaders);
      }
      if (path === '/api/tts' && request.method === 'POST') {
        return await handleTTS(request, env, corsHeaders);
      }
      if (path === '/api/status' && request.method === 'GET') {
        return json({ status: 'ok', version: '1.0.0', timestamp: new Date().toISOString() }, corsHeaders);
      }

      return json({ error: 'Not found' }, corsHeaders, 404);
    } catch (err) {
      console.error('Worker error:', err);
      return json({ error: err.message || 'Internal error' }, corsHeaders, 500);
    }
  },

  // Scheduled handler for async job processing
  async scheduled(event, env, ctx) {
    ctx.waitUntil(processQueuedJobs(env));
  }
};

// ─── Helpers ───────────────────────────────────────────────

function json(data, corsHeaders, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

function generateId() {
  return crypto.randomUUID().split('-')[0];
}

// ─── Upload Handler ────────────────────────────────────────

async function handleUpload(request, env, cors) {
  const formData = await request.formData();
  const file = formData.get('file');
  if (!file) return json({ error: 'No file provided' }, cors, 400);

  const id = generateId();
  const key = `uploads/${id}/${file.name}`;

  // Store in R2
  await env.FORGE_BUCKET.put(key, file.stream(), {
    httpMetadata: { contentType: file.type },
    customMetadata: { originalName: file.name, size: String(file.size) },
  });

  // Create job in D1
  await env.FORGE_DB.prepare(`
    INSERT INTO jobs (id, status, input_key, input_name, input_type, input_size, created_at)
    VALUES (?, 'pending', ?, ?, ?, ?, datetime('now'))
  `).bind(id, key, file.name, file.type || 'unknown', file.size).run();

  return json({ id, key, name: file.name, size: file.size }, cors);
}

// ─── YouTube Handler ───────────────────────────────────────

async function handleYouTube(request, env, cors) {
  const { url } = await request.json();
  if (!url) return json({ error: 'No URL provided' }, cors, 400);

  // Extract video ID
  const videoId = extractYouTubeId(url);
  if (!videoId) return json({ error: 'Invalid YouTube URL' }, cors, 400);

  const id = generateId();

  // Fetch transcript via multiple methods
  let transcript = null;
  let title = `YouTube: ${videoId}`;

  try {
    // Method 1: Try fetching captions from YouTube's timedtext API
    transcript = await fetchYouTubeTranscript(videoId);
  } catch (e) {
    // Method 2: Use Workers AI Whisper if we had the audio
    // For now, store as pending for manual transcript
    transcript = null;
  }

  // Try to get video title
  try {
    const oembedResp = await fetch(`https://noembed.com/embed?url=https://www.youtube.com/watch?v=${videoId}`);
    if (oembedResp.ok) {
      const oembed = await oembedResp.json();
      if (oembed.title) title = oembed.title;
    }
  } catch (_) {}

  const textContent = transcript || `[Transcript pending for video: ${videoId}]`;

  // Store transcript text in R2
  const key = `uploads/${id}/${videoId}.txt`;
  await env.FORGE_BUCKET.put(key, textContent, {
    customMetadata: { source: 'youtube', videoId, title },
  });

  // Create job
  await env.FORGE_DB.prepare(`
    INSERT INTO jobs (id, status, input_key, input_name, input_type, input_size, source_url, created_at)
    VALUES (?, 'pending', ?, ?, 'youtube', ?, ?, datetime('now'))
  `).bind(id, key, title, textContent.length, url).run();

  return json({ id, title, videoId, hasTranscript: !!transcript, textLength: textContent.length }, cors);
}

function extractYouTubeId(url) {
  const patterns = [
    /(?:youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})/,
    /(?:youtu\.be\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,
    /(?:youtube\.com\/shorts\/)([a-zA-Z0-9_-]{11})/,
  ];
  for (const p of patterns) {
    const m = url.match(p);
    if (m) return m[1];
  }
  return null;
}

async function fetchYouTubeTranscript(videoId) {
  // Fetch the YouTube page to extract caption track URL
  const pageResp = await fetch(`https://www.youtube.com/watch?v=${videoId}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
  });
  const html = await pageResp.text();

  // Extract captions JSON from page
  const captionMatch = html.match(/"captionTracks":\s*(\[.*?\])/);
  if (!captionMatch) throw new Error('No captions found');

  const tracks = JSON.parse(captionMatch[1]);
  if (!tracks.length) throw new Error('No caption tracks');

  // Prefer English, fall back to first track
  const enTrack = tracks.find(t => t.languageCode === 'en') || tracks[0];
  const captionUrl = enTrack.baseUrl;

  // Fetch the XML captions
  const capResp = await fetch(captionUrl);
  const xml = await capResp.text();

  // Parse XML to plain text
  const lines = [];
  const regex = /<text[^>]*>(.*?)<\/text>/gs;
  let match;
  while ((match = regex.exec(xml)) !== null) {
    let text = match[1]
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/\n/g, ' ')
      .trim();
    if (text) lines.push(text);
  }

  return lines.join(' ');
}

// ─── URL Ingest Handler ────────────────────────────────────

async function handleUrlIngest(request, env, cors) {
  const { url } = await request.json();
  if (!url) return json({ error: 'No URL provided' }, cors, 400);

  const id = generateId();
  let title = url;
  let textContent = '';

  try {
    const resp = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 FORGE/1.0' },
    });
    const html = await resp.text();

    // Extract title
    const titleMatch = html.match(/<title[^>]*>(.*?)<\/title>/i);
    if (titleMatch) title = titleMatch[1].trim();

    // Extract text content (strip HTML)
    textContent = html
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  } catch (e) {
    return json({ error: `Failed to fetch URL: ${e.message}` }, cors, 400);
  }

  const key = `uploads/${id}/webpage.txt`;
  await env.FORGE_BUCKET.put(key, textContent, {
    customMetadata: { source: 'url', originalUrl: url, title },
  });

  await env.FORGE_DB.prepare(`
    INSERT INTO jobs (id, status, input_key, input_name, input_type, input_size, source_url, created_at)
    VALUES (?, 'pending', ?, ?, 'url', ?, ?, datetime('now'))
  `).bind(id, key, title, textContent.length, url).run();

  return json({ id, title, textLength: textContent.length }, cors);
}

// ─── Process Handler ───────────────────────────────────────
// Kicks off the full pipeline for a job

async function handleProcess(request, env, cors) {
  const { jobId, options } = await request.json();
  if (!jobId) return json({ error: 'No jobId provided' }, cors, 400);

  // Get the job
  const job = await env.FORGE_DB.prepare('SELECT * FROM jobs WHERE id = ?').bind(jobId).first();
  if (!job) return json({ error: 'Job not found' }, cors, 404);

  // Update job to processing
  await env.FORGE_DB.prepare(`
    UPDATE jobs SET status = 'processing', progress = 5, progress_msg = 'Starting pipeline...' WHERE id = ?
  `).bind(jobId).run();

  // Get the input text
  const obj = await env.FORGE_BUCKET.get(job.input_key);
  if (!obj) return json({ error: 'Input file not found in storage' }, cors, 404);
  const inputText = await obj.text();

  const opts = options || { summary: true, markdown: true, tts: true, wordDoc: true };
  const outputs = [];

  try {
    // ── Step 1: AI Summary ──
    if (opts.summary !== false) {
      await updateJobProgress(env, jobId, 15, 'Generating AI summary...');

      const summary = await callAI(env, inputText, 'summarize', opts.summaryLength || 'medium');
      const summaryKey = `outputs/${jobId}/summary.md`;
      await env.FORGE_BUCKET.put(summaryKey, summary);
      outputs.push({ type: 'summary', key: summaryKey, format: 'md', size: summary.length });

      await env.FORGE_DB.prepare(`
        INSERT INTO library (id, job_id, title, format, word_count, r2_key, size, created_at)
        VALUES (?, ?, ?, 'MD', ?, ?, ?, datetime('now'))
      `).bind(generateId(), jobId, `${job.input_name} - Summary`, countWords(summary), summaryKey, summary.length).run();
    }

    // ── Step 2: Full Markdown ──
    if (opts.markdown !== false) {
      await updateJobProgress(env, jobId, 30, 'Creating markdown document...');

      const markdown = await callAI(env, inputText, 'markdown');
      const mdKey = `outputs/${jobId}/document.md`;
      await env.FORGE_BUCKET.put(mdKey, markdown);
      outputs.push({ type: 'markdown', key: mdKey, format: 'md', size: markdown.length });

      await env.FORGE_DB.prepare(`
        INSERT INTO library (id, job_id, title, format, word_count, r2_key, size, created_at)
        VALUES (?, ?, ?, 'MD', ?, ?, ?, datetime('now'))
      `).bind(generateId(), jobId, `${job.input_name} - Full Document`, countWords(markdown), mdKey, markdown.length).run();
    }

    // ── Step 3: Audio Script ──
    let audioScript = null;
    if (opts.tts !== false) {
      await updateJobProgress(env, jobId, 50, 'Writing audio narration script...');

      audioScript = await callAI(env, inputText, 'audio-script');
      const scriptKey = `outputs/${jobId}/audio-script.md`;
      await env.FORGE_BUCKET.put(scriptKey, audioScript);
      outputs.push({ type: 'audio-script', key: scriptKey, format: 'md', size: audioScript.length });

      await env.FORGE_DB.prepare(`
        INSERT INTO library (id, job_id, title, format, word_count, r2_key, size, created_at)
        VALUES (?, ?, ?, 'MD', ?, ?, ?, datetime('now'))
      `).bind(generateId(), jobId, `${job.input_name} - Audio Script`, countWords(audioScript), scriptKey, audioScript.length).run();
    }

    // ── Step 4: TTS Audio Generation ──
    if (opts.tts !== false && audioScript) {
      await updateJobProgress(env, jobId, 70, 'Generating audio (TTS)...');

      const audioBuffer = await generateTTS(env, audioScript, opts.ttsVoice || 'alloy');
      if (audioBuffer) {
        const audioKey = `outputs/${jobId}/narration.mp3`;
        await env.FORGE_BUCKET.put(audioKey, audioBuffer, {
          httpMetadata: { contentType: 'audio/mpeg' },
        });
        outputs.push({ type: 'audio', key: audioKey, format: 'mp3', size: audioBuffer.byteLength || audioBuffer.length });

        await env.FORGE_DB.prepare(`
          INSERT INTO library (id, job_id, title, format, word_count, r2_key, size, created_at)
          VALUES (?, ?, ?, 'MP3', 0, ?, ?, datetime('now'))
        `).bind(generateId(), jobId, `${job.input_name} - Audio`, audioKey, audioBuffer.byteLength || 0).run();
      }
    }

    // ── Step 5: Word-style Document (HTML) ──
    if (opts.wordDoc !== false) {
      await updateJobProgress(env, jobId, 85, 'Creating Word document...');

      const summaryText = outputs.find(o => o.type === 'summary');
      const summaryContent = summaryText ? await (await env.FORGE_BUCKET.get(summaryText.key)).text() : inputText.slice(0, 5000);

      const htmlDoc = generateWordHTML(job.input_name, summaryContent, inputText);
      const docKey = `outputs/${jobId}/document.html`;
      await env.FORGE_BUCKET.put(docKey, htmlDoc, {
        httpMetadata: { contentType: 'text/html' },
      });
      outputs.push({ type: 'word', key: docKey, format: 'html', size: htmlDoc.length });

      await env.FORGE_DB.prepare(`
        INSERT INTO library (id, job_id, title, format, word_count, r2_key, size, created_at)
        VALUES (?, ?, ?, 'HTML', ?, ?, ?, datetime('now'))
      `).bind(generateId(), jobId, `${job.input_name} - Document`, countWords(inputText), docKey, htmlDoc.length).run();
    }

    // ── Done ──
    const outputsJson = JSON.stringify(outputs);
    await env.FORGE_DB.prepare(`
      UPDATE jobs SET status = 'completed', progress = 100, progress_msg = 'Done', outputs = ?, completed_at = datetime('now')
      WHERE id = ?
    `).bind(outputsJson, jobId).run();

    return json({ id: jobId, status: 'completed', outputs }, cors);

  } catch (err) {
    await env.FORGE_DB.prepare(`
      UPDATE jobs SET status = 'failed', progress_msg = ?, error = ? WHERE id = ?
    `).bind(`Failed: ${err.message}`, err.message, jobId).run();

    return json({ id: jobId, status: 'failed', error: err.message }, cors, 500);
  }
}

async function updateJobProgress(env, jobId, progress, msg) {
  await env.FORGE_DB.prepare(`
    UPDATE jobs SET progress = ?, progress_msg = ? WHERE id = ?
  `).bind(progress, msg, jobId).run();
}

// ─── AI Call Router ────────────────────────────────────────

async function callAI(env, text, mode, length) {
  // Truncate very long inputs
  const maxInput = 80000;
  const input = text.length > maxInput ? text.slice(0, maxInput) + '\n\n[...truncated]' : text;

  const prompts = {
    'summarize': {
      short: 'Summarize this in 3-5 bullet points. Be concise and precise.',
      medium: 'Write a thorough summary (500-800 words). Include key claims, findings, and conclusions. Use clear section headings.',
      long: 'Write a comprehensive summary (1500-2000 words). Include all major points, supporting evidence, key quotes, and analysis. Use clear section headings.',
    },
    'markdown': 'Convert this content into a well-structured Markdown document. Preserve all information. Add proper headings, bullet points, bold for key terms, and blockquotes for important quotes. Make it publishable.',
    'audio-script': `Convert this into a natural narration script suitable for text-to-speech. Rules:
- Write in a conversational but authoritative voice
- Remove all visual formatting (no bullets, headers, links)
- Spell out abbreviations on first use
- Add natural transitions between topics
- Keep it engaging — this will be listened to, not read
- Target length: 3-5 minutes of speaking (~500-750 words)`,
  };

  let systemPrompt;
  if (mode === 'summarize') {
    systemPrompt = prompts.summarize[length || 'medium'];
  } else {
    systemPrompt = prompts[mode];
  }

  // Try Anthropic first, fall back to OpenAI, then Workers AI
  if (env.ANTHROPIC_API_KEY) {
    return await callClaude(env.ANTHROPIC_API_KEY, systemPrompt, input);
  } else if (env.OPENAI_API_KEY) {
    return await callOpenAI(env.OPENAI_API_KEY, systemPrompt, input);
  } else if (env.AI) {
    return await callWorkersAI(env.AI, systemPrompt, input);
  }
  throw new Error('No AI API key configured. Set ANTHROPIC_API_KEY or OPENAI_API_KEY in worker settings.');
}

async function callClaude(apiKey, system, text) {
  const resp = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
      'anthropic-version': '2023-06-01',
    },
    body: JSON.stringify({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 4096,
      system,
      messages: [{ role: 'user', content: text }],
    }),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`Claude API error: ${resp.status} ${err}`);
  }
  const data = await resp.json();
  return data.content[0].text;
}

async function callOpenAI(apiKey, system, text) {
  const resp = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: 'gpt-4o',
      messages: [
        { role: 'system', content: system },
        { role: 'user', content: text },
      ],
      max_tokens: 4096,
    }),
  });
  if (!resp.ok) {
    const err = await resp.text();
    throw new Error(`OpenAI API error: ${resp.status} ${err}`);
  }
  const data = await resp.json();
  return data.choices[0].message.content;
}

async function callWorkersAI(ai, system, text) {
  const result = await ai.run('@cf/meta/llama-3.1-8b-instruct', {
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: text },
    ],
    max_tokens: 4096,
  });
  return result.response;
}

// ─── TTS Handler ───────────────────────────────────────────

async function handleTTS(request, env, cors) {
  const { text, voice } = await request.json();
  if (!text) return json({ error: 'No text provided' }, cors, 400);

  const audioBuffer = await generateTTS(env, text, voice || 'alloy');
  if (!audioBuffer) return json({ error: 'TTS generation failed — no API key configured' }, cors, 500);

  return new Response(audioBuffer, {
    headers: {
      ...cors,
      'Content-Type': 'audio/mpeg',
      'Content-Disposition': 'attachment; filename="tts-output.mp3"',
    },
  });
}

async function generateTTS(env, text, voice) {
  // Chunk text for TTS (most APIs have limits)
  const maxChars = 4096;
  const chunks = [];
  for (let i = 0; i < text.length; i += maxChars) {
    chunks.push(text.slice(i, i + maxChars));
  }

  if (env.OPENAI_API_KEY) {
    // OpenAI TTS - process all chunks and concatenate
    const audioChunks = [];
    for (const chunk of chunks) {
      const resp = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${env.OPENAI_API_KEY}`,
        },
        body: JSON.stringify({
          model: 'tts-1',
          input: chunk,
          voice: voice || 'alloy',
          response_format: 'mp3',
        }),
      });
      if (!resp.ok) throw new Error(`TTS API error: ${resp.status}`);
      audioChunks.push(await resp.arrayBuffer());
    }

    // Concatenate audio chunks
    if (audioChunks.length === 1) return audioChunks[0];

    const totalLength = audioChunks.reduce((sum, c) => sum + c.byteLength, 0);
    const combined = new Uint8Array(totalLength);
    let offset = 0;
    for (const chunk of audioChunks) {
      combined.set(new Uint8Array(chunk), offset);
      offset += chunk.byteLength;
    }
    return combined.buffer;
  }

  // No TTS available
  return null;
}

// ─── Swarm Handler ─────────────────────────────────────────
// Run multiple AI agents in parallel on the same content

async function handleSwarm(request, env, cors) {
  const { text, agents, jobId } = await request.json();
  if (!text && !jobId) return json({ error: 'Provide text or jobId' }, cors, 400);

  let inputText = text;
  if (jobId && !text) {
    const job = await env.FORGE_DB.prepare('SELECT input_key FROM jobs WHERE id = ?').bind(jobId).first();
    if (!job) return json({ error: 'Job not found' }, cors, 404);
    const obj = await env.FORGE_BUCKET.get(job.input_key);
    inputText = await obj.text();
  }

  const agentConfigs = agents || [
    { id: 'summarize', name: 'Summarizer', prompt: 'Summarize the key claims, findings, and conclusions.' },
    { id: 'contradictions', name: 'Contradiction Hunter', prompt: 'Find every inconsistency, logical gap, and contradictory claim.' },
    { id: 'entities', name: 'Entity Extractor', prompt: 'Extract all people, organizations, dates, locations, and key terms. Format as a structured list.' },
    { id: 'devil', name: "Devil's Advocate", prompt: 'Make the strongest possible case AGAINST the claims in this text.' },
  ];

  // Run all agents in parallel
  const results = await Promise.allSettled(
    agentConfigs.map(async (agent) => {
      const result = await callAI(env, inputText, 'custom-' + agent.id, null)
        .catch(() => callAIWithCustomPrompt(env, agent.prompt, inputText));
      return { id: agent.id, name: agent.name, result };
    })
  );

  const agentResults = results.map((r, i) => {
    if (r.status === 'fulfilled') {
      return { ...r.value, status: 'complete' };
    }
    return { id: agentConfigs[i].id, name: agentConfigs[i].name, status: 'error', result: r.reason?.message || 'Failed' };
  });

  // Store swarm results in R2
  const swarmId = generateId();
  const swarmKey = `swarm/${swarmId}/results.json`;
  await env.FORGE_BUCKET.put(swarmKey, JSON.stringify(agentResults, null, 2));

  return json({ swarmId, agents: agentResults }, cors);
}

async function callAIWithCustomPrompt(env, prompt, text) {
  if (env.ANTHROPIC_API_KEY) {
    return await callClaude(env.ANTHROPIC_API_KEY, prompt, text);
  } else if (env.OPENAI_API_KEY) {
    return await callOpenAI(env.OPENAI_API_KEY, prompt, text);
  } else if (env.AI) {
    return await callWorkersAI(env.AI, prompt, text);
  }
  throw new Error('No AI API configured');
}

// ─── Jobs & Library ────────────────────────────────────────

async function handleListJobs(env, cors) {
  const { results } = await env.FORGE_DB.prepare(`
    SELECT id, status, input_name, input_type, input_size, progress, progress_msg, outputs, error, source_url, created_at, completed_at
    FROM jobs ORDER BY created_at DESC LIMIT 100
  `).all();

  // Parse outputs JSON
  const jobs = results.map(j => ({
    ...j,
    outputs: j.outputs ? JSON.parse(j.outputs) : [],
  }));

  return json({ jobs }, cors);
}

async function handleGetJob(id, env, cors) {
  const job = await env.FORGE_DB.prepare('SELECT * FROM jobs WHERE id = ?').bind(id).first();
  if (!job) return json({ error: 'Job not found' }, cors, 404);

  job.outputs = job.outputs ? JSON.parse(job.outputs) : [];

  // Get library items for this job
  const { results: libraryItems } = await env.FORGE_DB.prepare(`
    SELECT * FROM library WHERE job_id = ? ORDER BY created_at
  `).bind(id).all();

  return json({ job, libraryItems }, cors);
}

async function handleLibrary(env, cors) {
  const { results } = await env.FORGE_DB.prepare(`
    SELECT l.*, j.input_name as source_name, j.source_url
    FROM library l LEFT JOIN jobs j ON l.job_id = j.id
    ORDER BY l.created_at DESC LIMIT 200
  `).all();

  return json({ items: results }, cors);
}

async function handleDownload(key, env, cors) {
  const obj = await env.FORGE_BUCKET.get(decodeURIComponent(key));
  if (!obj) return json({ error: 'File not found' }, cors, 404);

  const headers = {
    ...cors,
    'Content-Type': obj.httpMetadata?.contentType || 'application/octet-stream',
  };

  return new Response(obj.body, { headers });
}

// ─── Utilities ─────────────────────────────────────────────

function countWords(text) {
  return text.split(/\s+/).filter(w => w.length > 0).length;
}

function generateWordHTML(title, summary, fullText) {
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: 'Calibri', sans-serif; max-width: 800px; margin: 40px auto; padding: 20px; line-height: 1.6; color: #333; }
  h1 { color: #1a1a1a; border-bottom: 2px solid #333; padding-bottom: 10px; }
  h2 { color: #444; margin-top: 30px; }
  .summary { background: #f5f5f5; padding: 20px; border-left: 4px solid #333; margin: 20px 0; }
  .meta { color: #666; font-size: 0.9em; margin-bottom: 20px; }
  blockquote { border-left: 3px solid #ccc; padding-left: 15px; color: #555; font-style: italic; }
</style>
</head>
<body>
<h1>${escapeHtml(title)}</h1>
<div class="meta">Processed by FORGE | ${new Date().toLocaleDateString()}</div>
<h2>Summary</h2>
<div class="summary">${markdownToHtml(summary)}</div>
<h2>Full Content</h2>
${markdownToHtml(fullText.slice(0, 50000))}
</body>
</html>`;
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function markdownToHtml(md) {
  return md
    .replace(/^### (.+)$/gm, '<h3>$1</h3>')
    .replace(/^## (.+)$/gm, '<h2>$1</h2>')
    .replace(/^# (.+)$/gm, '<h1>$1</h1>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/^- (.+)$/gm, '<li>$1</li>')
    .replace(/^> (.+)$/gm, '<blockquote>$1</blockquote>')
    .replace(/\n\n/g, '</p><p>')
    .replace(/\n/g, '<br>')
    .replace(/^/, '<p>')
    .replace(/$/, '</p>');
}

// ─── Scheduled Job Processor ───────────────────────────────

async function processQueuedJobs(env) {
  const { results } = await env.FORGE_DB.prepare(`
    SELECT id FROM jobs WHERE status = 'queued' ORDER BY created_at LIMIT 5
  `).all();

  for (const job of results) {
    try {
      await env.FORGE_DB.prepare(`UPDATE jobs SET status = 'processing' WHERE id = ?`).bind(job.id).run();
      // Process would happen here via the same pipeline
    } catch (err) {
      await env.FORGE_DB.prepare(`UPDATE jobs SET status = 'failed', error = ? WHERE id = ?`).bind(err.message, job.id).run();
    }
  }
}
