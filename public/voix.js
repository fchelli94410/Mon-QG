// Voix directe dans Mon QG : on parle normalement, la réponse revient à voix haute, sans quitter l'appli.
// Moteur : Gemini Live (Google, offre gratuite). Les actions (tâches, projets, journal, relances)
// passent par /api/voix, qui réutilise exactement celles du connecteur Claude.
const RATE = 1.15; // débit de la voix (1 = normal)
const WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=';

let S = null; // session en cours
// Micro gardé ouvert un moment après « Terminer » : sur iPhone, l'appli installée redemande l'autorisation
// à chaque nouvelle ouverture du micro. On le réutilise donc pendant 15 min, puis on le coupe.
let MIC = null, MIC_TIMER = null;
const MIC_KEEP = 15 * 60000;
function getMic() {
  clearTimeout(MIC_TIMER);
  if (MIC && MIC.getAudioTracks().some((t) => t.readyState === 'live')) {
    MIC.getAudioTracks().forEach((t) => { t.enabled = true; });
    return Promise.resolve(MIC);
  }
  return navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }).then((st) => (MIC = st));
}
function releaseMic() {
  if (!MIC) return;
  MIC.getAudioTracks().forEach((t) => { t.enabled = false; });
  clearTimeout(MIC_TIMER);
  MIC_TIMER = setTimeout(() => { try { MIC.getTracks().forEach((t) => t.stop()); } catch { /* rien */ } MIC = null; }, MIC_KEEP);
}
document.addEventListener('visibilitychange', () => {
  // appli quittée : on coupe vraiment le micro
  if (document.hidden && !S && MIC) { clearTimeout(MIC_TIMER); try { MIC.getTracks().forEach((t) => t.stop()); } catch { /* rien */ } MIC = null; }
});

const CAPTURE = `class Cap extends AudioWorkletProcessor{constructor(o){super();this.r=o.processorOptions.rate/16000;this.b=[];this.t=0}
process(i){const c=i[0]&&i[0][0];if(!c)return true;for(let k=0;k<c.length;k++){this.t+=1;if(this.t>=this.r){this.t-=this.r;const s=Math.max(-1,Math.min(1,c[k]));this.b.push(s<0?s*32768:s*32767)}}
if(this.b.length>=1600){this.port.postMessage(Int16Array.from(this.b).buffer,[]);this.b=[]}return true}}registerProcessor('cap',Cap)`;

const b64 = (buf) => { const u = new Uint8Array(buf); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };

function ui() {
  let el = document.getElementById('voix');
  if (el) return el;
  el = document.createElement('div');
  el.id = 'voix';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-label', 'Parler à Mon QG');
  el.innerHTML = `<div class="vx-box">
    <div class="vx-bar">
      <button class="vx-orb" type="button" aria-label="Couper la parole"><span></span></button>
      <p class="vx-state">Connexion…</p>
      <button class="vx-end" type="button">Terminer</button>
    </div>
    <div class="vx-log" aria-live="polite"></div>
  </div>`;
  document.body.appendChild(el);
  el.querySelector('.vx-end').addEventListener('click', () => stopVoice());
  el.querySelector('.vx-orb').addEventListener('click', () => S && stopPlayback());
  if (!document.getElementById('voix-css')) {
    const st = document.createElement('style');
    st.id = 'voix-css';
    st.textContent = `#voix{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(84px + env(safe-area-inset-bottom));z-index:999;width:min(440px,calc(100% - 32px));pointer-events:none}
@media (min-width:900px){#voix{left:auto;right:24px;transform:none;bottom:24px;width:380px}}
#voix .vx-box{pointer-events:auto;display:flex;flex-direction:column;gap:8px;padding:10px 12px;border-radius:22px;background:var(--card);color:var(--text);box-shadow:0 10px 32px rgba(0,0,0,.18),0 0 0 1px color-mix(in srgb,var(--text) 8%,transparent)}
#voix .vx-bar{display:flex;align-items:center;gap:12px}
#voix .vx-orb{flex:none;width:48px;height:48px;border-radius:50%;border:0;background:var(--accent);box-shadow:0 0 0 0 var(--accent-soft);cursor:pointer;display:grid;place-items:center}
#voix .vx-orb span{width:16px;height:16px;border-radius:50%;background:#fff;opacity:.9}
#voix[data-s=ecoute] .vx-orb{animation:vxp 1.6s ease-in-out infinite}
#voix[data-s=parle] .vx-orb{animation:vxt .5s ease-in-out infinite alternate}
#voix[data-s=reflechit] .vx-orb{opacity:.6}
@keyframes vxp{0%{box-shadow:0 0 0 0 var(--accent-soft)}70%{box-shadow:0 0 0 14px transparent}100%{box-shadow:0 0 0 0 transparent}}
@keyframes vxt{from{transform:scale(1)}to{transform:scale(1.1)}}
#voix .vx-state{flex:1;margin:0;font-weight:800;font-size:16px}
#voix .vx-log{max-height:84px;overflow:auto;display:flex;flex-direction:column;gap:4px;font-size:14px;line-height:1.35}
#voix .vx-log:empty{display:none}
#voix .vx-log p{margin:0;color:var(--text)}
#voix .vx-log p.moi{opacity:.6}
#voix .vx-end{flex:none;border:0;border-radius:999px;padding:10px 16px;font:inherit;font-weight:800;font-size:14px;background:var(--text);color:var(--bg);cursor:pointer}
.vx-hl{position:relative;z-index:2;outline:3px solid var(--accent)!important;outline-offset:3px;border-radius:14px;animation:vxhl 1.2s ease-in-out 3}
@keyframes vxhl{0%,100%{outline-color:var(--accent)}50%{outline-color:transparent}}
@media (prefers-reduced-motion:reduce){#voix .vx-orb,.vx-hl{animation:none!important}}`;
    document.head.appendChild(st);
  }
  return el;
}

