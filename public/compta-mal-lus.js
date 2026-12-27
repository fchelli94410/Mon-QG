// Onglet « Papiers » de la compta : ligne « Valider N papiers mal lus » (action 14), qui ouvre l'écran /papiers-a-valider.
// Le nombre vient de la même route que l'écran (?op=papiers-a-valider&compte=1). Rien à valider ni à rouvrir = pas de ligne.
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};
  const s = (n) => (n > 1 ? 's' : '');
  /** ligne à afficher pour { attente, sans_reponse, valides }, ou null */
  const texte = (/** @type {any} */ c) => {
    const n = c.attente, r = c.sans_reponse, v = c.valides;
    if (n) return { titre: `Valider ${n} papier${s(n)} mal lu${s(n)}`, sous: 'un clic par papier', faire: true };
    if (r) return { titre: `Revoir ${r} papier${s(r)} mal lu${s(r)}, sans réponse`, sous: 'hors des totaux tant que tu n’as pas répondu', faire: true };
    return v ? { titre: `${v} papier${s(v)} mal lu${s(v)}, validé${s(v)} par toi`, sous: 'tu peux les rouvrir', faire: false } : null;
  };
  racine.ComptaVues.malLusTexte = texte;
  const dessin = (/** @type {any} */ c, ent, an, ui) => {
    const t = c && texte(c), C = ui.COUL;
    return t ? `<a class="card" href="/papiers-a-valider?e=${encodeURIComponent(ent)}&amp;an=${an}" style="display:block;margin-top:10px;color:inherit;text-decoration:none">${ui.row(...(t.faire ? C.ambre : C.vert), 'search', t.titre, t.sous, ' data-lien-page="1"')}</a>` : '';
  };
  /** ligne « Justificatifs manquants » (lots SJ-3 et choix-groupe-2), location meublée seulement ; sans nombre : le compter demanderait de lire toute la base à chaque ouverture */
  racine.ComptaVues.sansJustificatif = (/** @type {any} */ an, /** @type {any} */ ui) => (/^20\d\d$/.test(String(an || ''))
    ? `<a class="card" href="/justificatifs?an=${an}" style="display:block;margin-top:10px;color:inherit;text-decoration:none">${ui.row(...ui.COUL.gris, 'search', `Justificatifs manquants ${an}`, 'un choix par groupe : valider sans justificatif, ou ne pas compter', ' data-lien-page="1"')}</a>` : '');
  /** écarts relevés dans des comptes déjà déclarés (lot EC-2) : toutes entités, sans nombre */
  racine.ComptaVues.ecartsConstates = (/** @type {string} */ ent, /** @type {any} */ an, /** @type {any} */ ui) => (ent
    ? `<a class="card" href="/ecarts-constates?e=${encodeURIComponent(ent)}${/^20\d\d$/.test(String(an || '')) ? `&amp;an=${an}` : ''}" style="display:block;margin-top:10px;color:inherit;text-decoration:none">${ui.row(...ui.COUL.gris, 'search', 'Écarts constatés', 'comptes déjà déclarés : valider malgré l’écart, ou pas un écart', ' data-lien-page="1"')}</a>` : '');
  const lus = new Map(); // la page se redessine plusieurs fois : le nombre n'est demandé qu'une fois
  /** emplacement rempli dès que le nombre est lu ; un échec ne montre rien ici (l'écran lui-même le dira) */
  racine.ComptaVues.malLus = (/** @type {string} */ ent, /** @type {any} */ an, /** @type {any} */ ui) => {
    if (typeof document === 'undefined' || !ent || !/^20\d\d$/.test(String(an || ''))) return '';
    const id = `mal-lus-${ent}-${an}`;
    if (lus.has(id)) return `<div id="${id}">${dessin(lus.get(id), ent, an, ui)}</div>`;
    lus.set(id, null);
    fetch(`/api/home?op=papiers-a-valider&compte=1&an=${an}&domaine=${encodeURIComponent(ent)}`, { credentials: 'same-origin' })
      .then((r) => (r.ok ? r.json() : null))
      .then((c) => { if (c && typeof c.attente === 'number') lus.set(id, c); const el = document.getElementById(id); if (el && c && typeof c.attente === 'number') el.innerHTML = dessin(c, ent, an, ui); })
      .catch(() => {});
    return `<div id="${id}"></div>`;
  };
})(typeof window !== 'undefined' ? window : globalThis);
