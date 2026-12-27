'use strict';

/**
 * Platformă AI pentru automatizarea codului — server Node.js fără dependențe externe.
 *
 * - Servește frontendul din folderul public/
 * - POST /api/run apelează un API compatibil OpenAI Chat Completions
 * - Cheia API rămâne doar pe server (variabila de mediu OPENAI_API_KEY)
 *
 * Pornire: npm start   (necesită Node.js 18+)
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');

// ---------- Încărcare .env (parser simplu, fără dependențe) ----------
(function loadDotEnv() {
  const envPath = path.join(__dirname, '.env');
  let text;
  try {
    text = fs.readFileSync(envPath, 'utf8');
  } catch {
    return; // fără .env e în regulă: folosim variabilele de mediu reale
  }
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (key && process.env[key] === undefined) process.env[key] = value;
  }
})();

const PORT = Number(process.env.PORT) || 3000;
const API_KEY = process.env.OPENAI_API_KEY || '';
const BASE_URL = (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, '');
const MODEL = process.env.OPENAI_MODEL || 'gpt-4o-mini';

const PUBLIC_DIR = path.join(__dirname, 'public');
const MAX_BODY_BYTES = 256 * 1024; // 256 KB
const AI_TIMEOUT_MS = 60_000;

const TASKS = {
  generare: 'generare de cod',
  teste: 'scriere de teste automate',
  documentatie: 'documentație pentru cod',
  refactorizare: 'refactorizare de cod',
};

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
  const filePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!filePath.startsWith(PUBLIC_DIR + path.sep) && filePath !== PUBLIC_DIR) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Acces interzis.');
  }
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Nu am găsit pagina cerută.');
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(filePath)] || 'application/octet-stream',
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        reject(Object.assign(new Error('Cererea e prea mare.'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

function validateInput(body) {
  if (!body || typeof body !== 'object') return 'Cerere invalidă.';
  if (!Object.prototype.hasOwnProperty.call(TASKS, body.task)) return 'Sarcină necunoscută.';
  if (typeof body.language !== 'string' || !body.language.trim() || body.language.length > 40) {
    return 'Alege un limbaj de programare.';
  }
  if (typeof body.input !== 'string' || !body.input.trim()) {
    return 'Scrie mai întâi ce vrei să facă AI-ul (descriere sau cod).';
  }
  if (body.input.length > 20000) return 'Textul trimis e prea lung (maxim 20.000 de caractere).';
  if (body.context !== undefined && (typeof body.context !== 'string' || body.context.length > 5000)) {
    return 'Contextul suplimentar e prea lung (maxim 5.000 de caractere).';
  }
  if (body.mode !== undefined && body.mode !== 'rapid' && body.mode !== 'complet') {
    return 'Mod necunoscut (folosește „rapid” sau „complet”).';
  }
  if (body.option !== undefined && (typeof body.option !== 'string' || body.option.length > 120)) {
    return 'Opțiune invalidă.';
  }
  return null;
}

function buildPrompt({ task, language, input, context, mode, option }) {
  const rapid = mode !== 'complet';
  const instructions = {
    generare: `Scrie cod ${language} complet și funcțional pentru cererea utilizatorului.`,
    teste: `Scrie teste automate pentru codul ${language} dat de utilizator${option ? `, folosind frameworkul ${option}` : ''}. Acoperă cazurile normale, cazurile limită și erorile.`,
    documentatie: `Scrie documentație clară pentru codul ${language} dat de utilizator${option ? `, în format ${option}` : ''}. Pune documentația în câmpul "code".`,
    refactorizare: `Refactorizează codul ${language} dat de utilizator${option ? `, cu obiectivul: ${option}` : ''}. Păstrează același comportament, dar fă codul mai bun.`,
  };

  const system = [
    'Ești un asistent expert în programare, integrat într-o platformă de automatizare a sarcinilor repetitive în cod.',
    'Răspunde întotdeauna în limba română (titlu, explicație, observații și comentariile din cod).',
    instructions[task],
    rapid
      ? 'Mod RAPID: cod compact, explicație de maxim 2 propoziții, fără observații suplimentare (notes = []).'
      : 'Mod COMPLET: cod complet și comentat, explicație detaliată pas cu pas și observații utile (riscuri, îmbunătățiri, cazuri limită).',
    'Răspunde DOAR cu un obiect JSON valid, fără text în afara lui, cu exact aceste câmpuri:',
    '{"title": "titlu scurt", "code": "codul rezultat, ca text", "explanation": "explicație în română", "notes": ["observație 1", "observație 2"]}',
  ].join('\n');

  const userParts = [
    `Sarcină: ${TASKS[task]}`,
    `Limbaj: ${language}`,
    option ? `Opțiune: ${option}` : null,
    context && context.trim() ? `Context suplimentar:\n${context.trim()}` : null,
    `Cererea utilizatorului:\n${input.trim()}`,
  ].filter(Boolean);

  return { system, user: userParts.join('\n\n'), rapid };
}

/** Parsează robust răspunsul AI: JSON curat, JSON în bloc ```markdown sau text cu JSON în interior. */
function parseAiJson(text) {
  if (typeof text !== 'string' || !text.trim()) return null;
  let candidate = text.trim();
  const fence = candidate.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) candidate = fence[1].trim();
  try {
    return JSON.parse(candidate);
  } catch {
    const start = candidate.indexOf('{');
    const end = candidate.lastIndexOf('}');
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(candidate.slice(start, end + 1));
      } catch {
        return null;
      }
    }
    return null;
  }
}

