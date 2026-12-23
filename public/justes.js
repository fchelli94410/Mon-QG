// Lot e48-1 (23/12/2026, fiche docs/lancements/LOT-e48-1.json) : page /justes, en lecture seule. « X justes sur Y » de la liasse
// d'une entité pour une année, une ligne par case ; un clic ouvre la case (statut du calcul, raison, montants). Tout vient de
// /api/compta-etat?vue=justes (api/_compta_justes.js) : rien n'est calculé ici, sauf des nombres de lignes affichées.
// La preuve banque + pièce de chaque case vient au lot e48-2. L'écran /compta (maquettes validées) n'est pas touché.
(function (racine) {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ATTENTE = 20000;
  const FILTRES = [['tout', 'Toutes'], ['juste', 'Justes'], ['a-prouver', 'À prouver']];
  const eur = (v) => (Number.isFinite(v) ? `${new Intl.NumberFormat('fr-FR').format(v)} €` : '—');

  /** Choix de l'entité et de l'année (pure) @param {any[]} entites @param {string} ent @param {number} an */
  function choix(entites, ent, an) {
    const e = entites.find((x) => x.id === ent) || entites[0] || { annees: [] };
    return `<div class="j-choix"><label>Entité <select data-action="ent">${entites.map((x) => `<option value="${esc(x.id)}"${x.id === e.id ? ' selected' : ''}>${esc(x.nom)}</option>`).join('')}</select></label>`
      + `<label>Année <select data-action="an">${(e.annees || []).map((a) => `<option value="${esc(a.an)}"${Number(a.an) === Number(an) ? ' selected' : ''}>${esc(a.an)}</option>`).join('')}</select></label></div>`;
  }

  /** Corps de la page pour une réponse de vue=justes (pure, testée) @param {any} d @param {string} filtre @param {string | null} ouverte */
  function corps(d, filtre, ouverte) {
    if (!d) return '<p class="charge">Lecture de la liasse…</p>';
    if (d.muet) return `<p class="err">Serveur muet depuis 20 s.</p><button type="button" class="j-reessai" data-action="reessayer">Réessayer</button>`;
    if (d.erreur) return `<p class="err">Écran indisponible : ${esc(d.erreur)}</p><button type="button" class="j-reessai" data-action="reessayer">Réessayer</button>`;
    if (d.sans_liasse) return `<p class="j-sous">${esc(d.note)}</p>`;
    if (d.absente) return `<p class="j-sous">${esc(d.note)}</p>`;
    if (!Array.isArray(d.cases) || !Number.isInteger(d.justes) || !Number.isInteger(d.total)) return '<p class="err">Écran indisponible : réponse illisible</p><button type="button" class="j-reessai" data-action="reessayer">Réessayer</button>';
    const tete = `<p class="j-tete">${d.justes} juste${d.justes > 1 ? 's' : ''} sur ${d.total}${d.a_jour ? '' : ' · périmé'}</p>`
      + `<p class="j-sous">${d.dont_zero ? `dont ${d.dont_zero} à 0 € · ` : ''}« juste » = statut du dernier calcul de la liasse ; preuve banque et pièce de chaque case : prochain lot</p>`
      + (d.a_jour ? '' : `<p class="j-perime">Calcul périmé (${d.justes_calcul} juste${d.justes_calcul > 1 ? 's' : ''} au dernier calcul, aucune montrée juste) : ${esc((d.raisons_perime || []).join(' ; '))}</p>`)
      + (Array.isArray(d.causes_globales) && d.causes_globales.length ? `<p class="j-perime">Causes communes à toutes les cases : ${esc(d.causes_globales.join(' ; '))}</p>` : '');
    const n = { tout: d.cases.length, juste: d.cases.filter((c) => c.etat === 'juste').length, 'a-prouver': d.cases.filter((c) => c.etat !== 'juste').length };
    const boutons = `<div class="j-filtre">${FILTRES.map(([k, t]) => `<button type="button" data-filtre="${k}" aria-pressed="${k === filtre}">${t} (${n[k]})</button>`).join('')}</div>`;
    const vues = d.cases.filter((c) => filtre === 'tout' || (filtre === 'juste' ? c.etat === 'juste' : c.etat !== 'juste'));
    const ligne = (c) => {
      const ok = c.etat === 'juste', ouv = c.case === ouverte;
      const det = ouv ? `<dl class="j-det" data-det="${esc(c.case)}"><dt>Statut du calcul</dt><dd>${esc(c.statut_calcul || 'aucun')}</dd>`
        + `<dt>Montant de l'appli</dt><dd>${eur(c.appli)}</dd><dt>Montant du cabinet (à comparer seulement)</dt><dd>${eur(c.cabinet)}</dd>`
        + (c.raison ? `<dt>Pourquoi à prouver</dt><dd>${esc(c.raison)}</dd>` : '')
        + '<dt>Ligne de banque et pièce</dt><dd>pas encore reliées à la case (prochain lot)</dd></dl>' : '';
      return `<div class="row" style="display:block;padding:0"><button type="button" class="j-case row" data-case="${esc(c.case)}" aria-expanded="${ouv}"><span class="j-id">${esc(c.case)}</span>`
        + `<span class="j-lib">${esc(c.libelle || '')}</span><span class="j-b ${ok ? 'j-ok' : 'j-ap'}">${ok ? 'juste' : 'à prouver'}</span></button>${det}</div>`;
    };
    return tete + boutons + `<div class="card">${vues.map(ligne).join('') || '<p class="j-sous" style="padding:14px">Aucune case.</p>'}</div>`;
  }

  racine.Justes = { corps, choix };
  if (typeof document === 'undefined') return;

  const u = new URL(location.href);
  let entites = [], ent = u.searchParams.get('e') || '', an = Number(u.searchParams.get('an')) || 0, d = null, filtre = 'tout', ouverte = null, tour = 0;
  const app = document.getElementById('app');
  const montrer = () => { app.innerHTML = `<div class="j-main"><h1 style="font-size:20px;margin:0">Cases justes de la liasse</h1>${choix(entites, ent, an)}${corps(d, filtre, ouverte)}</div>`; };
  async function lire(url) {
    const c = new AbortController(), t = setTimeout(() => c.abort(), ATTENTE);
    try { const r = await fetch(url, { credentials: 'same-origin', signal: c.signal }); const j = await r.json().catch(() => null);
      if (r.status === 401) return { erreur: 'connexion demandée : ouvrir /compta pour se connecter' };
      return r.ok && j ? j : { erreur: (j && (j.erreur || j.message)) || `Erreur ${r.status}` };
    } catch (e) { return e && e.name === 'AbortError' ? { muet: true } : { erreur: 'réseau indisponible' }; } finally { clearTimeout(t); }
  }
  async function charger() {
    const k = ++tour; d = null; ouverte = null; montrer();
    const r = await lire(`/api/compta-etat?s=${encodeURIComponent(ent)}&an=${encodeURIComponent(an)}&vue=justes`);
    if (k !== tour) return;
    d = r; montrer();
    history.replaceState(null, '', `/justes?e=${encodeURIComponent(ent)}&an=${encodeURIComponent(an)}`);
  }
  async function debut() {
    const l = await lire('/api/compta-etat?s=liste');
    if (!l || !Array.isArray(l.entites)) { d = l && (l.erreur || l.muet) ? l : { erreur: 'liste des entités illisible' }; montrer(); return; }
    entites = l.entites;
    const e = entites.find((x) => x.id === ent) || entites[0];
    ent = e.id; if (!(e.annees || []).some((a) => Number(a.an) === an)) an = Number(((e.annees || [])[1] || (e.annees || [])[0] || {}).an) || 0;
    charger();
  }
  app.addEventListener('change', (ev) => {
    const t = ev.target;
    if (t.dataset.action === 'ent') { ent = t.value; const e = entites.find((x) => x.id === ent); if (e && !(e.annees || []).some((a) => Number(a.an) === an)) an = Number(((e.annees || [])[0] || {}).an) || an; charger(); }
    if (t.dataset.action === 'an') { an = Number(t.value); charger(); }
  });
  app.addEventListener('click', (ev) => {
    const b = ev.target.closest('[data-filtre],[data-case],[data-action="reessayer"]');
    if (!b) return;
    if (b.dataset.filtre) { filtre = b.dataset.filtre; montrer(); }
    else if (b.dataset.case) { ouverte = ouverte === b.dataset.case ? null : b.dataset.case; montrer(); }
    else if (entites.length) charger(); else debut();
  });
  debut();
})(typeof window !== 'undefined' ? window : globalThis);