function setState(s, label) {
  const el = document.getElementById('voix');
  if (!el) return;
  el.dataset.s = s;
  el.querySelector('.vx-state').textContent = label;
}

function addLine(who, text) {
  const log = document.querySelector('#voix .vx-log');
  if (!log || !text) return;
  let last = log.lastElementChild;
  if (!last || last.dataset.who !== who || last.dataset.done) {
    last = document.createElement('p');
    last.dataset.who = who;
    if (who === 'moi') last.className = 'moi';
    log.appendChild(last);
    while (log.children.length > 2) log.firstElementChild.remove();
  }
  last.textContent += text;
  log.scrollTop = log.scrollHeight;
  // mémoire : on garde tout le fil de la conversation (pas seulement les 2 lignes affichées)
  if (S) {
    const fil = S.fil;
    const l = fil[fil.length - 1];
    if (l && l.qui === who && !l.fini) l.texte += text; else fil.push({ qui: who, texte: text });
  }
}
function closeLine() {
  const last = document.querySelector('#voix .vx-log p:last-child'); if (last) last.dataset.done = '1';
  if (S && S.fil.length) S.fil[S.fil.length - 1].fini = true;
}

function stopPlayback() {
  if (!S) return;
  for (const src of S.playing) { try { src.stop(); } catch { /* déjà fini */ } }
  S.playing = [];
  S.playAt = 0;
  if (S.tts) { try { speechSynthesis.cancel(); } catch { /* rien */ } S.muet = false; }
}

