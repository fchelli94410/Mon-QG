// D320 (15/12/2026, point 45, D226/D241, PRV2 ; coordinateur pour Franck : « sans maquette à faire valider : choisis selon les écrans
// déjà validés ») : bouton du registre de la location meublée dans l'onglet Papiers, sous les listes (même carte, mêmes lignes
// d'action et même 2e clic « Confirmer » que les décisions de cet onglet, D47/D62). Deux écritures, par la route op=registre-ligne
// (api/_compta_registre_op.js, session connectée) : ajouter une recette oubliée, corriger une ligne. Rien n'est écrit sans la pièce
// lue (remarque ou raison) ni le motif : le serveur refuse et l'erreur est montrée telle quelle. Rien n'est deviné : aucun champ
// prérempli, « Compté » sans valeur par défaut. Année close : pas de bouton (année figée). Pur pour le rendu (tests/compta-registre.test.js).
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};
  const champ = (esc, nom, lib, aide, type = 'text', extra = '') => `<label class="reg-c"><span class="s">${esc(lib)}</span><input name="${nom}" type="${type}" autocomplete="off"${extra}>${aide ? `<span class="s reg-aide">${esc(aide)}</span>` : ''}</label>`;

  /** Carte « Registre » (HTML) pour la location meublée d'une année ouverte ; '' sinon. biens = noms lus (photo du registre). */
  racine.ComptaVues.registreCarte = function (ent, d, ui, an) {
    if (!ent || ent.id !== 'lmnp' || !(Number(an) > 1900)) return '';
    d = d || {};
    if (d.annee_close || (d._photo && d._photo.close)) return '';
    const esc = ui.esc;
    const noms = (d._photo && Array.isArray(d._photo.biens) ? d._photo.biens : []).map((b) => b && b.nom).filter(Boolean);
    const liste = noms.length ? `<datalist id="reg-biens">${noms.map((n) => `<option value="${esc(n)}">`).join('')}</datalist>` : '';
    const bien = champ(esc, 'bien', 'Appartement', noms.length ? '' : 'nom court, comme au registre', 'text', noms.length ? ' list="reg-biens"' : '');
    const date = champ(esc, 'date', 'Date', `${an}-MM-JJ, comme au registre`, 'text', ` placeholder="${an}-MM-JJ" inputmode="numeric"`);
    const motif = champ(esc, 'motif', 'Pourquoi (10 caractères au moins)', 'gardé dans la trace de la ligne');
    const recette = `<div class="reg-f" data-reg-form="recette" hidden>${date}${bien}${champ(esc, 'source', 'Source', 'plateforme de location, locataire, gérant…')}${champ(esc, 'objet', 'Objet', 'ex. loyer juillet')}${champ(esc, 'montant', 'Montant (€)', 'ex. 450,00', 'text', ' inputmode="decimal"')}`
      + `<label class="reg-c"><span class="s">Compté dans les loyers</span><select name="compte"><option value="">choisir</option><option value="Oui">Oui</option><option value="Non">Non</option></select></label>`
      + `${champ(esc, 'remarque', 'Pièce lue (obligatoire)', 'relevé du gérant, virement du … sur le compte …')}${motif}</div>`;
    const corriger = `<div class="reg-f" data-reg-form="corriger" hidden><label class="reg-c"><span class="s">Onglet du registre</span><select name="onglet"><option value="">choisir</option><option value="Charges">Charges</option><option value="Recettes">Recettes</option></select></label>`
      + `${date}${bien}${champ(esc, 'objet', 'Objet actuel de la ligne', 'exactement comme au registre')}${champ(esc, 'montant', 'Nouveau montant (€)', 'laisser vide s’il ne change pas', 'text', ' inputmode="decimal"')}`
      + `${champ(esc, 'deductible', 'Part déductible (€, charges)', 'obligatoire si le montant d’une charge change', 'text', ' inputmode="decimal"')}${champ(esc, 'nouvel_objet', 'Nouvel objet', 'laisser vide s’il ne change pas')}`
      + `${champ(esc, 'raison', 'Pièce qui prouve la correction (obligatoire)', 'facture, relevé, mail du …')}${motif}</div>`;
    const C = ui.COUL;
    return `${ui.H('Registre de la location meublée')}<div class="card reg-carte" data-reg-an="${esc(an)}">`
      + ui.row(C.vert[0], C.vert[1], 'up', 'Ajouter une recette oubliée', 'une ligne dans l’onglet Recettes, avec la pièce lue', ' data-reg="recette" role="button" tabindex="0" style="cursor:pointer"')
      + ui.row(C.ambre[0], C.ambre[1], 'search', 'Corriger une ligne du registre', 'montant ou objet ; l’ancienne valeur reste écrite', ' data-reg="corriger" role="button" tabindex="0" style="cursor:pointer"')
      + `${liste}<div class="pad reg-zone" hidden>${recette}${corriger}<button type="button" class="reg-ok" data-reg-envoi>Enregistrer</button><div class="s reg-err" role="status"></div></div></div>`;
  };

  /** Corps envoyé à op=registre-ligne, lu dans le formulaire (pur, testé) : seuls les champs remplis partent. */
  racine.ComptaVues.registreCorps = function (action, an, valeurs) {
    const corps = /** @type {Record<string, any>} */ ({ action, an: Number(an) });
    for (const [k, v] of Object.entries(valeurs || {})) { const t = String(v ?? '').trim(); if (t) corps[k] = t; }
    return corps;
  };

  if (typeof document !== 'undefined' && !racine.ComptaVues._regBranche) {
    racine.ComptaVues._regBranche = true;
    const ouvrir = (carte, action) => {
      const zone = carte.querySelector('.reg-zone');
      const deja = zone && !zone.hidden && carte.dataset.regAction === action;
      carte.dataset.regAction = deja ? '' : action;
      if (zone) zone.hidden = !!deja;
      carte.querySelectorAll('[data-reg-form]').forEach((f) => { f.hidden = f.getAttribute('data-reg-form') !== action; });
      const b = carte.querySelector('[data-reg-envoi]'); if (b) { b.dataset.regEtat = ''; b.textContent = 'Enregistrer'; }
      const e = carte.querySelector('.reg-err'); if (e) e.textContent = '';
    };
    document.addEventListener('keydown', (ev) => { const t = /** @type {any} */ (ev.target); if ((ev.key === 'Enter' || ev.key === ' ') && t && t.getAttribute && t.getAttribute('data-reg')) { ev.preventDefault(); t.click(); } });
    document.addEventListener('click', async (ev) => {
      const t = /** @type {any} */ (ev.target);
      if (!t || !t.closest) return;
      const choix = t.closest('[data-reg]');
      if (choix) { const c = choix.closest('.reg-carte'); if (c) ouvrir(c, choix.getAttribute('data-reg')); return; }
      const b = t.closest('[data-reg-envoi]');
      if (!b || b.dataset.regEnCours) return;
      const carte = b.closest('.reg-carte'), action = carte && carte.dataset.regAction;
      const form = action && carte.querySelector(`[data-reg-form="${action}"]`), err = carte && carte.querySelector('.reg-err');
      if (!form) return;
      // 1er clic : confirmation à l'écran (jamais alert ni confirm du navigateur), comme les décisions de l'onglet
      if (b.dataset.regEtat !== 'confirmer') { b.dataset.regEtat = 'confirmer'; b.textContent = 'Confirmer : écrire dans le registre'; if (err) err.textContent = ''; return; }
      const valeurs = {}; form.querySelectorAll('input[name], select[name]').forEach((x) => { valeurs[x.name] = x.value; });
      const corps = racine.ComptaVues.registreCorps(action, carte.getAttribute('data-reg-an'), valeurs);
      b.dataset.regEnCours = '1'; b.textContent = 'Envoi…';
      try {
        const r = await fetch('/api/home?op=registre-ligne', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
        const j = await r.json().catch(() => ({}));
        if (r.status === 401) throw new Error('reconnecte-toi (mot de passe Mon QG), puis réessaie');
        if (!r.ok || j.erreur || !j.ok) throw new Error(j.erreur || j.message || `erreur ${r.status}`);
        if (err) { err.style.color = '#2E9E62'; err.textContent = `Écrit dans le registre, ligne ${j.ligne}. Les chiffres se mettent à jour à la prochaine lecture.`; }
        form.querySelectorAll('input[name]').forEach((x) => { x.value = ''; });
      } catch (e) {
        if (err) { err.style.color = '#B3442B'; err.textContent = `Pas écrit : ${String((e && e.message) || e)}`; }
      } finally { delete b.dataset.regEnCours; b.dataset.regEtat = ''; b.textContent = 'Enregistrer'; }
    });
  }

  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.registreCarte;
})(typeof window !== 'undefined' ? window : globalThis);
