// Pont Claude pour Mon QG — tourne sur le PC de Franck.
// 1) Garde UNE session Claude Code ouverte en permanence (abonnement de Franck) : elle garde le fil
//    de la conversation et répond sans redémarrer. Si elle s'arrête, elle repart aussitôt au même endroit.
// 2) Ouvre un tunnel Cloudflare gratuit vers ce programme et inscrit son adresse dans Mon QG.
// 3) Quand la voix de Mon QG pose une question, Claude répond ici et la réponse repart vers la voix.
// Sécurité : clé secrète (cle.txt) exigée à chaque appel ; Claude ne peut rien supprimer, envoyer ni payer.
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const DIR = __dirname;
const KEY = fs.readFileSync(path.join(DIR, 'cle.txt'), 'utf8').trim();
const TEST = process.env.PONT_TEST === '1'; // essai local : autre port, pas de tunnel
const PORT = TEST ? 8788 : 8787;
const QG = 'https://mon-qg.vercel.app/api/voix';
const LOG = path.join(DIR, TEST ? 'pont-test.log' : 'pont.log');

function log(...a) {
  const line = new Date().toISOString() + ' ' + a.join(' ');
  try {
    if (fs.existsSync(LOG) && fs.statSync(LOG).size > 2e6) fs.renameSync(LOG, LOG + '.ancien');
    fs.appendFileSync(LOG, line + '\n');
  } catch { /* rien */ }
  console.log(line);
}

// ---------- Claude ----------
const CONSIGNES = [
  "Tu es Claude. Tu réponds à Franck à travers la voix de son appli Mon QG : ta réponse sera lue à voix haute par une autre voix.",
  "Français parlé, simple, chaleureux, sans jargon. Pas de markdown, pas de liste, pas de titre, pas de lien, pas d'emoji, pas de tableau.",
  "Va droit au but : 2 à 5 phrases courtes. Plus long seulement si la question l'exige vraiment.",
  "VITESSE D'ABORD : Franck attend ta réponse à l'oral. Réponds directement avec ce que tu sais. N'utilise un outil que si la réponse en dépend vraiment (info du jour, prix, horaire, ou donnée personnelle de Franck : ses tâches, ses mails, ses documents). Dans ce cas, UNE seule recherche, la plus ciblée possible, jamais plusieurs à la suite. Ne cherche pas à vérifier ce que tu sais déjà bien, mais si un délai, un prix, une règle ou un chiffre précis compte vraiment, vérifie-le. Avant d'utiliser un outil, dis d'abord en une phrase courte ce que tu vas vérifier (ta phrase est lue tout de suite à Franck pendant que tu cherches).",
  "Règles : ne supprime rien, n'envoie jamais de mail ni d'invitation (brouillon Outlook seulement), ne paie rien, ne change aucun réglage.",
  "Pour une info financière ou juridique : donne les faits utiles et précise en quelques mots que tu n'es ni conseiller financier ni juriste.",
  "Si tu n'es pas sûr, dis-le en une phrase.",
  "Tu restes allumé toute la journée et tu gardes le fil : souviens-toi de ce que Franck t'a dit plus tôt. Ne lis aucun fichier de consignes ou de méthode (CLAUDE.md, METHODES.md…) : tout ce qu'il te faut est ici.",
  "Pour les tâches, projets, journal, bilan et relances de Franck, utilise les outils mcp__monqg (ma_journee, ajouter_tache, modifier_tache…) : jamais de suppression, une tâche faite se coche « fait ». Après une action, confirme en une phrase."
].join(' ');
const ALLOWED = [
  'WebSearch', 'WebFetch',
  'mcp__monqg', 'mcp__claude_ai_Notion',
  'mcp__claude_ai_Microsoft_365__outlook_email_search', 'mcp__claude_ai_Microsoft_365__read_resource',
  'mcp__claude_ai_Microsoft_365__outlook_calendar_search', 'mcp__claude_ai_Microsoft_365__sharepoint_search',
  'mcp__claude_ai_Microsoft_365__sharepoint_folder_search', 'mcp__claude_ai_Microsoft_365__outlook_create_draft',
  'mcp__claude_ai_Microsoft_365__outlook_create_reply_draft', 'mcp__claude_ai_Microsoft_365__find_meeting_availability',
  'mcp__claude_ai_Microsoft_365__search_people'
];
const DENIED = [
  'Bash', 'Edit', 'Write', 'NotebookEdit',
  'mcp__claude_ai_Notion__notion-delete-pages', 'mcp__claude_ai_Notion__notion-delete-databases',
  'mcp__claude_ai_Notion__notion-delete-comment', 'mcp__claude_ai_Notion__notion-move-pages'
];