// ---------- Lecture par la voix de l'appareil (iPhone, PC) ----------
// Démarre aussitôt (pas d'aller-retour vers Google) : environ 1 s de gagnée par réponse.
// Pendant qu'elle parle, le micro n'est pas envoyé (sinon Gemini l'entendrait) ; appuyer sur la bulle la coupe.
// Retour à la voix Gemini : localStorage « qg-lecture » = « gemini ».
const RATE_APPAREIL = 1.15;
if ('speechSynthesis' in window) { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices(); } // liste chargée d'avance
function voixAppareil() {
  try { if (localStorage.getItem('qg-lecture') === 'gemini') return null; } catch { /* rien */ }
  if (!('speechSynthesis' in window)) return null;
  const score = (v) => {
    const n = v.name.toLowerCase();
    let s = 0;
    if (/natural|neural|online/.test(n)) s += 10;
    if (/henri|thomas|paul|r[ée]my|antoine|nicolas|daniel|jean|claude|g[ée]rard|eloi|denis|vincent|j[ée]r[ôo]me|fabrice|yves/.test(n)) s += 4;
    if (/enhanced|premium|am[ée]lior/.test(n)) s += 3;
    if (/^fr[-_]fr/i.test(v.lang)) s += 1;
    return s;
  };
  const fr = speechSynthesis.getVoices().filter((v) => /^fr/i.test(v.lang));
  if (!fr.length) return null;
  return fr.sort((a, b) => score(b) - score(a))[0];
}
function dire(texte) {
  const u = new SpeechSynthesisUtterance(texte);
  u.voice = S.tts; u.lang = S.tts.lang || 'fr-FR'; u.rate = RATE_APPAREIL;
  u.onstart = () => { if (!S) return; S.muet = true; setState('parle', 'Je te réponds…'); addLine('qg', texte + ' '); };
  u.onend = u.onerror = () => {
    if (!S || speechSynthesis.speaking || speechSynthesis.pending) return;
    S.muet = false; closeLine();
    if (!S.claude) setState('ecoute', 'Je t’écoute…');
  };
  speechSynthesis.speak(u);
}

function play(buf) {
  const ctx = S.out;
  const pcm = new Int16Array(buf);
  const ab = ctx.createBuffer(1, pcm.length, 24000);
  const ch = ab.getChannelData(0);
  for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
  const src = ctx.createBufferSource();
  src.buffer = ab;
  src.playbackRate.value = RATE;
  src.connect(ctx.destination);
  const at = Math.max(ctx.currentTime + 0.03, S.playAt || 0);
  src.start(at);
  S.playAt = at + ab.duration / RATE;
  S.playing.push(src);
  src.onended = () => {
    if (!S) return;
    S.playing = S.playing.filter((x) => x !== src);
    if (!S.playing.length && S.ws && S.ws.readyState === 1) setState('ecoute', 'Je t’écoute…');
  };
  setState('parle', 'Je te réponds…');
}

// --- Ce que Franck voit à l'écran ---
const SEL = '.card, .wcard, .rdv-row, .hproj, .proj, .pstep, .idea, .tri, article.mail, article.rel-item';
const norm = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
function visibleItems() {
  const h = window.innerHeight;
  return [...document.querySelectorAll(SEL)].filter((el) => el.offsetParent && !el.closest('#voix'))
    .map((el) => { const r = el.getBoundingClientRect(); return { el, txt: (el.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 140), vu: r.bottom > 0 && r.top < h }; });
}
function screenTool() {
  const items = visibleItems();
  const zone = (el) => { const sec = el.closest('section, .block'); const t = sec && sec.querySelector('h1, h2'); return t ? t.textContent.trim() : ''; };
  const list = items.sort((a, b) => b.vu - a.vu).slice(0, 30).map((x) => ({ bloc: zone(x.el), texte: x.txt, a_l_ecran: x.vu }));
  return { ecran: (document.querySelector('h1') || {}).textContent || 'Mon QG', elements: list };
}
// ---------- Claude au fil de l'eau ----------
// Gemini n'est que la voix : il ne répond jamais lui-même. Tout ce que dit Franck part chez Claude ;
// dès que Claude a écrit une phrase, on l'envoie à Gemini à lire mot pour mot, pendant que Claude écrit la suite.
// Le son de Gemini n'est joué que lorsqu'il lit (S.lecture) : s'il se met à répondre de lui-même, on ne l'entend pas.
const LIRE = 'Lis ceci à voix haute, mot pour mot, sans rien ajouter avant ni après : ';
const DEICTIQUE = /\b(ce|cet|cette|ces|ici|ecran|vois|voit|celui|celle|celui ci|celle ci)\b/;

// « Je regarde. » enregistré une fois avec la même voix (/je-regarde.pcm) : joué à l'instant où Franck a fini de parler.
let CLIP = null;
function loadClip() { if (!CLIP) CLIP = fetch('/je-regarde.pcm?v=1').then((r) => (r.ok ? r.arrayBuffer() : null)).catch(() => null); return CLIP; }
async function playClip() {
  const buf = await loadClip();
  if (buf && S) play(buf.slice(0));
}

