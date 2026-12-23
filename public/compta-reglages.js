/* global QGAttente */
// D135 (14/12/2026, lot R1, REG3-REG5) : écran Réglages (/reglages-compta), maquettes validées par Franck le 14/12 à 16 h 59 :
// 10 rubriques (barre latérale sur ordinateur, liste sur téléphone), Mes comptes et Collecte codées, les 8 autres « bientôt ».
// Lecture seule. Données de /api/compta-etat?s=reglages (api/_compta_reglages.js) et du « À jour » (vue=fraicheur) ; rien n'est
// calculé ici d'autre que des nombres de lignes. Aucune valeur de l'utilisateur écrite ici (T13).
(function (racine) {
  const ui = racine.ComptaUI;
  const esc = ui.esc;
  // Rubriques de la maquette (étude comptes-et-collecte § 10) ; seules « comptes » et « collecte » sont codées (lot R1)
  const RUB = [['profil', 'Profil', 'nom, e-mail, cabinet, dossiers OneDrive'], ['entites', 'Mes entités', 'location meublée, sociétés, perso'],
    ['comptes', 'Mes comptes', 'IBAN, cartes, biens, prêts'], ['collecte', 'Collecte', 'sites, mails, dépôt, OneDrive, relevés'],
    ['notifications', 'Notifications', 'alertes et rappels'], ['securite', 'Sécurité', 'connexion, accès donnés, lecture seule'],
    ['exports', 'Exports et archives', 'FEC, grand livre, pièces par année'], ['couts', 'Abonnements et coûts', 'coût de l’appli chaque mois'],
    ['affichage', 'Affichage', 'taille du texte, contraste'], ['aide', 'Aide', 'mode d’emploi']];
  const CODEES = new Set(['comptes', 'collecte']);
  const COULEURS = ['#2463CF', '#6D5BD0', '#C2410C', '#2E9E62', '#0F766E', '#9A6212']; // mêmes couleurs que /compta (ordre des entités)
  const QUI = { appli: ['l’appli seule', 'ok'], connexion: ['avec toi : tu te connectes', 'sms'], code: ['avec toi : tu tapes le code', 'sms'], transfert: ['toi : tu transfères', 'ok'], toi: ['toi seul', 'ko'], jamais: ['jamais lue', 'ko'], inconnu: ['à vérifier', 'ko'] };

  const hParis = (iso) => { const t = new Date(iso); if (isNaN(t.getTime())) return ''; const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { day: '2-digit', month: '2-digit', hour: 'numeric', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Paris' }).formatToParts(t).map((x) => [x.type, x.value])); return `${p.day}/${p.month} à ${Number(p.hour)} h ${p.minute}`; };
  const jour = (j) => (/^\d{4}-\d{2}-\d{2}$/.test(j || '') ? `${j.slice(8, 10)}/${j.slice(5, 7)}/${j.slice(0, 4)}` : '');

  /** REG5 : dernier passage d'une ligne de collecte, lu dans la fraîcheur (D100) ; null = pas suivi par la fraîcheur. */
  function passage(l, f) {
    // D136 (REG7) : site du robot du PC : dernière date notée par le robot, lue par le serveur
    if (l && l.suivi && l.suivi.date) return { texte: hParis(l.suivi.date) || 'jamais', retard: false };
    if (!l || !l.suivi || !f || !Array.isArray(f.groupes)) return null;
    const toutes = f.groupes.flatMap((g) => g.lignes || []);
    if (l.suivi.robot) {
      const x = toutes.find((y) => y.nom === l.suivi.robot);
      if (!x) return null;
      return { texte: x.quand ? hParis(x.quand) : 'jamais', retard: !!x.retard };
    }
    if (Array.isArray(l.suivi.releves)) {
      const rel = (f.groupes.find((g) => g.titre === 'Relevés bancaires') || { lignes: [] }).lignes.filter((y) => l.suivi.releves.includes(y.nom));
      if (!rel.length) return null;
      const d = rel.map((y) => y.date).filter(Boolean).sort().pop();
      return { texte: d ? `relevé au ${jour(d)}` : 'aucun relevé lu', retard: rel.some((y) => y.retard) };
    }
    return null;
  }

  const pastille = (id, entites) => { const i = entites.findIndex((e) => e.id === id); const e = entites[i]; return `<span class="rg-pa" style="background:${COULEURS[(i < 0 ? 0 : i) % COULEURS.length]}">${esc(e ? e.nom : id)}</span>`; };
  // D136 (REG6) : cartes et IBAN LUS sur le dernier relevé (cartesLues, ibanLu) ; le registre garde sa valeur s'il en a une
  const lues = (c) => (c.cartesLues || []).filter((k) => !c.cartes.some((x) => x.fin === k.fin));
  const cartes = (c) => {
    const a = c.cartes.map((k) => `${esc(k.usage)} ${k.fin ? `•••• ${esc(k.fin)}` : (lues(c).length ? '' : '<span class="rg-gr">•••• à renseigner</span>')}`);
    const b = lues(c).map((k) => `•••• ${esc(k.fin)} <span class="rg-gr">lue sur le relevé</span>`);
    return [...a.filter((x) => x.trim()), ...b].join('<br>') || `<span class="rg-gr">${esc(c.cartesNote || 'à renseigner')}</span>`;
  };
  const ibanDe = (c) => c.iban || (c.ibanLu && c.ibanLu.iban) || null;
  const nbSous = (c) => (c.sousComptes || []).filter((s) => s.iban).length;
  const iban = (c) => (ibanDe(c) ? `•••• ${esc(String(ibanDe(c)).slice(-4))}` : nbSous(c) ? `${nbSous(c)} IBAN lu${nbSous(c) > 1 ? 's' : ''}` : '<span class="rg-gr">à renseigner</span>');
  const ibanFiche = (c) => {
    if (c.iban) return `${esc(c.iban)}${c.ibanAVerifier ? `<br><span class="rg-rouge">à vérifier : ${esc(c.ibanAVerifier)}</span>` : ''}`;
    if (c.ibanLu) return `${esc(c.ibanLu.iban)}<br><span class="rg-gr">lu sur le relevé ${esc(c.ibanLu.releve)}</span>`;
    return `<span class="rg-gr">à renseigner${c.ibanRaison ? ` : ${esc(c.ibanRaison)}` : ''}</span>`;
  };
  const sousIban = (s) => (s.iban ? ` · ${esc(s.iban)} <span class="rg-gr">lu sur ${esc(s.releve)}</span>` : s.raison ? ` <span class="rg-gr">· IBAN à renseigner : ${esc(s.raison)}</span>` : '');
  // prêts regroupés par bien (« 2 prêts Courbevoie »), comme la maquette
  const prets = (c) => { if (!c.prets.length) return '—'; const n = new Map(); for (const p of c.prets) n.set(p.bien, (n.get(p.bien) || 0) + 1); return esc([...n].map(([b, k]) => (k > 1 ? `${k} prêts ${b}` : `prêt ${b}`)).join(', ')); };

  function nav(on) {
    return `<nav class="rg-nav" aria-label="Rubriques des réglages">${RUB.map(([id, t, s]) => (CODEES.has(id)
      ? `<a class="rg-nav-i${id === on ? ' rg-on' : ''}" data-rub="${id}" href="?r=${id}"><span class="rg-t">${t}</span><span class="rg-s">${s}</span></a>`
      : `<span class="rg-nav-i rg-bientot" aria-disabled="true"><span class="rg-t">${t}</span><span class="rg-s">bientôt</span></span>`)).join('')}</nav>`;
  }

  function vueComptes(o) {
    const ents = o.entites || [];
    const liste = (o.comptes || []).filter((c) => !o.filtre || c.entites.includes(o.filtre));
    const filtres = `<div class="rg-filtres" role="group" aria-label="Filtrer par entité"><button type="button" class="rg-f${!o.filtre ? ' rg-on' : ''}" data-filtre="">Tous les comptes</button>${ents.map((e) => `<button type="button" class="rg-f${o.filtre === e.id ? ' rg-on' : ''}" data-filtre="${esc(e.id)}">${esc(e.nom)}</button>`).join('')}</div>`;
    const lignes = liste.map((c) => `<tr class="rg-l" data-fiche="${esc(c.id)}" tabindex="0"><td><b>${esc(c.nom)}</b></td><td>${c.entites.map((e) => pastille(e, ents)).join(' ') || '<span class="rg-gr">—</span>'}</td><td class="rg-gr" data-l="Biens">${esc(c.biens.join(', ') || '—')}</td><td class="rg-nw" data-l="IBAN">${iban(c)}</td><td data-l="Cartes">${cartes(c)}</td><td class="rg-gr" data-l="Prêts">${prets(c)}</td></tr>`).join('');
    // téléphone (maquette reglages-tel-comptes, relecture R1) : une ligne résumée par compte, pastille à droite ; le détail est dans la fiche
    const cartesTxt = (c) => { const t = [...c.cartes.filter((k) => k.fin || !lues(c).length).map((k) => `${k.usage} ${k.fin ? `•••• ${k.fin}` : '•••• à renseigner'}`), ...lues(c).map((k) => `•••• ${k.fin}`)]; return t.length ? t.join(', ') : (c.cartesNote || 'cartes à renseigner'); };
    const resume = (c) => [c.biens.join(', '), cartesTxt(c), c.prets.length ? prets(c) : ''].filter(Boolean).map((x, i) => (i === 2 ? x : esc(x))).join(' · ');
    const mobile = `<div class="rg-card rg-mob">${liste.map((c) => `<div class="rg-row" data-fiche="${esc(c.id)}" tabindex="0"><div class="rg-l1"><b>${esc(c.nom)}</b><span>${c.entites.map((e) => pastille(e, ents)).join(' ')}</span></div><div class="rg-l2">${resume(c)}</div></div>`).join('') || '<div class="rg-row rg-gr">Aucun compte pour cette entité.</div>'}</div>`;
    const tableau = mobile + `<div class="rg-card rg-desk"><table class="rg-tab"><thead><tr><th>Compte</th><th>Entité</th><th>Biens</th><th>IBAN</th><th>Cartes</th><th>Prêts prélevés</th></tr></thead><tbody>${lignes || '<tr><td colspan="6" class="rg-gr">Aucun compte pour cette entité.</td></tr>'}</tbody></table></div>`;
    const fiche = o.fiche ? (o.comptes || []).find((c) => c.id === o.fiche) : null;
    const f = fiche ? `<div class="rg-fond" data-fermer="1"><div class="rg-fiche" role="dialog" aria-modal="true" aria-label="${esc(fiche.nom)}"><button type="button" class="rg-x" data-fermer="1">Fermer</button><h2>${esc(fiche.nom)}</h2>
      <dl><dt>Entité</dt><dd>${fiche.entites.map((e) => pastille(e, ents)).join(' ') || '—'}</dd><dt>Organisation décidée</dt><dd>${esc(fiche.organisation || '—')}</dd>
      <dt>IBAN</dt><dd>${ibanFiche(fiche)}</dd><dt>Cartes</dt><dd>${cartes(fiche)}${(fiche.cartesLues || []).length ? `<br><span class="rg-gr">lues sur : ${esc([...new Set(fiche.cartesLues.map((k) => k.releve))].join(', '))}</span>` : ''}</dd>
      <dt>Prêts prélevés</dt><dd>${fiche.prets.length ? fiche.prets.map((p) => `${esc(p.bien)}${p.numero ? ` <span class="rg-gr">n° ${esc(p.numero)}</span>` : ''}`).join('<br>') : '—'}</dd>
      ${fiche.sousComptes.length ? `<dt>Comptes</dt><dd>${fiche.sousComptes.map((s) => `${esc(s.nom)}${s.ouvert ? ` <span class="rg-gr">ouvert le ${jour(s.ouvert)}</span>` : ''}${s.ferme ? ` <span class="rg-gr">fermé le ${jour(s.ferme)}</span>` : ''}${sousIban(s)}`).join('<br>')}</dd>` : ''}
      <dt>Dossier des relevés</dt><dd>${fiche.dossier ? esc(fiche.dossier) : '<span class="rg-gr">—</span>'}</dd></dl>
      <p class="rg-note">Sources : ${esc(fiche.sources.join(' ; '))}${o.sourceOrg ? `. Organisation : ${esc(o.sourceOrg)}` : ''}</p></div></div>` : '';
    return `<div class="rg-top"><div><h1>Mes comptes</h1><p class="rg-sub rg-mob">${liste.length} compte${liste.length > 1 ? 's' : ''}</p><p class="rg-sub rg-desk">Un seul endroit pour tous tes comptes. Chaque page (location meublée, sociétés, perso) n’affiche que les siens.</p></div></div>${filtres}${tableau}
      <p class="rg-note">IBAN et 4 derniers chiffres des cartes lus sur le dernier relevé de chaque compte ; « à renseigner » si le relevé ne les donne pas. Jamais le numéro de carte entier.</p>${f}`;
  }

  function vueCollecte(o) {
    const c = o.collecte || { lignes: [], chiffres: {} };
    const k = c.chiffres || {};
    const kpi = `<div class="rg-kpi"><div><b>${Number(k.sites) || 0}</b><span>sites suivis</span></div><div><b>${Number(k.boites) || 0}</b><span>boîtes mail</span></div><div><b>${Number(k.depot) || 0}</b><span>adresse de dépôt</span></div><div><b${k.aRegler ? ' class="rg-rouge"' : ''}>${Number(k.aRegler) || 0}</b><span>sources à régler</span></div></div>`;
    const ch = (q) => { const [t, e] = QUI[q] || [q, 'ko']; return `<span class="rg-chip rg-${e}">${esc(t)}</span>`; };
    const pas = (l) => { const p = passage(l, o.fraicheur); if (p) return `<span class="${p.retard ? 'rg-rouge' : ''}">${esc(p.texte)}</span>`; return `<span class="rg-gr">pas encore suivi ici${l.detail ? ' · <a href="/sites">détail</a>' : ''}</span>`; };
    const lignes = c.lignes.map((l) => `<tr class="rg-l"><td><b>${esc(l.nom)}</b></td><td class="rg-gr" data-l="Type">${esc(l.type)}</td><td>${ch(l.qui)}</td><td class="rg-gr">${esc(l.comment || '')}</td><td data-l="Dernier passage">${pas(l)}</td></tr>`).join('');
    return `<div class="rg-top"><div><h1>Collecte</h1><p class="rg-sub">D’où viennent tes papiers, et qui va les chercher.</p></div><a class="rg-btn" href="/sites">Détail des sites</a></div>${kpi}
      <div class="rg-card"><table class="rg-tab"><thead><tr><th>Source</th><th>Type</th><th>Qui fait</th><th>Comment</th><th>Dernier passage</th></tr></thead><tbody>${lignes}</tbody></table></div>
      <p class="rg-note">« Dernier passage » lu dans l’état « À jour » de l’appli ; une source qu’il ne suit pas encore le dit. Le détail des sites (fiches de passage) reste sur la page des sites.</p>`;
  }

  /** Page complète (pure, testée). o = { rubrique, comptes, collecte, entites, filtre, fiche, fraicheur, erreur, sourceOrg } */
  function page(o) {
    const rub = CODEES.has(o.rubrique) ? o.rubrique : 'comptes';
    // relecture R1 : registre absent ou illisible = « incomplet » dit en haut, jamais « 0 compte » sans explication
    const pbs = Array.isArray(o.problemes) ? o.problemes : [];
    const alerte = !o.erreur && !o.charge && (o.incomplet || pbs.length) ? `<div class="rg-card rg-pad rg-alerte"><b class="rg-rouge">${o.incomplet ? 'Incomplet' : 'À vérifier'}</b><ul class="rg-note">${pbs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '';
    const corps = alerte + (o.erreur ? `<p class="rg-err">Écran indisponible : ${esc(o.erreur)}</p>` : o.charge ? '<p class="rg-gr">Lecture des réglages…</p>' : rub === 'collecte' ? vueCollecte(o) : vueComptes(o));
    // téléphone (maquette reglages-tel-menu) : sans rubrique choisie, la liste des rubriques seule ; sinon la rubrique et « ‹ Réglages »
    return `<div class="rg${o.menuTel ? ' rg-menu-tel' : ''}"><aside class="rg-side"><a class="rg-retour" href="/compta">‹ Compta</a><div class="rg-titre">Réglages</div>${nav(rub)}</aside><main class="rg-main"><a class="rg-retour rg-tel" href="?" data-menu="1">‹ Réglages</a>${corps}</main></div>`;
  }

  racine.ComptaReglages = { page, passage, RUB };
  if (typeof module !== 'undefined') module.exports = { page, passage, RUB };
  if (typeof document === 'undefined') return;

  const app = document.getElementById('app');
  const q = new URLSearchParams(location.search);
  const etat = /** @type {any} */ ({ rubrique: CODEES.has(q.get('r') || '') ? q.get('r') : 'comptes', menuTel: !CODEES.has(q.get('r') || ''), filtre: '', fiche: null, charge: true, entites: [] });
  const montrer = () => { app.innerHTML = page(etat); };
  let tour = 0; // lot 49-1 : une réponse plus ancienne que la dernière demandée n'affiche rien, ni par-dessus le mot de passe
  function connexion(msg) {
    tour += 1; QGAttente.oublier();
    app.innerHTML = `<div class="rg-main"><form class="rg-card rg-pad"><b>Mon QG · Réglages</b><p class="rg-gr">${esc(msg || 'Mot de passe')}</p><input type="password" autocomplete="current-password" class="rg-input"><button class="rg-btn" type="submit">Entrer</button></form></div>`;
    const f = app.querySelector('form');
    f.onsubmit = async (ev) => { ev.preventDefault(); const r = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: f.querySelector('input').value }) }); if (r.ok) demarrer(); else connexion('Mot de passe incorrect.'); };
  }
  async function lireJson(u) { const r = await fetch(u, { credentials: 'same-origin', cache: 'no-store' }); if (r.status === 401) { throw Object.assign(new Error('connexion'), { status: 401 }); } const j = await r.json().catch(() => null); if (!r.ok || !j) throw new Error((j && (j.erreur || j.message)) || `Erreur ${r.status}`); return j; }
  async function demarrer() {
    const moi = ++tour;
    etat.charge = true; etat.erreur = null; montrer();
    try {
      const [liste, comptes, col] = await QGAttente.suivre(Promise.all([lireJson('/api/compta-etat?s=liste'), lireJson('/api/compta-etat?s=reglages&r=comptes'), lireJson('/api/compta-etat?s=reglages&r=collecte')]), demarrer);
      if (moi !== tour) return;
      etat.entites = (liste.entites || []).map((e) => ({ id: e.id, nom: e.nom }));
      etat.comptes = comptes.comptes || []; etat.problemes = comptes.problemes || []; etat.incomplet = !!(comptes.incomplet || col.incomplet); etat.sourceOrg = comptes.source || null; etat.collecte = col.collecte; etat.charge = false; montrer();
      lireJson('/api/compta-etat?s=lmnp&vue=fraicheur').then((f) => { if (moi !== tour) return; etat.fraicheur = f && !f.erreur ? f : null; montrer(); }).catch(() => {});
    } catch (e) { if (moi !== tour) return; if (e.message === 'connexion') return connexion(); etat.erreur = e.message; etat.charge = false; montrer(); }
  }
  app.addEventListener('click', (ev) => {
    const t = /** @type {HTMLElement} */ (ev.target);
    const r = t.closest('[data-rub]');
    if (t.closest('[data-menu]')) { ev.preventDefault(); etat.menuTel = true; history.replaceState(null, '', '?'); montrer(); return; }
    if (r) { ev.preventDefault(); etat.rubrique = r.getAttribute('data-rub'); etat.menuTel = false; etat.fiche = null; history.replaceState(null, '', `?r=${etat.rubrique}`); montrer(); return; }
    const f = t.closest('[data-filtre]');
    if (f) { etat.filtre = f.getAttribute('data-filtre') || ''; montrer(); return; }
    if (t.closest('[data-fermer]') && (t.classList.contains('rg-fond') || t.closest('.rg-x'))) { etat.fiche = null; montrer(); return; }
    const l = t.closest('[data-fiche]');
    if (l) { etat.fiche = l.getAttribute('data-fiche'); montrer(); const b = app.querySelector('.rg-x'); if (b) /** @type {HTMLElement} */ (b).focus(); }
  });
  app.addEventListener('keydown', (ev) => { const l = /** @type {HTMLElement} */ (ev.target).closest('[data-fiche]'); if (l && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); etat.fiche = l.getAttribute('data-fiche'); montrer(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && etat.fiche) { etat.fiche = null; montrer(); } });
  demarrer();
})(typeof window !== 'undefined' ? window : globalThis);
