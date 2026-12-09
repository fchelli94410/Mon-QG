// Écran Compta v4 (09/12/2026, 21 maquettes validées par Franck, D47) : une page par entité (Location meublée, sociétés, perso),
// 5 onglets Accueil · Comptes · Papiers · Agenda · Bilan. Les données sont celles des outils etat_lmnp / etat_gestion
// (/api/compta-etat), affichées sans rien calculer d'autre que des nombres de lignes et des sommes de lignes lues.
// Liste des entités lue sur le serveur (réglages), jamais écrite ici.
(function (racine) {
  const ui = racine.ComptaUI;
  const VUES = ['accueil', 'comptes', 'papiers', 'agenda', 'bilan'];
  const SOUS = ['Année ', 'Comptes ', 'Papiers ', 'À faire et échéances', 'Bilan '];
  const COULEURS = ['#2463CF', '#6D5BD0', '#C2410C', '#2E9E62', '#0F766E', '#9A6212'];
  const initiales = (nom) => String(nom || '?').split(/\s+/).filter(Boolean).map((m) => m[0]).join('').slice(0, 3).toUpperCase();

  /** Page complète (pure, testée) : entites = [{id, nom}], ent = id choisi, onglet = 0..4, d = état reçu (ou null pendant le chargement). */
  function page(entites, ent, onglet, d, an, menu) {
    const i = Math.max(0, entites.findIndex((e) => e.id === ent));
    const e = entites[i] || { id: ent, nom: ent };
    const coul = COULEURS[i % COULEURS.length];
    const sous = onglet === 3 ? SOUS[3] : SOUS[onglet] + an + (onglet === 0 ? ' ▾' : '');
    const haut = `<div class="top"><div class="sel" data-action="menu"><span class="av" style="background:${coul}${initiales(e.nom).length > 2 ? ';font-size:11px' : ''}">${ui.esc(initiales(e.nom))}</span><span class="nm">${ui.esc(e.nom)}<small>${ui.esc(sous)}</small></span>${ui.ic('down', 11, 2.8)}</div><a class="ico" href="/" aria-label="Accueil Mon QG" title="Accueil Mon QG">${ui.GEAR}</a></div>`;
    const liste = menu ? `<div class="card menu-ent">${entites.map((x, k) => ui.row(COULEURS[k % COULEURS.length] + '1A', COULEURS[k % COULEURS.length], 'home', ui.esc(x.nom), x.id === ent ? 'ouverte' : 'ouvrir', ` data-ent="${ui.esc(x.id)}"`)).join('')}</div>` : '';
    let corps;
    if (!d) corps = '<p class="charge">Lecture des relevés et des papiers…</p>';
    else if (d.erreur) corps = `<p class="err">Écran indisponible : ${ui.esc(d.erreur)}</p>`;
    else {
      const vue = racine.ComptaVues && racine.ComptaVues[VUES[onglet]];
      try { corps = vue ? vue(e, d, ui) : '<p class="charge">Écran en préparation.</p>'; } catch (err) { corps = `<p class="err">Écran indisponible : ${ui.esc(err.message)}</p>`; }
    }
    return `<div class="tel">${haut}${liste}<div class="main">${corps}</div>${ui.tabs(onglet)}</div>`;
  }

  racine.ComptaPage = page;
  if (typeof module !== 'undefined') module.exports = { page, initiales };
  if (typeof document === 'undefined') return;

  const app = document.getElementById('app');
  const q = new URLSearchParams(location.search);
  let entites = [], ent = q.get('e') || 'lmnp', onglet = Math.min(4, Math.max(0, Number(q.get('o')) || 0)), menu = false;
  const an = Number(q.get('an')) || new Date().getFullYear();
  const cache = {};
  const montrer = () => { app.innerHTML = page(entites, ent, onglet, cache[ent] || null, an, menu); };
  const url = () => history.replaceState(null, '', `?e=${encodeURIComponent(ent)}&o=${onglet}${q.get('an') ? '&an=' + an : ''}`);

  function connexion(msg) {
    app.innerHTML = `<div class="tel"><div class="main"><form class="card pad"><div class="t">Mon QG · Compta</div><p class="s">${ui.esc(msg || 'Mot de passe')}</p><input type="password" autocomplete="current-password" style="width:100%;margin:10px 0;padding:10px;border-radius:10px;border:1px solid #E1E3E7;font:inherit"><button class="pill dark" type="submit">Entrer</button></form></div></div>`;
    const f = app.querySelector('form');
    f.onsubmit = async (ev) => {
      ev.preventDefault();
      const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: f.querySelector('input').value }) });
      if (r.ok) demarrer(); else connexion('Mot de passe incorrect.');
    };
  }
  async function lire(s) {
    if (cache[s]) return;
    montrer();
    const r = await fetch(`/api/compta-etat?s=${encodeURIComponent(s)}${q.get('an') ? '&an=' + an : ''}`, { credentials: 'same-origin' });
    if (r.status === 401) { connexion(); throw new Error('connexion'); }
    const j = await r.json().catch(() => ({ erreur: `Erreur ${r.status}` }));
    cache[s] = r.ok ? j : { erreur: j.erreur || j.message || `Erreur ${r.status}` };
  }
  async function demarrer() {
    try {
      const r = await fetch('/api/compta-etat?s=liste', { credentials: 'same-origin' });
      if (r.status === 401) return connexion();
      entites = (await r.json()).entites || [];
      if (!entites.some((x) => x.id === ent)) ent = entites[0] ? entites[0].id : 'lmnp';
      await lire(ent); montrer();
    } catch (e) { if (e.message !== 'connexion') app.innerHTML = `<p class="err">Écran indisponible : ${ui.esc(e.message)}</p>`; }
  }
  app.addEventListener('click', async (ev) => {
    const t = /** @type {HTMLElement} */ (ev.target);
    const lp = t.closest('a[href="/pieces"]'); // lien sans entité (ancien) : complété au clic
    if (lp) { ev.preventDefault(); location.href = `/pieces?domaine=${encodeURIComponent(ent)}`; return; }
    const o = t.closest('[data-onglet]'), m = t.closest('[data-action="menu"]'), x = t.closest('[data-ent]'), a = t.closest('[data-action]');
    if (o) { onglet = Number(o.getAttribute('data-onglet')); menu = false; url(); montrer(); window.scrollTo(0, 0); return; }
    if (m) { menu = !menu; montrer(); return; }
    if (x) { ent = x.getAttribute('data-ent') || ent; menu = false; onglet = 0; url(); try { await lire(ent); } catch { return; } montrer(); return; }
    if (a) {
      const act = a.getAttribute('data-action');
      if (act === 'deposer' || act === 'scanner') location.href = '/'; // dépôt existant : bouton « + » de l'accueil (photo, fichier)
      else if (act === 'pieces') location.href = `/pieces?domaine=${encodeURIComponent(ent)}`; // pièces de l'entité ouverte (sinon /pieces montre la location meublée)
      else if (act === 'ancien') location.href = ent === 'lmnp' ? '/lmnp' : ent === 'perso' ? '/perso' : `/gestion?s=${encodeURIComponent(ent)}`;
    }
  });
  demarrer();
})(typeof window !== 'undefined' ? window : globalThis);