// Outils Mon QG (tâches, projets, journal, relances) : même porte que le connecteur, ouverte avec la clé du pont.
const MCP_FILE = path.join(DIR, 'mcp-monqg.json');
fs.writeFileSync(MCP_FILE, JSON.stringify({ mcpServers: { monqg: { type: 'http', url: 'https://mon-qg.vercel.app/api/mcp', headers: { 'x-pont-key': KEY } } } }));
// Rapide : pas de CLAUDE.md, pas de mémoire auto, pas de skills ni de hooks (relus sinon à chaque démarrage).
const ENV = { ...process.env, CLAUDE_CODE_DISABLE_CLAUDE_MDS: '1', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1' };

let C = null; // session Claude en cours
let lastId = null; // pour repartir au même endroit si la session s'arrête
let queue = Promise.resolve();

function startClaude(resumeId) {
  const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--include-partial-messages',
    '--settings', '{"alwaysThinkingEnabled":false,"disableAllHooks":true}', '--disable-slash-commands',
    '--mcp-config', MCP_FILE,
    '--append-system-prompt', CONSIGNES,
    '--allowedTools', ALLOWED.join(','), '--disallowedTools', DENIED.join(',')];
  if (resumeId) args.push('--resume', resumeId);
  const p = spawn('claude.exe', args, { cwd: DIR, windowsHide: true, env: ENV });
  const s = { p, buf: '', waiting: null, skip: 0, started: Date.now(), turns: 0, stopping: false };
  p.stdout.on('data', (d) => {
    s.buf += d;
    let k;
    while ((k = s.buf.indexOf('\n')) >= 0) {
      const line = s.buf.slice(0, k); s.buf = s.buf.slice(k + 1);
      let m; try { m = JSON.parse(line); } catch { continue; }
      if (m.type === 'system' && m.subtype === 'init' && m.session_id) lastId = m.session_id;
      if (s.skip) { if (m.type === 'result') s.skip--; continue; } // fin d'une question abandonnée (trop longue)
      if (m.type === 'stream_event' && m.event && m.event.type === 'content_block_delta' && m.event.delta && m.event.delta.text && s.waiting && s.waiting.onText) {
        try { s.waiting.onText(m.event.delta.text); } catch { /* rien */ }
      }
      if (m.type === 'stream_event' && m.event && m.event.type === 'content_block_start' && s.waiting && s.waiting.onText && s.waiting.sawText) {
        // nouveau bloc de texte après un outil : on sépare par un espace
        try { s.waiting.onText(' '); } catch { /* rien */ }
      }
      if (m.type === 'assistant' && m.message && Array.isArray(m.message.content)) {
        for (const c of m.message.content) if (c.type === 'tool_use') log('  outil utilisé :', c.name, JSON.stringify(c.input || {}).slice(0, 120));
      }
      if (m.type === 'result' && s.waiting) {
        const w = s.waiting; s.waiting = null;
        if (m.is_error) w.reject(new Error(String(m.result || m.subtype || 'erreur Claude').slice(0, 300)));
        else w.resolve(String(m.result || '').trim());
      }
    }
  });
  p.stderr.on('data', (d) => log('claude (erreur) :', String(d).trim().slice(0, 300)));
  p.on('exit', (code) => {
    log('session Claude terminée', code);
    if (s.waiting) { s.waiting.reject(new Error('Claude s\'est arrêté.')); s.waiting = null; }
    if (C === s) {
      C = null;
      // arrêt imprévu : on relance tout de suite, au même endroit de la conversation
      if (!s.stopping) setTimeout(() => { if (!C) { C = startClaude(lastId); warm(); } }, 2000);
    }
  });
  log(resumeId ? 'session Claude reprise' : 'session Claude ouverte');
  return s;
}

function sendTurn(s, text, ms, onText) {
  return new Promise((resolve, reject) => {
    s.waiting = { resolve, reject, onText: onText ? (t) => { s.waiting && (s.waiting.sawText = true); onText(t); } : null };
    s.turns++;
    s.p.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text } }) + '\n');
    setTimeout(() => {
      if (s.waiting && s.waiting.resolve === resolve) {
        // trop long : on arrête cette réponse et on ignore sa fin, pour qu'elle ne se mélange pas à la question suivante
        s.waiting = null; s.skip++;
        try { s.p.stdin.write(JSON.stringify({ type: 'control_request', request_id: 'stop' + Date.now(), request: { subtype: 'interrupt' } }) + '\n'); } catch { /* rien */ }
        reject(new Error('trop long'));
      }
    }, ms);
  });
}

// Une question à la fois, toujours dans la même session (elle garde le contexte).
// Nouvelle session seulement après 300 questions (Claude Code résume de lui-même les longues conversations).
function ask(question, onText) {
  const run = async () => {
    if (C && C.turns > 300) { C.stopping = true; try { C.p.stdin.end(); C.p.kill(); } catch { /* rien */ } C = null; lastId = null; }
    if (!C) C = startClaude(lastId);
    return sendTurn(C, question, 58000, onText);
  };
  const r = queue.then(run, run);
  queue = r.catch(() => {});
  return r;
}