// Envoie à Claude ce que Franck vient de dire (une seule fois par prise de parole).
function demander(fromGemini) {
  if (!S || S.asked) return false;
  S.asked = true;
  const heard = S.heard.trim();
  const g = String(fromGemini || '').trim();
  let q = heard || g;
  if (!q) return false;
  playClip();
  if (heard && g && norm(g) !== norm(heard)) q += ` (la voix a compris : « ${g} »)`;
  if (DEICTIQUE.test(norm(heard || g))) {
    const sc = screenTool();
    q += `\n[Écran de Franck : ${sc.ecran} — ${sc.elements.filter((e) => e.a_l_ecran).slice(0, 10).map((e) => e.texte).join(' | ')}]`;
  }
  claudeFlux(q);
  return true;
}

// Réponse de Claude au fil de l'eau : en direct depuis le pont (passe signé par Mon QG), sinon via /api/voix.
async function ouvrirFlux(question) {
  const p = S && S.pont;
  if (p) {
    try {
      const r = await fetch(p.url + '/flux', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-pont-passe': p.passe }, body: JSON.stringify({ question }) });
      if (r.ok && r.body) return r;
    } catch { /* on passe par Mon QG */ }
  }
  const r = await fetch('/api/voix', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'claude_flux', question }) });
  if (!r.ok || !r.body) throw new Error('injoignable');
  return r;
}

function claudeFlux(question) {
  if (!S) return;
  const st = { buf: '', parts: [], done: false, sent: 0, err: null };
  S.claude = st;
  setState('reflechit', 'Je regarde…');
  // Découpe : la 1re phrase seule (pour parler vite), ensuite tout ce qui est prêt d'un coup
  // (chaque morceau coûte un temps de démarrage à la voix : moins de morceaux = moins de blancs).
  // Une phrase n'est finie que si la ponctuation est suivie d'un espace (évite de couper « 3.200 »).
  const take = (end) => {
    const c = st.buf.slice(0, end).trim();
    st.buf = st.buf.slice(end);
    if (!c) return;
    if (st.sent && st.parts.length) st.parts[st.parts.length - 1] += ' ' + c; else st.parts.push(c);
    st.sent++;
  };
  const cut = (final) => {
    if (!st.sent) {
      const m = /^[^.!?…]*[.!?…]+["»)]?\s+/.exec(st.buf);
      if (m) take(m[0].length); else { if (final) take(st.buf.length); return; }
    }
    if (final) return take(st.buf.length);
    const re = /[^.!?…]*[.!?…]+["»)]?\s+/g;
    let m, end = 0;
    while ((m = re.exec(st.buf)) && m[0]) end = re.lastIndex;
    if (end) take(end);
  };
  const pump = () => {
    if (!S || S.claude !== st) return;
    if (S.tts) {
      // voix de l'appareil : chaque morceau est lu dès qu'il arrive (l'appareil les enchaîne lui-même)
      while (st.parts.length) dire(st.parts.shift());
      if (st.done) {
        S.claude = null;
        if (typeof S.onChange === 'function') S.onChange();
        if (st.err) dire(st.sent ? 'Claude a été coupé, repose-moi la question si besoin.' : (st.err === 'trop long' ? 'Claude met trop de temps, repose-moi la question.' : "Claude n'est pas joignable, ton PC est sans doute éteint."));
      }
      return;
    }
    if (S.busy || !S.ws || S.ws.readyState !== 1) return;
    const next = st.parts.shift();
    if (next) {
      S.busy = true; S.lecture = true;
      S.ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: LIRE + next }] }], turnComplete: true } }));
      return;
    }
    if (st.done) {
      S.claude = null;
      if (typeof S.onChange === 'function') S.onChange(); // Claude a pu changer une tâche : on rafraîchit l'écran
      if (st.err) {
        S.busy = true; S.lecture = true;
        const msg = st.sent ? 'Claude a été coupé, repose-moi la question si besoin.' : (st.err === 'trop long' ? 'Claude met trop de temps, repose-moi la question.' : "Claude n'est pas joignable, ton PC est sans doute éteint.");
        S.ws.send(JSON.stringify({ clientContent: { turns: [{ role: 'user', parts: [{ text: LIRE + msg }] }], turnComplete: true } }));
      }
    }
  };
  st.pump = pump;
  (async () => {
    try {
      const r = await ouvrirFlux(question);
      const reader = r.body.getReader();
      const dec = new TextDecoder();
      let line = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        line += dec.decode(value, { stream: true });
        let k;
        while ((k = line.indexOf('\n')) >= 0) {
          const l = line.slice(0, k); line = line.slice(k + 1);
          let m; try { m = JSON.parse(l); } catch { continue; }
          if (m.t) { st.buf += m.t; cut(false); pump(); }
          if (m.erreur) st.err = m.erreur;
        }
      }
    } catch (e) { st.err = e.message || 'injoignable'; }
    cut(true);
    st.done = true;
    pump();
  })();
}