async function callAi(payload) {
  const { system, user, rapid } = buildPrompt(payload);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), AI_TIMEOUT_MS);

  let response;
  try {
    response = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${API_KEY}`,
      },
      body: JSON.stringify({
        model: MODEL,
        temperature: 0.2,
        max_tokens: rapid ? 1500 : 3500,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
      }),
    });
  } catch (err) {
    if (err && err.name === 'AbortError') {
      throw Object.assign(
        new Error('AI-ul nu a răspuns la timp (60 de secunde). Încearcă din nou, eventual cu un text mai scurt.'),
        { status: 504 }
      );
    }
    throw Object.assign(
      new Error('Nu m-am putut conecta la furnizorul AI. Verifică internetul și OPENAI_BASE_URL din fișierul .env.'),
      { status: 502 }
    );
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    // Nu expunem detalii interne; mesajele frecvente le traducem clar.
    const hints = {
      401: 'Cheia API pare invalidă. Verifică OPENAI_API_KEY din fișierul .env.',
      403: 'Furnizorul AI a refuzat cererea (403). Verifică cheia și drepturile contului.',
      404: 'Modelul sau adresa API nu au fost găsite. Verifică OPENAI_MODEL și OPENAI_BASE_URL din .env.',
      429: 'Prea multe cereri sau limită de credit atinsă la furnizorul AI (429). Așteaptă puțin sau verifică soldul contului.',
    };
    throw Object.assign(
      new Error(hints[response.status] || `Furnizorul AI a răspuns cu eroarea ${response.status}. Încearcă din nou.`),
      { status: 502 }
    );
  }

  const data = await response.json().catch(() => null);
  const content =
    data && data.choices && data.choices[0] && data.choices[0].message
      ? data.choices[0].message.content
      : null;

  const parsed = parseAiJson(content);
  if (!parsed || typeof parsed.code !== 'string' || !parsed.code.trim()) {
    throw Object.assign(
      new Error('AI-ul a răspuns, dar răspunsul nu a putut fi citit. Încearcă din nou.'),
      { status: 502 }
    );
  }

  return {
    title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'Rezultat',
    code: parsed.code,
    explanation: typeof parsed.explanation === 'string' ? parsed.explanation : '',
    notes: Array.isArray(parsed.notes)
      ? parsed.notes.filter((n) => typeof n === 'string' && n.trim()).slice(0, 10)
      : [],
  };
}

async function handleRun(req, res) {
  if (!API_KEY) {
    return sendJson(res, 500, {
      error:
        'Lipsește cheia API. Copiază fișierul .env.example ca .env, completează OPENAI_API_KEY cu cheia ta, apoi repornește serverul (npm start).',
    });
  }

  let body;
  try {
    const raw = await readBody(req);
    body = JSON.parse(raw || '{}');
  } catch (err) {
    return sendJson(res, err.status || 400, {
      error: err.status === 413 ? err.message : 'Cerere invalidă (JSON greșit).',
    });
  }

  const problem = validateInput(body);
  if (problem) return sendJson(res, 400, { error: problem });

  try {
    const result = await callAi({
      task: body.task,
      language: body.language.trim(),
      input: body.input,
      context: body.context || '',
      mode: body.mode || 'rapid',
      option: (body.option || '').trim(),
    });
    return sendJson(res, 200, result);
  } catch (err) {
    return sendJson(res, err.status || 500, {
      error: err.message || 'A apărut o eroare neașteptată. Încearcă din nou.',
    });
  }
}

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = new URL(req.url, 'http://localhost').pathname;
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    return res.end('Cerere invalidă.');
  }

  if (req.method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, hasKey: Boolean(API_KEY), model: MODEL });
  }
  if (req.method === 'POST' && pathname === '/api/run') {
    return handleRun(req, res);
  }
  if (req.method === 'GET') {
    return serveStatic(req, res, pathname);
  }
  res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
  return res.end('Metodă nepermisă.');
});

server.listen(process.env.PORT,"0.0.0.0", () => {
  console.log(`Platforma AI pentru cod rulează la http://localhost:${PORT}`);
  if (!API_KEY) {
    console.log('Atenție: OPENAI_API_KEY nu e setată. Copiază .env.example ca .env și completează cheia, apoi repornește.');
  } else {
    console.log(`Model AI: ${MODEL} (prin ${BASE_URL})`);
  }
});