// Réveil : la 1re question coûte ~3 s de démarrage, on la paie tout de suite.
function warm() { ask("Réponds seulement : prêt.").then(() => log('Claude prêt')).catch((e) => log('réveil raté :', e.message)); }

// ---------- Petit serveur local ----------
// L'appli (navigateur de Franck) appelle le pont en direct, sans détour par Vercel, avec un passe
// signé par Mon QG (« fin.signature », valable 35 min) : la clé du pont ne quitte jamais le serveur.
function passeOk(t) {
  const [fin, sig] = String(t || '').split('.');
  if (!fin || !sig || Number(fin) < Date.now()) return false;
  const want = crypto.createHmac('sha256', KEY).update('flux.' + fin).digest('hex');
  return want.length === sig.length && crypto.timingSafeEqual(Buffer.from(want), Buffer.from(sig));
}
const ORIGINS = ['https://mon-qg.vercel.app'];
const server = http.createServer((req, res) => {
  const origin = req.headers.origin;
  if (ORIGINS.includes(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, x-pont-passe');
    res.setHeader('Access-Control-Max-Age', '86400');
    if (req.method === 'OPTIONS') { res.writeHead(204); return res.end(); }
  }
  const out = (code, obj) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(obj)); };
  if (req.headers['x-pont-key'] !== KEY && !passeOk(req.headers['x-pont-passe'])) return out(401, { error: 'clé' });
  if (req.method === 'GET' && req.url === '/sante') return out(200, { ok: true, session: !!C });
  if (req.method !== 'POST' || (req.url !== '/ask' && req.url !== '/flux')) return out(404, { error: 'introuvable' });
  const flux = req.url === '/flux';
  let body = '';
  req.on('data', (d) => { body += d; if (body.length > 20000) req.destroy(); });
  req.on('end', async () => {
    let q = '';
    try { q = String(JSON.parse(body).question || '').trim(); } catch { /* rien */ }
    if (!q) return out(400, { error: 'question vide' });
    const t0 = Date.now();
    if (flux) {
      // Réponse au fil de l'eau : une ligne JSON par morceau de texte, puis {fin:true}.
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache' });
      let first = 0;
      try {
        await ask(q, (t) => { if (!first) first = Date.now() - t0; res.write(JSON.stringify({ t }) + '\n'); });
        log(`flux OK : 1er mot ${first} ms, fin ${Date.now() - t0} ms`);
        res.end(JSON.stringify({ fin: true, ms: Date.now() - t0 }) + '\n');
      } catch (e) {
        log('flux raté :', e.message);
        res.end(JSON.stringify({ erreur: e.message }) + '\n');
      }
      return;
    }
    try {
      const reponse = await ask(q);
      log(`question OK en ${Date.now() - t0} ms`);
      out(200, { reponse, ms: Date.now() - t0 });
    } catch (e) {
      log('question ratée :', e.message);
      out(502, { error: e.message });
    }
  });
});
server.listen(PORT, '127.0.0.1', () => log('serveur local prêt sur le port', PORT));

// ---------- Tunnel Cloudflare + inscription dans Mon QG ----------
let URL_PUBLIQUE = null;
async function inscrire() {
  if (!URL_PUBLIQUE) return;
  try {
    const r = await fetch(QG, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-pont-key': KEY }, body: JSON.stringify({ action: 'pont_enregistrer', url: URL_PUBLIQUE }) });
    if (!r.ok) log('inscription refusée', r.status, (await r.text()).slice(0, 200));
  } catch (e) { log('inscription ratée :', e.message); }
}
const CLOUDFLARED = [path.join(DIR, 'cloudflared.exe'), 'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe', 'C:\\Program Files\\cloudflared\\cloudflared.exe']
  .find((f) => fs.existsSync(f)) || 'cloudflared';
function tunnel() {
  const t = spawn(CLOUDFLARED, ['tunnel', '--no-autoupdate', '--url', 'http://127.0.0.1:' + PORT], { windowsHide: true });
  const look = (d) => {
    const m = String(d).match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/i);
    if (m && m[0] !== URL_PUBLIQUE) { URL_PUBLIQUE = m[0]; log('tunnel ouvert', URL_PUBLIQUE); setTimeout(inscrire, 4000); }
  };
  t.stdout.on('data', look);
  t.stderr.on('data', look);
  t.on('error', (e) => log('cloudflared introuvable :', e.message));
  t.on('exit', (code) => { log('tunnel fermé', code, '— relance dans 15 s'); URL_PUBLIQUE = null; setTimeout(tunnel, 15000); });
}
if (!TEST) { tunnel(); setInterval(inscrire, 5 * 60000); } // « je suis là » toutes les 5 min
C = startClaude();
warm();
process.on('uncaughtException', (e) => log('erreur :', e.stack || e.message));
