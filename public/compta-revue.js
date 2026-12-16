// D205 (15/12/2026, points 3 et 6, maquette /mnt/project-files/maquette-revue-unique, ordre de Franck de la nuit du 15/12 :
// « tu ne me demandes aucun accord ») : REVUE UNIQUE. Les lignes du relevé sans papier (dépenses à justifier, entrées d'argent
// à expliquer) regroupées par payeur ou fournisseur, chaque ligne avec sa date, son montant et le libellé EXACT de la banque.
// Le regroupement ne sert qu'à l'affichage : aucune proposition n'est devinée ; la réponse vaut pour les lignes montrées du groupe.
// Dépenses : « Perso » (et « Pas besoin de facture » pour les sociétés) envoyés par les routes existantes, ligne à ligne
// (mêmes valeurs que les boutons de la liste « Dépenses à justifier », public/compta-papiers.js) ; « Je ne sais pas » n'envoie rien.
// Entrées d'argent (D208) : « Perso » (location meublée) ou « Remboursement d'un achat », envoyés avec le libellé du relevé
// (le serveur le compare au relevé) ; une entrée sans libellé lu reste à dire à Claude.
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};
  const liste = (v) => (Array.isArray(v) ? v : []);
  // Mots de banque qui ne disent pas qui paie ou qui est payé (retirés pour regrouper seulement ; le libellé montré reste entier).
  const BANQUE = new Set(['prlv', 'prelevement', 'prélèvement', 'virement', 'vir', 'inst', 'sepa', 'de', 'du', 'des', 'la', 'le', 'les', 'carte', 'cb', 'paiement', 'par', 'recu', 'reçu', 'emis', 'émis', 'vers', 'pour', 'from', 'to', 'x', 'ou', 'm', 'mme', 'mr', 'facture', 'europe', 'sa', 'sas', 'sarl', 'fr', 'www', 'com', 'paypal']);
  /** Clé de regroupement d'un libellé : 1er morceau avant « / », mots sans chiffre, mots de banque retirés, 2 premiers mots. */
  function tiers(libelle) {
    const premier = String(libelle || '').split(' / ')[0];
    const mots = premier.split(/[\s*.,;:'’()]+/).filter((w) => w && !/\d/.test(w) && !BANQUE.has(w.toLowerCase()) && w.length > 1);
    return { cle: mots.slice(0, 2).join(' ').toLowerCase(), nom: mots.slice(0, 3).join(' ') };
  }
  const CLE_LMNP = /^[^|\n]+\|20\d\d-\d\d-\d\d\|\d+,\d\d(\|r\d{1,2})?$/; // mêmes contrôles que public/compta-papiers.js
  const CLE_SOC = /^banque\|\d{6}\|\d{4}-\d\d-\d\d\|\d+\.\d\d$/;
  // D208 : entrées d'argent répondues à l'écran (mêmes contrôles que api/_lmnp_entrees.js CLE_ENTREE et api/_gestion.js)
  const CLE_ENT_LMNP = /^banque\|[^|\n]{1,60}\|20\d\d-\d\d-\d\d\|\d+\.\d\d\|c([2-9]|[1-9]\d)?$/;
  const CLE_ENT_SOC = /^banque\|\d{6}\|\d{4}-\d\d-\d\d\|\d+\.\d\d\|c([2-9]|[1-9]\d)?$/;
  const DEC_ENTREE = { eperso: 'perso (pas une recette)', erembourse: 'remboursement d’un achat (pas une recette)' };
  /**
   * D370 (16/12/2026, ordre de Franck du 16/12) : un bouton par bien de la location meublée et par société tenue, lus en config
   * (ent.choix, rendu par api/_compta_etat.js › choixRevue) ; jamais la société de la page elle-même. Valeurs envoyées telles quelles,
   * dans les formes déjà acceptées par les routes. Relecture du 16/12 (2e agent) :
   * - dépense de la location meublée : « lmnp <bien> » ou l'identifiant seul de la société (« <id> », deciderPointage) : l'objet de la
   *   note de frais reste celui lu chez le fournisseur (robots/depenses.mjs) ;
   * - entrée de la location meublée : PAS de bouton par bien (GRAVE : la question fermée sans recette au registre ferait sortir la
   *   recette de la déclaration) ; bouton société = argent d'une société, pas une recette ;
   * - page d'une société : boutons pour les dépenses seulement (une entrée d'une autre entité se dit en clair) ;
   * - un nom trop long pour la route n'a pas de bouton (jamais coupé) ; boutons de bien seulement si toutes les lignes du groupe
   *   viennent du même compte (sinon un même fournisseur de deux biens serait rangé sur un seul).
   * @returns {{ texte: string, valeur: string }[]}
   */
  function choixBoutons(ent, sens, comptes) {
    const c = (ent && ent.choix) || {}, lmnp = ent && ent.id === 'lmnp', ici = String((ent && ent.nom) || (ent && ent.id) || '');
    const net = (t) => String(t || '').replace(/[|\n]/g, ' ').trim();
    const unCompte = new Set(liste(comptes)).size <= 1;
    const biens = unCompte ? liste(c.biens).filter((b) => b && b.nom) : [], socs = liste(c.societes).filter((x) => x && x.id && x.nom && x.id !== (ent && ent.id));
    const out = [];
    if (!lmnp && sens !== 'debit') return out;
    if (!(lmnp && sens !== 'debit')) for (const b of biens) {
      const n = net(b.nom);
      if (lmnp) { if (n.length <= 40) out.push({ texte: n, valeur: `lmnp ${n}` }); }
      else out.push({ texte: `Location meublée ${n}`, valeur: `location meublée ${n} : pas une dépense de ${net(ici)} (dit dans la revue)` });
    }
    for (const x of socs) {
      const n = net(x.nom);
      if (lmnp && sens === 'debit') out.push({ texte: n, valeur: String(x.id) });
      else out.push({ texte: n, valeur: `${n} : pas ${sens === 'debit' ? 'une dépense' : 'une recette'} de ${lmnp ? 'la location meublée' : net(ici)} (dit dans la revue)` });
    }
    return out.filter((o) => o.valeur.trim().length >= (lmnp && sens === 'debit' ? 1 : 3) && o.valeur.length <= 160);
  }
  racine.ComptaVues.revueChoix = choixBoutons;

  /** Groupes de la revue (pur). debits = liste « Dépenses à justifier » de l'onglet Papiers (même source, même nombre). */
  function groupes(ent, d, debits) {
    const lmnp = ent && ent.id === 'lmnp';
    const out = new Map();
    const ajouter = (sens, x) => {
      if (!x || !x.date) return;
      const t = tiers(x.libelle), k = t.cle ? `${sens}|${t.cle}` : `${sens}|seul|${out.size}`; // relecture : sans nom de tiers lu, une ligne par groupe (jamais deux fournisseurs mêlés)
      if (!out.has(k)) out.set(k, { id: k, sens, nom: t.nom || (String(x.libelle || '').split(' / ')[0].trim() || 'libellé non lu'), lignes: [], total: 0 });
      const g = out.get(k);
      const cle = String(x.cle || '');
      g.lignes.push({ cle, date: String(x.date), montant: Number(x.montant) || 0, libelle: String(x.libelle || ''), compte: String(x.compte || ''), info: [x.raison, x.question, x.piece && !String(x.question || '').includes(String(x.piece)) ? `pièce attendue : ${x.piece}` : ''].filter((t) => t && String(t).trim()).map(String), decidable: sens === 'debit' ? (lmnp ? CLE_LMNP.test(cle) : CLE_SOC.test(cle)) : !!String(x.libelle || '').trim() && (lmnp ? CLE_ENT_LMNP.test(cle) : CLE_ENT_SOC.test(cle)) });
      g.total += Number(x.montant) || 0;
    };
    for (const x of liste(debits)) ajouter('debit', x);
    for (const x of liste(((d && d.banque) || {}).entrees && d.banque.entrees.questions)) ajouter('entree', x);
    return [...out.values()].map((g) => ({ ...g, total: Math.round(g.total * 100) / 100, lignes: g.lignes.sort((a, b) => a.date.localeCompare(b.date)) }))
      .sort((a, b) => b.lignes.length - a.lignes.length || b.total - a.total);
  }
  racine.ComptaVues.revueGroupes = groupes;
  racine.ComptaVues.revueTiers = tiers;

  /** Vue (HTML) de la revue unique ; an = année de d. */
  /** D212 (15/12, Franck : « 17 documents introuvables, comment voir la liste ? ») : liste des papiers introuvables d'une année
   * (déjà tranchés + à clore), lue telle quelle dans l'état (api/_lmnp.js : deja_tranche_ne_pas_redemander, a_clore_par_claude…). */
  racine.ComptaVues.introuvablesListe = function (d, ui, ent) {
    const L = [...liste(d && d.deja_tranche_ne_pas_redemander), ...liste(d && d.a_clore_par_claude_sans_rien_demander)];
    if (!L.length) return '';
    // D216 : année ouverte, papier avec sa clé : « Déposer » (retrouvé) ou « N'existe pas » (plus attendu), sans passer par Claude
    const an = Number(d && d.annee) || null, ouvert = !!(ent && ent.id && an && !d.annee_close);
    const btn = (x) => (ouvert && /^doc\|/.test(String(x.cle || '')) ? `<span class="pill" data-action="deposer" style="padding:6px 12px;font-size:12.5px;flex:none;cursor:pointer">Déposer</span><span class="pill" data-pap-dec="sansobjet" data-pap-ent="${ui.esc(ent.id)}" data-pap-an="${an}" data-pap-cle="${ui.esc(x.cle)}" style="padding:6px 12px;font-size:12.5px;flex:none;cursor:pointer">N’existe pas</span><div class="s pap-err" style="color:#B3442B;width:100%"></div>` : '');
    const per = (x) => String(x.libelle || x.periode || '').replace(/\s*\(\d+\)$/, '') + (x.periode && x.libelle && x.libelle !== x.periode ? ` ${String(x.periode).slice(0, 4)}` : '');
    const ligne = (x) => { const n = liste(x.debits).length; return `<div class="mt" style="flex-wrap:wrap"><div><div class="t">${ui.esc(x.document || x.nom || 'papier non nommé')}</div><div class="s">${ui.esc([x.bien, per(x), n ? `${n} paiement${n > 1 ? 's' : ''} sans facture` : '', x.ou ? `à chercher : ${x.ou}` : ''].filter(Boolean).join(' · '))}</div></div>${btn(x)}</div>`; };
    return `<details class="pap-introuv" style="margin-top:8px"><summary class="s" style="cursor:pointer;text-decoration:underline">Voir les ${L.length} papiers introuvables</summary><div class="card" style="margin-top:6px">${L.map(ligne).join('')}</div></details>`;
  };

  racine.ComptaVues.revue = function (ent, d, ui, debits) {
    const esc = ui.esc, an = Number(d && d.annee) || null, G = groupes(ent, d, debits), lmnp = ent && ent.id === 'lmnp';
    if (!G.length) return '<div class="mt"><div class="s">Aucune ligne sans papier.</div></div>';
    const n = G.reduce((a, g) => a + g.lignes.length, 0);
    let h = `<div class="mt" style="display:block;background:#FFFBEB"><div class="s" style="color:#92400E">${n} ${n > 1 ? 'lignes' : 'ligne'} sans papier en ${G.length} ${G.length > 1 ? 'groupes' : 'groupe'}. Pour chaque groupe, la réponse vaut pour toutes ses lignes ; « Je ne sais pas » n’enregistre rien (la ligne reste à chercher, rien n’est deviné).</div></div>`;
    for (const g of G) {
      const plus = g.sens === 'entree', dec = g.lignes.filter((l) => l.decidable).map((l) => l.cle), libs = plus ? Object.fromEntries(g.lignes.filter((l) => l.decidable).map((l) => [l.cle, l.libelle])) : {};
      const titre = `${plus ? 'Reçu de' : 'Payé à'} : ${esc(g.nom)} · ${g.lignes.length} ${g.lignes.length > 1 ? 'lignes' : 'ligne'} · ${plus ? '+' : '−'}${ui.eur(g.total)}`;
      const btn = (cleDec, texte, valeur) => `<span class="pill" data-rev-dec="${cleDec}"${valeur ? ` data-rev-valeur="${esc(valeur)}"` : ''} data-rev-ent="${esc(ent.id || '')}" data-rev-an="${an}" data-rev-cles="${esc(dec.join('\n'))}" data-rev-libs="${esc(JSON.stringify(libs))}" style="padding:6px 12px;font-size:12.5px;flex:none;cursor:pointer">${texte}</span>`;
      let acts = '';
      const parEntite = dec.length && an ? choixBoutons(ent, g.sens, g.lignes.map((l) => l.compte)).map((o) => btn('valeur', esc(o.texte), o.valeur)).join('') : ''; // D370
      if (!plus && dec.length && an) acts = parEntite + btn('perso', `Perso (${dec.length})`) + (lmnp ? '' : btn('sansfacture', `Pas besoin de facture (${dec.length})`));
      if (plus && dec.length && an) acts = parEntite + (lmnp ? btn('eperso', `Perso (${dec.length})`) : '') + btn('erembourse', `Remboursement d’un achat (${dec.length})`);
      acts += '<span class="pill" data-rev-nsp="1" style="padding:6px 12px;font-size:12.5px;flex:none;cursor:pointer">Je ne sais pas</span>';
      const note = plus && dec.length < g.lignes.length ? `${g.lignes.length - dec.length} entrée(s) à dire à Claude (clé ou libellé non reconnu).` : !plus && dec.length < g.lignes.length ? `${g.lignes.length - dec.length} ligne(s) à trancher dans l’ancienne page (clé non reconnue).` : '';
      const lignes = g.lignes.map((l) => `<div style="display:grid;grid-template-columns:90px 110px 1fr;gap:10px;padding:6px 0;border-top:1px solid #F3F4F6;font-size:13px"><span>${esc(ui.dateFr(l.date))}</span><span class="amt" style="text-align:right;color:${plus ? '#15803D' : 'inherit'}">${plus ? '+' : '−'}${ui.eur(l.montant)}</span><span><span class="s">Écrit par la banque : « ${esc(l.libelle || 'libellé non lu')} »</span>${l.compte ? `<span class="s"> · ${esc(l.compte)}</span>` : ''}${l.info.length ? `<br><span class="s" style="color:#4B5563">Pourquoi elle est là : ${esc(l.info.join(' · '))}</span>` : ''}</span></div>`).join('');
      h += `<div class="mt rev-g" style="display:block"><div style="display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap"><div class="t">${titre}</div><div style="display:flex;gap:8px;flex-wrap:wrap">${acts}</div></div>${note ? `<div class="s" style="margin-top:4px">${esc(note)}</div>` : ''}<div style="margin-top:6px">${lignes}</div><div class="s rev-err" style="color:#B3442B"></div></div>`;
    }
    return h;
  };

  // Clics : 1er clic = « Confirmer », 2e clic = envoi ligne à ligne par les routes existantes, puis rechargement.
  if (typeof document !== 'undefined' && !racine.ComptaVues._revBranche) {
    racine.ComptaVues._revBranche = true;
    document.addEventListener('click', async (ev) => {
      const t = /** @type {any} */ (ev.target);
      if (!t || !t.closest) return;
      const nsp = t.closest('[data-rev-nsp]');
      if (nsp) { const e = nsp.closest('.rev-g') && nsp.closest('.rev-g').querySelector('.rev-err'); if (e) { e.style.color = '#4B5563'; e.textContent = 'Rien n’est enregistré : ces lignes restent à chercher.'; } return; }
      const b = t.closest('[data-rev-dec]');
      if (!b || b.dataset.revEnCours) return;
      const decision = b.getAttribute('data-rev-dec') === 'valeur' ? String(b.getAttribute('data-rev-valeur') || '') : { ...(racine.ComptaVues.papiersDecisions || {}), ...DEC_ENTREE }[b.getAttribute('data-rev-dec')]; // D370
      if (!decision) return;
      const err = b.closest('.rev-g') && b.closest('.rev-g').querySelector('.rev-err');
      if (b.dataset.revEtat !== 'confirmer') {
        document.querySelectorAll('[data-rev-etat="confirmer"]').forEach((x) => { x.dataset.revEtat = ''; x.textContent = x.dataset.revTexte || x.textContent; x.style.background = ''; x.style.color = ''; });
        b.dataset.revTexte = b.textContent; b.dataset.revEtat = 'confirmer'; b.textContent = `Confirmer : ${b.dataset.revTexte}`; b.style.background = '#1A1C21'; b.style.color = '#fff';
        if (err) err.textContent = '';
        return;
      }
      const ent = b.getAttribute('data-rev-ent') || '', an = Number(b.getAttribute('data-rev-an'));
      const cles = String(b.getAttribute('data-rev-cles') || '').split('\n').filter(Boolean);
      let libs = {}; try { libs = JSON.parse(b.getAttribute('data-rev-libs') || '{}') || {}; } catch { libs = {}; }
      b.dataset.revEnCours = '1';
      let faites = 0;
      try {
        // sociétés : paquets de 24 (la route vérifie tout le paquet avant d'écrire) ; location meublée : ligne à ligne
        const paquets = ent === 'lmnp' ? cles.map((c) => [c]) : Array.from({ length: Math.ceil(cles.length / 24) }, (_, i) => cles.slice(i * 24, i * 24 + 24));
        for (const p of paquets) {
          b.textContent = `Envoi ${faites + 1} sur ${cles.length}…`;
          const url = ent === 'lmnp' ? '/api/lmnp-decision' : '/api/gestion-decision';
          const corps = ent === 'lmnp' ? { an, cle: p[0], decision, ...(libs[p[0]] ? { libelle: libs[p[0]] } : {}) } : { societe: ent, an, cles: p, decision, ...(p.some((c) => libs[c]) ? { libelles: Object.fromEntries(p.filter((c) => libs[c]).map((c) => [c, libs[c]])) } : {}) };
          const r = await fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
          const j = await r.json().catch(() => ({}));
          if (r.status === 401) throw new Error('reconnecte-toi (mot de passe Mon QG), puis réessaie');
          if (!r.ok || j.erreur) throw new Error(j.erreur || j.message || `erreur ${r.status}`);
          faites += p.length;
        }
        location.reload();
      } catch (e) {
        delete b.dataset.revEnCours; b.dataset.revEtat = ''; b.textContent = b.dataset.revTexte || b.textContent; b.style.background = ''; b.style.color = '';
        if (err) err.textContent = `${faites} sur ${cles.length} enregistrée(s). Arrêt : ${String((e && e.message) || e)}.`;
      }
    });
  }
})(typeof window !== 'undefined' ? window : globalThis);
