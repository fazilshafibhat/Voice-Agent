const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { Readable } = require('node:stream');

try {
  process.loadEnvFile(path.join(__dirname, '.env'));
} catch {
  // No .env file: fall back to variables already set in the environment.
}

const API_KEY = process.env.OPENAI_API_KEY;
const PORT = Number(process.env.PORT) || 3000;

if (!API_KEY) {
  console.error('Missing OPENAI_API_KEY. Copy .env.example to .env and set it.');
  process.exit(1);
}

const LLM_MODEL = 'gpt-5.6-luna';
const TTS_MODEL = 'gpt-4o-mini-tts';

// Only these files are served, so .env and server code are never exposed.
const STATIC_FILES = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/index.html': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/script.js': { file: 'script.js', type: 'text/javascript; charset=utf-8' },
};

function openai(endpoint, body) {
  return fetch(`https://api.openai.com/v1/${endpoint}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${API_KEY}`,
    },
    body: JSON.stringify(body),
  });
}

async function readJson(req) {
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 1e6) throw new Error('Request body too large');
  }
  return raw ? JSON.parse(raw) : {};
}

// Forward OpenAI's response (status, content type, body stream) to the browser.
async function pipeUpstream(upstream, res) {
  res.writeHead(upstream.status, {
    'Content-Type': upstream.headers.get('content-type') ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
  });
  if (!upstream.body) return res.end();
  Readable.fromWeb(upstream.body).pipe(res);
}

function streamingPrompt(userText) {
  return `You are a part of Speech To Text and Text To Speech Pipeline.
      Always make sure while streaming to answer in sentences so that it is easier for me to convert them to Speech as soon as a sentence completes.
      User Query:
      ${userText}
      `;
}

const routes = {
  'POST /api/llm-stream': async (req, res) => {
    const { text = '' } = await readJson(req);
    const upstream = await openai('responses', {
      model: LLM_MODEL,
      input: streamingPrompt(text),
      stream: true,
    });
    await pipeUpstream(upstream, res);
  },

  'POST /api/llm': async (req, res) => {
    const { text = '' } = await readJson(req);
    const upstream = await openai('responses', { model: LLM_MODEL, input: text });
    await pipeUpstream(upstream, res);
  },

  'POST /api/speak': async (req, res) => {
    const { text = '' } = await readJson(req);
    const upstream = await openai('audio/speech', {
      model: TTS_MODEL,
      voice: 'coral',
      input: text,
      instructions: 'Speak in a cheerful, warm and natural tone.',
    });
    await pipeUpstream(upstream, res);
  },
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);

  try {
    const route = routes[`${req.method} ${url.pathname}`];
    if (route) return await route(req, res);

    const asset = req.method === 'GET' && STATIC_FILES[url.pathname];
    if (asset) {
      const content = await fs.promises.readFile(path.join(__dirname, asset.file));
      res.writeHead(200, { 'Content-Type': asset.type });
      return res.end(content);
    }

    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('Not found');
  } catch (err) {
    console.error(err);
    if (!res.headersSent) {
      res.writeHead(500, { 'Content-Type': 'application/json' });
    }
    res.end(JSON.stringify({ error: err.message }));
  }
});

server.listen(PORT, () => {
  console.log(`Voice agent running at http://localhost:${PORT}`);
});
