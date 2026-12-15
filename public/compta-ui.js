// Écran Compta v4 (09/12/2026, maquettes validées par Franck, D47) : petites briques d'affichage communes aux 5 onglets.
// Pures (testées sans navigateur). Montants reçus en euros (comme etat_lmnp / etat_gestion), affichés tels quels.
(function (racine) {
  const P = {"home": "<path d=\"M3 11l9-7 9 7v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z\"/>", "bank": "<path d=\"M3 10l9-6 9 6M5 10v8M9 10v8M15 10v8M19 10v8M3 20h18\"/>", "doc": "<path d=\"M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z\"/><path d=\"M14 3v5h5\"/>", "cal": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"16\" rx=\"2\"/><path d=\"M3 10h18M8 3v4M16 3v4\"/>", "chart": "<path d=\"M4 20V10M10 20V4M16 20v-7M22 20H2\"/>", "cam": "<path d=\"M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z\"/><circle cx=\"12\" cy=\"13.5\" r=\"3.5\"/>", "up": "<path d=\"M12 16V4M7 9l5-5 5 5M4 20h16\"/>", "mail": "<rect x=\"3\" y=\"5\" width=\"18\" height=\"14\" rx=\"2\"/><path d=\"M3 7l9 6 9-6\"/>", "search": "<circle cx=\"11\" cy=\"11\" r=\"7\"/><path d=\"M20 20l-3.5-3.5\"/>", "dl": "<path d=\"M12 4v12M7 11l5 5 5-5M4 20h16\"/>", "tag": "<path d=\"M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z\"/><circle cx=\"8\" cy=\"8\" r=\"1.5\"/>", "box": "<path d=\"M3 7l9-4 9 4v10l-9 4-9-4z\"/><path d=\"M3 7l9 4 9-4M12 11v10\"/>", "down": "<path d=\"M6 9l6 6 6-6\"/>"};
  const GEAR = "<svg width=\"20\" height=\"20\" viewBox=\"0 0 24 24\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" stroke-linecap=\"round\" stroke-linejoin=\"round\"><circle cx=\"12\" cy=\"12\" r=\"3\"/><path d=\"M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z\"/></svg>";
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (n) => (n == null || isNaN(Number(n)) ? '—' : Number(n).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/\u202f/g, ' ') + ' €');
  const ic = (k, sz = 16, sw = 2) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round">${P[k] || ''}</svg>`;
  const CH = '<svg style="margin-left:auto;flex:none" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#B9BDC6" stroke-width="2.2" stroke-linecap="round"><path d="M9 6l6 6-6 6"/></svg>';
  const row = (bg, fg, k, t, s, attrs = '') => `<div class="row"${attrs}><span class="ti" style="background:${bg};color:${fg}">${ic(k)}</span><div><div class="t">${t}</div><div class="s">${s}</div></div>${/data-(onglet|action|ent|lien|pap-voir)/.test(attrs) ? CH : ''}</div>`; // chevron seulement si la ligne mène quelque part
  const H = (t, a = '') => `<div class="h"><span>${t}</span><small style="font-size:13px;font-weight:600;color:#4B5563">${a}</small></div>`;
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const dateFr = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
  const jm = (d) => (d ? `${String(d).slice(8, 10)}/${String(d).slice(5, 7)}` : '');
  const somme = (l) => (l || []).reduce((a, x) => a + (Number(x.montant) || 0), 0);
  const COUL = { vert: ['#E6F4EE', '#2E9E62'], rouge: ['#FDECEA', '#B3442B'], ambre: ['#FFF4E0', '#9A6212'], bleu: ['#EAF1FD', '#2463CF'], violet: ['#F1ECFB', '#6D5BD0'], gris: ['#EEF0F3', '#3B3F47'] };
  const TABS = [['home', 'Accueil'], ['chart', 'Résultats'], ['doc', 'Papiers'], ['cal', 'Agenda'], ['box', 'Bilan comptable']]; // D60 : Comptes retiré, Résultats en 2e (Franck, 09/12)
  const tabs = (on) => '<div class="tabs">' + TABS.map(([k, t], i) => `<div class="${i === on ? 'on' : ''}" data-onglet="${i}">${ic(k, 22, 1.8)}${t}</div>`).join('') + '</div>';
  const stat = (a) => `<div class="card"><div class="stat5" style="grid-template-columns:repeat(${a.length},1fr)">` + a.map(([n, l, c]) => `<div><b style="color:${c}">${esc(n)}</b><span>${esc(l)}</span></div>`).join('') + '</div></div>';
  const pills = () => `<div class="pills pills-bas" style="margin-top:16px"><span class="pill dark" data-action="deposer">${ic('up', 14)}Ajouter un papier</span><span class="pill" data-action="scanner">${ic('cam', 14)}Scanner</span></div>`;
  // ——— Messages (règle C2 de Franck, 09/12/2026, lot D66) : une puce par point, 10 mots au plus, l'action à faire ;
  // numéros, fichiers, sources dans un détail replié ; mois qui se suivent regroupés (« février à novembre »).
  // Utilisé par l'écran ET par le serveur (api/_compta_cashflow.js l'importe) : une seule façon d'écrire les mois.
  const MOIS_LONG = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
  /** Mois « AAAA-MM » (ou nombres 1-12 avec an) regroupés : ['2026-02', …, '2026-11'] → « février à novembre » ;
   * trous dits (« janvier, mars à mai ») ; plusieurs années : l'année suit chaque mois (« décembre 2025 à janvier 2026 »). */
  function indexMois(liste, an) {
    return [...new Set((Array.isArray(liste) ? liste : []).map((m) => {
      if (typeof m === 'number' && an) return Number(an) * 12 + m - 1;
      const r = /^(\d{4})-(\d{2})/.exec(String(m || ''));
      return r && Number(r[2]) >= 1 && Number(r[2]) <= 12 ? Number(r[1]) * 12 + Number(r[2]) - 1 : null;
    }).filter((x) => x != null))].sort((a, b) => a - b);
  }
  function plagesMois(idx) {
    const plages = [];
    for (const i of idx) { const d = plages[plages.length - 1]; if (d && i === d[1] + 1) d[1] = i; else plages.push([i, i]); }
    return plages;
  }
  // Relecture du lot D66 (F2) : deux mois qui se suivent = « octobre à novembre » (comme une suite plus longue).
  function moisGroupes(liste, an) {
    const idx = indexMois(liste, an);
    if (!idx.length) return '';
    const plusieursAns = Math.floor(idx[0] / 12) !== Math.floor(idx[idx.length - 1] / 12);
    const nom = (i) => MOIS_LONG[i % 12] + (plusieursAns ? ` ${Math.floor(i / 12)}` : '');
    const bouts = plagesMois(idx).map(([a, b]) => (a === b ? nom(a) : `${nom(a)} à ${nom(b)}`));
    return bouts.length > 1 ? `${bouts.slice(0, -1).join(', ')} et ${bouts[bouts.length - 1]}` : bouts[0];
  }
  /** Nombre de groupes de mois (plages qui se suivent) et de mois distincts d'une liste. */
  const groupesMois = (liste, an) => { const idx = indexMois(liste, an); return { groupes: plagesMois(idx).length, mois: idx.length }; };
  /** « de » + mots, élidé devant une voyelle (« d’avril », « d’octobre à novembre », « de 5 mois »). */
  const de = (t) => (/^[aeiouyàâéèêîôûh]/i.test(String(t || '')) ? `d’${t}` : `de ${t}`);
  /** Nombre de mots d'un message (le « : » seul ne compte pas). */
  const mots = (t) => String(t || '').split(/\s+/).filter((w) => w && !/^[:;·,–—-]$/.test(w)).length;
  /** Une puce : texte court, détail (numéros, fichiers, sources) replié dessous. item = texte ou { texte, detail }. */
  function puce(item) {
    const t = typeof item === 'string' ? item : (item && item.texte) || '';
    const det = item && typeof item === 'object' && item.detail ? `<details class="cf-det"><summary>détail</summary><div class="s">${esc(item.detail)}</div></details>` : '';
    return `<li>${esc(t)}${det}${boutonsPoint(item)}</li>`;
  }
  /** D216 (Franck, 15/12/2026 : l'appli se règle sans passer par Claude) : boutons d'un point (actions) ou sa règle automatique (auto).
   * lien = ouvre une page ; action = bouton existant de la page (data-action, ex. deposer) ; regle = note le point réglé (2 clics). */
  function boutonsPoint(item) {
    if (!item || typeof item !== 'object') return '';
    const A = Array.isArray(item.actions) ? item.actions : [];
    const pill = 'class="pill" style="padding:4px 10px;font-size:12.5px;cursor:pointer;margin:4px 6px 0 0;display:inline-flex"';
    const b = A.map((a) => (a && a.lien ? `<a ${pill} href="${esc(a.lien)}" target="_blank" rel="noopener">${esc(a.libelle)}</a>`
      : a && a.action ? `<span ${pill} data-action="${esc(a.action)}">${esc(a.libelle)}</span>`
        : a && a.regle ? `<span ${pill} data-pt="${esc(JSON.stringify(a.regle))}">${esc(a.libelle)}</span>` : '')).join('');
    const auto = item.auto ? `<div class="s">Se règle seul : ${esc(item.auto)}</div>` : '';
    return b || auto ? `<div class="pt-act">${auto}${b}<div class="s pt-err" style="color:#B3442B"></div></div>` : '';
  }
  /** Liste de puces (doublons texte + détail retirés) ; '' si vide. */
  function puces(items, cls = '') {
    const vus = new Set(), L = [];
    // relecture du lot D66 (F3) : doublon = même texte ET même détail (deux biens au même texte court gardent chacun leur détail)
    for (const x of Array.isArray(items) ? items : []) { const t = typeof x === 'string' ? x : x && x.texte; if (!t) continue; const k = `${t}\u0000${typeof x === 'object' && x.detail ? x.detail : ''}`; if (vus.has(k)) continue; vus.add(k); L.push(x); }
    return L.length ? `<ul class="puces${cls ? ' ' + cls : ''}">${L.map(puce).join('')}</ul>` : '';
  }
  /** D79 (Franck 09/12 18 h 39 : « incomplet » écrit partout, pas montrable) : ce qui reste à compléter, discret et replié :
   * « N point(s) à compléter » ; la liste (une puce par point, détail replié) s'ouvre au toucher. '' si rien. */
  function aCompleter(items) {
    const h = puces(items);
    if (!h) return '';
    const n = (h.match(/<li>/g) || []).length;
    return `<details class="cf-afaire"><summary class="s">${n} point${n > 1 ? 's' : ''} à vérifier</summary>${h}</details>`;
  }
  /** D79 : petite pastille grise « provisoire » à côté d'un chiffre pas encore définitif (au lieu d'un gros « incomplet »). */
  const provisoire = () => '<span class="tagg" style="margin-left:8px;font-size:12px;color:#4B5563;background:#F3F4F6;vertical-align:middle">provisoire</span>';
  const ui = { P, GEAR, esc, eur, ic, CH, row, H, MOIS, MOIS_LONG, dateFr, jm, somme, COUL, TABS, tabs, stat, pills, moisGroupes, groupesMois, de, mots, puce, puces, aCompleter, provisoire, boutonsPoint };
  racine.ComptaUI = ui;
  // D216 : clic sur un bouton « réglé » : 1er clic = « Confirmer », 2e clic = envoi (route /api/home?op=point-regle), puis point grisé
  if (typeof document !== 'undefined' && !racine._ptBranche) {
    racine._ptBranche = true;
    document.addEventListener('click', async (ev) => {
      const t = /** @type {any} */ (ev.target), b = t && t.closest ? t.closest('[data-pt]') : null;
      if (!b || b.dataset.ptEnCours) return;
      const err = b.parentElement && b.parentElement.querySelector('.pt-err');
      if (b.dataset.ptEtat !== 'confirmer') { b.dataset.ptTexte = b.textContent; b.dataset.ptEtat = 'confirmer'; b.textContent = `Confirmer : ${b.dataset.ptTexte}`; b.style.background = '#1A1C21'; b.style.color = '#fff'; return; }
      let r0 = null; try { r0 = JSON.parse(b.getAttribute('data-pt') || 'null'); } catch { r0 = null; }
      if (!r0 || !Array.isArray(r0.empreintes) || !r0.empreintes.length) return;
      b.dataset.ptEnCours = '1'; b.textContent = 'Envoi…';
      try {
        const an = Number(String(r0.empreintes[0]).split('|')[2].slice(0, 4));
        const r = await fetch('/api/home?op=point-regle', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ent: 'lmnp', an, empreintes: r0.empreintes, sujet: r0.sujet, decision: r0.decision }) });
        const j = await r.json().catch(() => ({}));
        if (r.status === 401) throw new Error('reconnecte-toi (mot de passe Mon QG), puis réessaie');
        if (!r.ok || j.erreur) throw new Error(j.erreur || j.message || `erreur ${r.status}`);
        const li = b.closest('li'); if (li) { li.style.opacity = '0.55'; li.insertAdjacentHTML('beforeend', '<div class="s" style="color:#15803D">Noté : le chiffre se met à jour au prochain calcul.</div>'); }
        b.parentElement && b.parentElement.querySelectorAll('[data-pt]').forEach((x) => x.remove());
      } catch (e) {
        delete b.dataset.ptEnCours; b.dataset.ptEtat = ''; b.textContent = b.dataset.ptTexte || b.textContent; b.style.background = ''; b.style.color = '';
        if (err) err.textContent = `Rien n’est enregistré : ${String((e && e.message) || e)}.`;
      }
    });
  }
  racine.ComptaVues = racine.ComptaVues || {};
  if (typeof module !== 'undefined') module.exports = ui;
})(typeof window !== 'undefined' ? window : globalThis);