// Gemini transmet la question : on lui dit de se taire (« Je regarde. » est déjà joué), Claude suit.
function runTools(calls) {
  if (!S || !S.ws || S.ws.readyState !== 1) return;
  const c = calls.find((x) => x.name === 'demander_a_claude');
  if (c) demander((c.args || {}).question);
  S.ws.send(JSON.stringify({ toolResponse: { functionResponses: calls.map((x) => ({ id: x.id, name: x.name, response: { result: 'Transmis à Claude. Ne dis rien.' }, scheduling: 'SILENT' })) } }));
}

function onMessage(raw) {
  if (!S) return;
  let m;
  try { m = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw)); } catch { return; }
  if (m.setupComplete) {
    S.ready = true;
    setState('ecoute', 'Je t’écoute…');
    return;
  }
  if (m.toolCall && m.toolCall.functionCalls) { runTools(m.toolCall.functionCalls); return; }
  const sc = m.serverContent;
  if (!sc) return;
  if (sc.modelTurn) S.busy = true;
  if (sc.interrupted) {
    stopPlayback(); setState('ecoute', 'Je t’écoute…');
    S.lecture = false;
    if (S.claude) { S.claude.parts = []; S.claude.pump = null; S.claude = null; } // Franck a coupé la parole : on arrête de lire Claude
  }
  if (sc.inputTranscription && sc.inputTranscription.text) {
    if (S.asked) { S.asked = false; S.heard = ''; } // nouvelle prise de parole
    S.heard += sc.inputTranscription.text;
    addLine('moi', sc.inputTranscription.text);
  }
  // Gemini n'est entendu que lorsqu'il lit (« Je regarde. » ou la réponse de Claude), jamais quand il répond de lui-même.
  if (S.lecture && sc.outputTranscription && sc.outputTranscription.text) addLine('qg', sc.outputTranscription.text);
  if (S.lecture && sc.modelTurn && sc.modelTurn.parts) {
    for (const p of sc.modelTurn.parts) if (p.inlineData && p.inlineData.data) play(unb64(p.inlineData.data));
  }
  if (sc.turnComplete) {
    closeLine();
    const lisait = S.lecture;
    S.busy = false; S.lecture = false;
    // Gemini a répondu de lui-même au lieu de transmettre (son coupé) : on pose nous-mêmes la question à Claude.
    if (!lisait && !S.asked && S.heard.trim()) demander('');
    if (S.claude && S.claude.pump) S.claude.pump();
  }
}

// Fin de conversation : le serveur en fait un petit résumé dans le Journal (la voix s'en souviendra la prochaine fois).
// Envoyé en arrière-plan (keepalive) : Franck ne l'attend pas, même s'il ferme l'appli.
function memoriser(fil) {
  const lignes = (fil || []).map((l) => ({ qui: l.qui, texte: String(l.texte || '').trim().slice(0, 600) })).filter((l) => l.texte);
  if (!lignes.some((l) => l.qui === 'moi')) return;
  let body = JSON.stringify({ action: 'memoriser', lignes });
  while (body.length > 60000 && lignes.length > 2) { lignes.shift(); body = JSON.stringify({ action: 'memoriser', lignes }); }
  try { fetch('/api/voix', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body }).catch(() => {}); } catch { /* rien */ }
}

export function voiceActive() { return !!S; }

