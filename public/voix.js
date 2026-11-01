// Voix directe dans Mon QG : on parle normalement, la réponse revient à voix haute, sans quitter l'appli.
// Moteur : Gemini Live (Google, offre gratuite). Les actions (tâches, projets, journal, relances)
// passent par /api/voix, qui réutilise exactement celles du connecteur Claude.
const WS = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=';

let S = null; // session en cours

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
    <button class="vx-orb" type="button" aria-label="Couper la parole"><span></span></button>
    <p class="vx-state">Connexion…</p>
    <div class="vx-log" aria-live="polite"></div>
    <div class="vx-row">
      <button class="vx-end" type="button">Terminer</button>
    </div>
  </div>`;
  document.body.appendChild(el);
  el.querySelector('.vx-end').addEventListener('click', () => stopVoice());
  el.querySelector('.vx-orb').addEventListener('click', () => S && stopPlayback());
  if (!document.getElementById('voix-css')) {
    const st = document.createElement('style');
    st.id = 'voix-css';
    st.textContent = `#voix{position:fixed;inset:0;z-index:999;background:color-mix(in srgb,var(--bg) 92%,transparent);backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px);display:flex;align-items:center;justify-content:center;padding:24px 16px calc(24px + env(safe-area-inset-bottom))}
#voix .vx-box{width:100%;max-width:440px;display:flex;flex-direction:column;align-items:center;gap:18px}
#voix .vx-orb{width:150px;height:150px;border-radius:50%;border:0;background:var(--accent);box-shadow:0 0 0 0 var(--accent-soft);cursor:pointer;display:grid;place-items:center;transition:transform .2s}
#voix .vx-orb span{width:46px;height:46px;border-radius:50%;background:#fff;opacity:.9}
#voix[data-s=ecoute] .vx-orb{animation:vxp 1.6s ease-in-out infinite}
#voix[data-s=parle] .vx-orb{animation:vxt .5s ease-in-out infinite alternate}
#voix[data-s=reflechit] .vx-orb{opacity:.6}
@keyframes vxp{0%{box-shadow:0 0 0 0 var(--accent-soft)}70%{box-shadow:0 0 0 28px transparent}100%{box-shadow:0 0 0 0 transparent}}
@keyframes vxt{from{transform:scale(1)}to{transform:scale(1.07)}}
#voix .vx-state{margin:0;font-weight:800;font-size:20px;color:var(--text)}
#voix .vx-log{width:100%;max-height:34vh;overflow:auto;display:flex;flex-direction:column;gap:8px;font-size:15px;line-height:1.4}
#voix .vx-log p{margin:0;padding:10px 12px;border-radius:14px;background:var(--card);color:var(--text)}
#voix .vx-log p.moi{align-self:flex-end;background:var(--accent-soft)}
#voix .vx-row{display:flex;gap:10px}
#voix .vx-end{border:0;border-radius:999px;padding:14px 28px;font:inherit;font-weight:800;font-size:16px;background:var(--text);color:var(--bg);cursor:pointer}
@media (prefers-reduced-motion:reduce){#voix .vx-orb{animation:none!important}}`;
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
    while (log.children.length > 6) log.firstElementChild.remove();
  }
  last.textContent += text;
  log.scrollTop = log.scrollHeight;
}
function closeLine() { const last = document.querySelector('#voix .vx-log p:last-child'); if (last) last.dataset.done = '1'; }

function stopPlayback() {
  if (!S) return;
  for (const src of S.playing) { try { src.stop(); } catch { /* déjà fini */ } }
  S.playing = [];
  S.playAt = 0;
}

function play(buf) {
  const ctx = S.out;
  const pcm = new Int16Array(buf);
  const ab = ctx.createBuffer(1, pcm.length, 24000);
  const ch = ab.getChannelData(0);
  for (let i = 0; i < pcm.length; i++) ch[i] = pcm[i] / 32768;
  const src = ctx.createBufferSource();
  src.buffer = ab;
  src.connect(ctx.destination);
  const at = Math.max(ctx.currentTime + 0.03, S.playAt || 0);
  src.start(at);
  S.playAt = at + ab.duration;
  S.playing.push(src);
  src.onended = () => {
    if (!S) return;
    S.playing = S.playing.filter((x) => x !== src);
    if (!S.playing.length && S.ws && S.ws.readyState === 1) setState('ecoute', 'Je t’écoute…');
  };
  setState('parle', 'Je te réponds…');
}

async function runTools(calls) {
  setState('reflechit', 'Je regarde…');
  const responses = await Promise.all(calls.map(async (fc) => {
    let response;
    try {
      const r = await fetch('/api/voix', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'outil', name: fc.name, args: fc.args || {} }) });
      const d = await r.json();
      response = d.error ? { error: d.message || d.error } : { result: d.result };
    } catch (e) { response = { error: 'Mon QG ne répond pas.' }; }
    return { id: fc.id, name: fc.name, response };
  }));
  if (S && S.ws && S.ws.readyState === 1) S.ws.send(JSON.stringify({ toolResponse: { functionResponses: responses } }));
  if (S && typeof S.onChange === 'function') S.onChange();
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
  if (sc.interrupted) { stopPlayback(); setState('ecoute', 'Je t’écoute…'); }
  if (sc.inputTranscription && sc.inputTranscription.text) addLine('moi', sc.inputTranscription.text);
  if (sc.outputTranscription && sc.outputTranscription.text) addLine('qg', sc.outputTranscription.text);
  if (sc.modelTurn && sc.modelTurn.parts) {
    for (const p of sc.modelTurn.parts) if (p.inlineData && p.inlineData.data) play(unb64(p.inlineData.data));
  }
  if (sc.turnComplete) closeLine();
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
  S = { out, inp, playing: [], playAt: 0, ready: false, onChange };
  ui();
  setState('connexion', 'Connexion…');
  const fail = (why) => { stopVoice(); onFail && onFail(why); };

  const micP = navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const tokP = fetch('/api/voix', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'token' }) })
    .then((r) => r.json().then((d) => { if (!r.ok || !d.token) throw new Error(d.message || 'jeton'); return d; }));

  Promise.all([micP, tokP]).then(async ([stream, cfg]) => {
    if (!S) { stream.getTracks().forEach((t) => t.stop()); return; }
    S.stream = stream;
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
            speechConfig: { languageCode: 'fr-FR', voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } }
          },
          systemInstruction: { parts: [{ text: cfg.instructions }] },
          tools: [{ functionDeclarations: cfg.tools }],
          inputAudioTranscription: {},
          outputAudioTranscription: {}
        }
      }));
      const src = inp.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(inp, 'cap', { processorOptions: { rate: inp.sampleRate } });
      node.port.onmessage = (e) => {
        if (S && S.ready && ws.readyState === 1) ws.send(JSON.stringify({ realtimeInput: { audio: { data: b64(e.data), mimeType: 'audio/pcm;rate=16000' } } }));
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
  try { s.stream && s.stream.getTracks().forEach((t) => t.stop()); } catch { /* rien */ }
  for (const src of s.playing) { try { src.stop(); } catch { /* rien */ } }
  try { s.inp.close(); s.out.close(); } catch { /* rien */ }
  const el = document.getElementById('voix');
  if (el) el.remove();
  if (typeof s.onChange === 'function') s.onChange();
}