// Démarre la conversation. Doit être appelée directement depuis le geste (appui sur le gros micro).
// onFail(raison) : appelée si la voix ne peut pas démarrer (on repasse alors par l'appli Claude).
export function startVoice({ onFail, onChange } = {}) {
  if (S) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC || !navigator.mediaDevices || !window.WebSocket) { onFail && onFail('navigateur'); return; }
  // créés pendant le geste : obligatoire sur iPhone pour avoir le son
  let out;
  try { out = new AC({ sampleRate: 24000 }); } catch { out = new AC(); }
  const inp = new AC();
  out.resume(); inp.resume();
  S = { out, inp, playing: [], playAt: 0, ready: false, onChange, fil: [], heard: '', asked: false, lecture: false, tts: voixAppareil(), muet: false };
  // iPhone : la voix de l'appareil doit être « débloquée » pendant l'appui sur le micro
  if (S.tts) { try { const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); } catch { S.tts = null; } }
  ui();
  setState('connexion', 'Connexion…');
  const fail = (why) => { stopVoice(); onFail && onFail(why); };

  const micP = getMic();
  const tokP = fetch('/api/voix', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'token' }) })
    .then((r) => r.json().then((d) => { if (!r.ok || !d.token) throw new Error(d.message || 'jeton'); return d; }));

  Promise.all([micP, tokP]).then(async ([stream, cfg]) => {
    if (!S) { releaseMic(); return; }
    S.stream = stream;
    S.pont = cfg.pont || null;
    // réchauffe la connexion au pont pendant que Franck parle (gagne les poignées de main réseau)
    if (S.pont) fetch(S.pont.url + '/sante', { headers: { 'x-pont-passe': S.pont.passe } }).catch(() => { S && (S.pont = null); });
    loadClip();
    const url = URL.createObjectURL(new Blob([CAPTURE], { type: 'application/javascript' }));
    await inp.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    if (!S) return;
    const ws = new WebSocket(WS + encodeURIComponent(cfg.token));
    ws.binaryType = 'arraybuffer';
    S.ws = ws;
    ws.onopen = () => {
      ws.send(JSON.stringify({
        setup: {
          model: cfg.model,
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: { languageCode: 'fr-FR', voiceConfig: { prebuiltVoiceConfig: { voiceName: cfg.voice || 'Charon' } } }
          },
          systemInstruction: { parts: [{ text: cfg.instructions }] },
          tools: [{ functionDeclarations: cfg.tools }],
          // fin de phrase détectée plus vite (500 ms de silence)
          realtimeInputConfig: { automaticActivityDetection: { endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH', silenceDurationMs: 500 } },
          inputAudioTranscription: {},
          outputAudioTranscription: {}
        }
      }));
      const src = inp.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(inp, 'cap', { processorOptions: { rate: inp.sampleRate } });
      node.port.onmessage = (e) => {
        if (S && S.ready && !S.muet && ws.readyState === 1) ws.send(JSON.stringify({ realtimeInput: { audio: { data: b64(e.data), mimeType: 'audio/pcm;rate=16000' } } }));
      };
      src.connect(node);
      S.node = node; S.src = src;
    };
    ws.onmessage = (e) => onMessage(e.data);
    ws.onerror = () => {};
    ws.onclose = (e) => {
      if (!S) return;
      if (!S.ready) { console.warn('Voix : connexion refusée', e.code, e.reason); fail('connexion'); return; }
      setState('fin', e.code === 1000 ? 'Conversation terminée' : 'Coupé : ' + (e.reason || 'réseau'));
      setTimeout(() => stopVoice(), 1500);
    };
  }).catch((e) => { console.warn('Voix :', e && e.message); fail(e && e.name === 'NotAllowedError' ? 'micro' : 'connexion'); });
}

export function stopVoice() {
  if (!S) return;
  const s = S;
  S = null;
  try { s.ws && s.ws.close(1000); } catch { /* rien */ }
  try { s.src && s.src.disconnect(); } catch { /* rien */ }
  releaseMic();
  for (const src of s.playing) { try { src.stop(); } catch { /* rien */ } }
  if (s.tts) { try { speechSynthesis.cancel(); } catch { /* rien */ } }
  try { s.inp.close(); s.out.close(); } catch { /* rien */ }
  memoriser(s.fil);
  const el = document.getElementById('voix');
  if (el) el.remove();
  if (typeof s.onChange === 'function') s.onChange();
}
