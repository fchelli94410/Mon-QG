// Écran « Justificatifs manquants » (lot SJ-3 ; maquette validée le 23/12/2026) : /sans-justificatif?an=<année>.
// Une dépense à la fois : valider sans justificatif, ne pas compter ou plus tard ; tout choix se voit et s'annule dans la liste.
// Lot SJ-5 : les dépenses validables d'abord, seules comptées ; les autres derrière le lien « Autres dépenses ».
// Lot choix-groupe-2 : ?d=<ligne> ouvre cette dépense seule, puis revient à l'écran des groupes (/justificatifs).
// Règles pures : public/sans-justificatif-regles.js ; route : api/_compta_sans_justificatif.js. L'écran n'avance qu'après la réponse du
// serveur ; une réponse perdue se dit « non confirmée » ; après un choix, les anciens totaux ne sont plus jamais montrés.
(function () {
  const R = window.SansJustificatif, app = document.getElementById('app'), voulue = new URLSearchParams(location.search).get('an') || '', seule = new URLSearchParams(location.search).get('d') || '';
  const aujourdhui = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const an = Number(/^20\d\d$/.test(voulue) ? voulue : aujourdhui().slice(0, 4));
  const API = '/api/home?op=sans-justificatif', RETOUR = `/compta?e=lmnp&o=2&an=${an}`, VERROU = 600, ATTENTE_MAX = 21000;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
  const svg = (d, t = 20) => `<svg width="${t}" height="${t}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const IC = { retour: '<path d="M15 5l-7 7 7 7"/>', oui: '<path d="M5 13l4 4L19 7"/>', info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8v.01"/>' };
  const RISQUE = 'En cas de contrôle, l’administration fiscale peut la refuser.';

  /** vue : dernière réponse lue ; ecran : depense, choix, fin, liste, verifier, papiers ; partie : groupe montré, valider ou autres */
  const S = { vue: /** @type {any} */ (null), ecran: 'depense', partie: 'valider', d: /** @type {any} */ (null), saisie: { bien: null, nature: null, annee: null }, passees: new Set(), tranchees: new Set(), dernier: /** @type {any} */ (null), confirme: '', message: /** @type {any} */ (null) };
  const refus = new Set(); // « dépense|code » déjà refusés une fois
  /** connues : dépenses vues dans la file pendant la visite, avec leur dernier groupe lu ; aRelire : une réponse tardive est arrivée */
  const connues = new Map();
  let aRelire = false, verrou = 0, lecture = 0, envoi = /** @type {any} */ (null), nouveau = true;
  /** listes ouvertes par un bouton */
  const LISTES = ['liste', 'verifier', 'papiers'];
  const restantes = () => (seule ? R.file(S.vue, new Set()).filter((d) => d.id === seule) : R.file(S.vue, S.passees, S.partie)), autrePartie = () => (S.partie === 'valider' ? 'autres' : 'valider');
  /** dépenses non tranchées de l'autre groupe, « plus tard » comprises */
  const enFace = () => (seule ? [] : R.file(S.vue, new Set(), autrePartie()));
  const NOMS = { valider: 'Dépenses à valider', autres: 'Autres dépenses' };
  /** dépenses de cet ensemble qui sont du groupe montré @param {Set<string>} e */
  const duGroupe = (e) => [...e].filter((id) => connues.get(id) === S.partie);
  const choisir = () => { S.vue.depenses = (S.vue.depenses || []).filter((x) => !S.tranchees.has(x.id)); };

  // ——— lecture
  /** relit la liste ; rend faux si elle n'est pas lue (dit à l'écran) ou si un envoi est parti entre-temps */
  async function charger() {
    const moi = ++lecture, arret = new AbortController(), minuteur = setTimeout(() => arret.abort(), ATTENTE_MAX);
    try {
      const r = await fetch(`${API}&an=${an}`, { credentials: 'same-origin', cache: 'no-store', signal: arret.signal }), j = await r.json().catch(() => null);
      if (moi !== lecture) return false;
      if (arret.signal.aborted) throw new Error('coupée');
      if (r.status === 401) { app.innerHTML = '<p class="attente">Reconnectez-vous à <a href="/">Mon QG</a>, puis revenez ici.</p>'; return false; }
      if (!r.ok) throw new Error((j && typeof j.message === 'string' && j.message) || `Le serveur a répondu ${r.status}.`);
      const v = R.lire(j, an);
      if (!v) throw new Error('la réponse est illisible.');
      S.vue = v; aRelire = false;
      const entiere = R.file(v, new Set()), file = entiere.map((d) => d.id);
      for (const d of entiere) { if (connues.has(d.id) && connues.get(d.id) !== R.partie(d)) S.passees.delete(d.id); connues.set(d.id, R.partie(d)); } // passée dans l'autre groupe : à regarder là-bas
      if (v.depenses) S.passees = new Set([...S.passees].filter((id) => file.includes(id))); // sortie de la liste : plus « à plus tard »
      if (v.decisions) { const faites = new Set(v.decisions.map((d) => d.id)); S.tranchees = new Set([...connues.keys()].filter((id) => faites.has(id))); S.passees = new Set([...S.passees].filter((id) => !faites.has(id))); if (S.dernier && !v.decisions.some((d) => d.id === S.dernier.d.id && d.choix === S.dernier.choix)) S.dernier = null; } // l'état du serveur, jamais notre compte
      return true;
    } catch (e) {
      if (moi !== lecture) return false;
      const cause = arret.signal.aborted ? 'le serveur met trop de temps à répondre.' : String((e && e.message) || e);
      app.innerHTML = `<div class="attente" role="alert"><p>La liste n’a pas pu être lue : ${esc(cause)}</p><button class="b oui">Réessayer</button><p><a href="${RETOUR}">Retour aux papiers</a></p></div>`;
      const b = /** @type {any} */ (app.querySelector('button')), but = S.ecran;
      b.addEventListener('click', () => { attendre(); relire(but); }, { once: true });
      b.focus();
      return false;
    } finally { clearTimeout(minuteur); }
  }
  const attendre = () => { app.innerHTML = '<p class="attente" role="status">Chargement…</p>'; };
  /** relit puis revient à l'écran voulu, sur la même dépense si elle est encore là ; sans écran voulu : relu en fond, l'écran du moment reste */
  async function relire(/** @type {string | null} */ voulu = 'depense') {
    if (voulu) S.ecran = voulu;
    if (!await charger()) return undefined;
    if (S.message && S.message.de && (S.vue.decisions || []).some((d) => d.id === S.message.de.corps.ligne && d.choix === S.message.de.quoi)) S.message = { d: S.message.d, titre: 'Choix enregistré', texte: '' };
    const but = S.ecran, meme = S.d && restantes().find((x) => x.id === S.d.id);
    if (LISTES.includes(but)) { if (S.d && !meme) S.d = null; return aller(but); }
    const id = S.d && S.d.id, passee = !meme && enFace().some((x) => x.id === id) ? `Elle est maintenant dans « ${NOMS[autrePartie()]} ».` : '';
    if (passee && S.message && S.message.d && S.message.d.id === id) S.message.suite = passee;
    if (!voulu && S.d && !meme && but !== 'fin') S.message = { d: S.d, titre: 'La liste a changé', texte: (S.vue.decisions || []).some((d) => d.id === S.d.id) ? 'Un choix est enregistré pour cette dépense.' : passee || 'Cette dépense n’est plus à choisir ici.' };
    if (meme && but === 'choix') { S.d = meme; const q = R.questions(S.vue, meme); if (!q.biens.some((b) => b.id === S.saisie.bien)) S.saisie.bien = q.choisi; if (!R.refusValider(meme)) return aller('choix'); }
    return montrer(meme || null, true);
  }

  // ——— passages d'un écran à l'autre
  function aller(ecran) { S.ecran = ecran; S.confirme = ''; nouveau = true; verrou = Date.now() + VERROU; dessiner(); const t = /** @type {any} */ (app.querySelector('h2.titre') || app.querySelector('.titre')); if (t) t.focus({ preventScroll: true }); }
  /** la dépense donnée, sinon la première qui reste, sinon l'écran de fin */
  function montrer(d, lue = false) {
    S.d = d || restantes()[0] || null;
    if (!S.d && !lue) { attendre(); return relire(); } // l'écran de fin compte les choix : toujours sur une liste qui vient d'être lue
    return aller(S.d ? 'depense' : 'fin');
  }
  function questionner() { S.message = null; S.dernier = null; S.saisie = { bien: R.questions(S.vue, S.d).choisi, nature: null, annee: null }; aller('choix'); }
  /** quitte l'écran : vers les groupes, tels qu'ils ont été laissés, si une seule dépense a été ouverte */
  function sortir() { if (seule && history.length > 1 && /\/justificatifs\?/.test(document.referrer)) history.back(); else location.href = seule ? `/justificatifs?an=${an}` : RETOUR; }
  function plusTard() { if (seule) return sortir(); S.message = null; S.dernier = null; S.passees.add(S.d.id); return montrer(null); }
  /** les listes sont toujours relues : un choix a pu passer dans un autre onglet, un calcul cette nuit */
  function ouvrir(ecran) { S.message = null; S.dernier = null; attendre(); return relire(ecran); }
  /** montre l'autre groupe, sur une liste relue ; la dépense en cours et le bandeau « Annuler » sont oubliés */
  function changer() { S.partie = autrePartie(); S.d = null; return ouvrir('depense'); }
  function reculer() {
    S.message = null;
    if (S.ecran === 'choix') return montrer(S.d);
    if (LISTES.includes(S.ecran)) return montrer(S.d && restantes().find((x) => x.id === S.d.id));
    if (!seule && S.partie === 'autres') return changer();
    return sortir();
  }

  // ——— envoi : un seul à la fois
  /** x : { corps, d, quoi } ; quoi : compter, ne-pas-compter ou annuler */
  function envoyer(x) {
    if (envoi) return;
    lecture++; S.message = null; S.dernier = null; // une lecture partie avant est ignorée
    envoi = { ...x, essais: 0, sures: 0, recues: 0, fini: false, ferme: false, but: S.ecran };
    dessiner();
    poster(envoi);
  }
  async function poster(x) {
    const moi = ++x.essais, minuteur = setTimeout(() => { if (!x.fini && !x.ferme && moi === x.essais) prevenir(x, R.reponse(0, null)); }, ATTENTE_MAX);
    let statut = 0, j = null;
    try {
      const r = await fetch(API, { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x.corps) });
      j = await r.json().catch(() => null); statut = r.status;
    } catch { statut = 0; }
    clearTimeout(minuteur);
    let r = R.reponse(statut, j);
    x.recues++; if (r.type !== 'incertain') x.sures++;
    if (x.fini || x.ferme) return tardive(x);
    if (x.sures < x.essais) r = R.douter(r); // un autre essai du même envoi a pu passer
    if (r.type === 'ok') { conclure(x); return reussir(x); }
    if (moi !== x.essais) return undefined; // un essai plus récent est en route
    if (r.type === 'refus') { conclure(x); return refuser(x, r); }
    return prevenir(x, r);
  }
  /** réponse arrivée après coup, quelle qu'elle soit : l'état du serveur a pu changer ; relu aussitôt, ou à la fin de l'envoi en cours */
  function tardive(x) {
    if (S.dernier && S.dernier.d.id === x.corps.ligne) S.dernier = null;
    aRelire = true;
    if (S.message && S.message.de === x) S.message = null; // le refus d'une autre dépense reste dit
    if (!envoi) relire(null);
  }
  const conclure = (x) => { x.fini = true; envoi = null; retirerBandeau(); };
  const compter = (x) => {
    const autres = (/** @type {Set<string>} */ e) => [...e].filter((id) => id !== x.corps.ligne);
    S.passees = new Set(autres(S.passees)); S.tranchees = new Set([...autres(S.tranchees), ...(x.quoi === 'annuler' ? [] : [x.corps.ligne])]);
  };
  function reussir(x) {
    if (aRelire) { attendre(); return relire(x.but === 'liste' ? 'liste' : 'depense'); }
    compter(x);
    if (x.quoi === 'annuler') {
      if (x.but === 'liste') { attendre(); return relire('liste'); }
      S.d = x.d; S.vue.depenses = [x.d, ...(S.vue.depenses || []).filter((d) => d.id !== x.d.id)]; // annulée depuis le bandeau : elle revient tout de suite
      return montrer(x.d);
    }
    if (seule) { attendre(); return sortir(); }
    choisir();
    S.dernier = { d: x.d, choix: x.quoi, titre: x.quoi === 'compter' ? 'Sans justificatif' : 'Pas compté' };
    return montrer(null);
  }
  /** dépense visée par un envoi ; annulée depuis la liste : lue dans les choix */
  const visee = (x) => x.d || (S.vue.decisions || []).find((d) => d.id === x.corps.ligne) || null;
  /** refus : liste relue, dépense remontrée ; le même refus une seconde fois = plus tard, dit */
  function refuser(x, r) {
    const cle = `${x.corps.ligne}|${r.code}`, encore = refus.has(cle) && x.quoi !== 'annuler';
    refus.add(cle);
    if (encore) S.passees.add(x.corps.ligne);
    S.message = { d: visee(x), titre: r.titre, texte: r.texte, suite: encore ? 'Cette dépense est remise à plus tard.' : '' };
    attendre();
    return relire(x.quoi === 'annuler' && x.but === 'liste' ? 'liste' : 'depense');
  }
  const retirerBandeau = () => { const b = document.querySelector('.erreur'); if (b) b.remove(); };
  function prevenir(x, r) {
    retirerBandeau();
    const d = document.createElement('div');
    d.className = 'erreur'; d.setAttribute('role', 'alert');
    d.innerHTML = `<b>${esc(r.titre)}</b>${esc(r.texte)}${r.login ? ' <a href="/" target="_blank" rel="noopener">Ouvrir Mon QG</a>' : ''}<div class="duo"><button class="b" data-b="refaire">Réessayer</button><button class="b" data-b="fermer">Fermer</button></div>`;
    document.body.append(d);
    const [refaire, fermer] = d.querySelectorAll('button');
    refaire.focus();
    refaire.addEventListener('click', () => { d.remove(); poster(x); }, { once: true });
    fermer.addEventListener('click', () => {
      d.remove(); x.ferme = true; envoi = null;
      if (r.type === 'incertain') S.message = { de: x, d: visee(x), titre: r.titre, texte: x.recues < x.essais ? 'L’enregistrement peut encore aboutir. La liste montre l’état actuel.' : 'La liste montre l’état actuel.' };
      attendre(); relire(x.but === 'liste' ? 'liste' : 'depense');
    }, { once: true });
  }

  // ——— dessin
  const menu = () => `<nav class="menu" aria-label="Compta"><a href="/compta">‹ Toutes les entités</a>${['Accueil', 'Résultats', 'Papiers', 'Agenda', 'Bilan comptable'].map((t, i) => `<a href="/compta?e=lmnp&amp;o=${i}&amp;an=${an}"${i === 2 ? ' class="on" aria-current="page"' : ''}>${t}</a>`).join('')}<a href="/reglages-compta">Réglages</a></nav>`;
  function haut() {
    const titre = S.ecran === 'liste' ? 'Sans justificatif' : S.ecran === 'verifier' ? 'À vérifier d’abord' : S.ecran === 'papiers' ? 'Papiers attendus' : S.partie === 'autres' ? NOMS.autres : 'Justificatifs manquants', fait = duGroupe(S.tranchees).length + duGroupe(S.passees).length, n = fait + restantes().length, compte = !seule && ['depense', 'choix'].includes(S.ecran);
    return `<div class="haut"><button class="rond" data-a="retour" aria-label="Retour">${svg(IC.retour)}</button><h1${compte ? '' : ' class="titre" tabindex="-1"'}>${titre}</h1><span class="compte">${compte ? `${fait + 1} / ${n}` : ''}</span></div>${compte ? `<div class="barre"><i style="width:${(100 * fait) / n}%"></i></div>` : ''}`;
  }
  /** un message sur une autre dépense que celle affichée la nomme toujours */
  function messageHtml() {
    const m = S.message, d = m && m.d, ici = ['depense', 'choix'].includes(S.ecran) && S.d;
    return m ? `<div class="alerte" role="alert"><b>${esc(m.titre)}</b>${d && !(ici && S.d.id === d.id) ? `<span class="visee">${esc(`${R.libelle(d)}, ${R.eur(Math.abs(d.montant))}, ${R.dateFr(d.date)}`)}</span>` : ''}${esc([m.texte, m.suite].filter(Boolean).join(' '))}</div>` : '';
  }
  const note = (t, ic = 'info') => `<div class="note">${svg(IC[ic])}<span>${esc(t)}</span></div>`;
  const montant = (c) => { const t = R.eur(Math.abs(c)); return `<div class="v${t.length > 12 ? ' long' : ''}">${esc(t)}</div>`; };
  const carte = (d) => `<div class="carte"><div class="n">${esc(R.libelle(d))}</div>${montant(d.montant)}<p>${esc(R.sous(S.vue, d))}</p></div>`;
  const rangs = (l) => `<ul class="lignes">${l.map(([a, b, fort]) => `<li${fort ? ' class="fort"' : ''}><span>${esc(a)}</span><span>${esc(b)}</span></li>`).join('')}</ul>`;
  const bandeau = () => (S.dernier ? `<div class="ann" role="status"><div><span>${esc(S.dernier.titre)}</span><em>${esc(R.libelle(S.dernier.d))}</em></div><button data-a="reprendre">Annuler</button></div>` : '');
  /** accès aux listes, visibles sur chaque dépense */
  function liens() {
    if (seule) return '';
    const v = R.aVerifier(S.vue).length, revoir = R.aRevoir(S.vue).length, choix = (S.vue.decisions || []).length || S.tranchees.size, p = R.papiers(S.vue), n = enFace().length;
    return choix || v || !p || p.length || n ? `<div class="liens">${choix ? '<button class="lien" data-a="liste">Sans justificatif' + (revoir ? ` (${revoir} à revoir)` : '') + '</button>' : ''}${n ? `<button class="lien" data-a="changer">${NOMS[autrePartie()]} (${n})</button>` : ''}${v ? `<button class="lien" data-a="verifier">À vérifier d’abord (${v})</button>` : ''}${!p || p.length ? `<button class="lien" data-a="papiers">Papiers attendus${p ? ` (${p.length})` : ''}</button>` : ''}</div>` : '';
  }

  function ecranDepense(d) {
    const non = R.refusValider(d);
    return `<div class="q">${messageHtml()}${carte(d)}<section><p class="st">Recherche effectuée</p>${rangs(R.recherche(d, aujourdhui()))}</section>
      <section><h2 class="titre" tabindex="-1">Justificatif disponible ?</h2>${non ? `<div class="alerte"><b>Validation sans justificatif impossible</b>Raison : ${esc(non)}.</div>` : note(`Sans justificatif, la dépense est comptée à part. ${RISQUE}`)}</section>
      <p class="gris">Justificatif ajouté depuis l’accueil (bouton « + ») : la dépense reste ici jusqu’au calcul suivant.</p></div>
      <div class="bas">${bandeau()}<button class="b oui" data-a="ajouter">Ajouter le justificatif</button>${non ? '' : '<button class="b" data-a="valider1">Valider sans justificatif</button>'}<div class="duo"><button class="b" data-a="ne-pas">Ne pas compter</button><button class="b" data-a="tard">Plus tard</button></div>${liens()}</div>`;
  }
  function ecranChoix(d) {
    const q = R.questions(S.vue, d), s = S.saisie, manque = R.manque(S.vue, d, s), puce = (champ, v, t) => `<button class="puce" data-a="dire" data-c="${champ}" data-v="${esc(v)}" aria-pressed="${s[champ] === v}">${esc(t)}</button>`;
    return `<div class="q">${carte(d)}
      <section><h2 class="titre" tabindex="-1">Logement concerné</h2>${q.refus ? `<div class="alerte">${esc(q.refus)}</div>` : `<div class="puces">${q.biens.map((b) => puce('bien', b.id, b.nom)).join('')}</div>`}</section>
      <section><h2>Nature de la dépense</h2><div class="puces">${q.natures.map((n) => puce('nature', n.id, n.lib)).join('')}</div><p class="gris">Meuble, travaux importants ou autre : ne pas compter, la facture est nécessaire.</p></section>
      <section><h2>Année concernée</h2><div class="puces">${puce('annee', 'ouverte', String(an))}${puce('annee', 'autre', 'Une autre année')}</div>${s.annee === 'autre' ? `<div class="alerte" role="status">Seule une dépense de ${an} peut être validée ici.</div>` : ''}</section>
      ${note(`La dépense sera comptée à part. Une déclaration déjà déposée n’est pas modifiée.`)}</div>
      <div class="bas"><p class="aide">${manque.length ? `À préciser : ${esc(manque.join(', '))}.` : RISQUE}</p><button class="b oui" data-a="valider2"${R.pret(S.vue, d, s) ? '' : ' disabled'}>Valider sans justificatif</button><div class="duo"><button class="b" data-a="ne-pas">Perso ou inconnu</button><button class="b" data-a="tard">Plus tard</button></div></div>`;
  }
  function ecranFin() {
    if (seule && S.vue.depenses) return `<div class="fin">${messageHtml()}<h2 class="titre" tabindex="-1">Rien à choisir ici</h2><p>${(S.vue.decisions || []).some((d) => d.id === seule) ? 'Un choix est déjà enregistré pour cette dépense.' : `${((d) => (d ? `Choix impossible pour cette dépense : ${esc(R.raison(d.code))}.` : 'Cette dépense n’est plus dans la liste.'))(S.vue.depenses.find((d) => d.id === seule))}`}</p></div><div class="bas"><button class="b oui" data-a="quitter">Retour aux groupes</button></div>`;
    const v = S.vue, liste = v.depenses !== null, n = duGroupe(S.passees).length, t = duGroupe(S.tranchees).length, face = enFace().length, bloquees = R.aVerifier(v).length, revoir = R.aRevoir(v).length, papiers = R.papiersDits(v), majAppli = v.code === 'appli-mise-a-jour';
    const titre = !liste ? 'Liste indisponible' : majAppli || n || face || bloquees || revoir || papiers || !v.decisions ? 'Rien d’autre à choisir' : v.decisions.length ? 'C’est terminé' : 'Aucun justificatif manquant';
    const textes = !liste ? [R.etat(v.code), papiers].filter(Boolean) : [t ? `${R.pl(t, 'choix').replace('choixs', 'choix')} ${t > 1 ? 'enregistrés' : 'enregistré'}.` : '', majAppli ? 'La liste et les comptes seront refaits au prochain calcul.' : v.code === 'choix-a-calculer' ? 'Les comptes seront refaits au prochain calcul.' : '', n ? `${R.pl(n, 'dépense')} ${n > 1 ? 'remises' : 'remise'} à plus tard : rien n’est enregistré pour ${n > 1 ? 'elles' : 'elle'}.` : '', !face ? '' : S.partie === 'valider' ? `${R.pl(face, 'autre dépense')} ne ${face > 1 ? 'peuvent pas être validées' : 'peut pas être validée'} sans justificatif.` : `${R.pl(face, 'dépense')} ${face > 1 ? 'peuvent être validées' : 'peut être validée'} sans justificatif.`, bloquees ? `${R.pl(bloquees, 'dépense')} à vérifier d’abord.` : '', revoir ? `${revoir} choix à revoir dans « Sans justificatif » : pas pris en compte.` : '', papiers].filter(Boolean);
    return `<div class="fin">${messageHtml()}<h2 class="titre" tabindex="-1">${titre}</h2>${textes.map((x) => `<p>${esc(x)}</p>`).join('')}</div>
      <div class="bas">${bandeau()}<button class="b oui" data-a="quitter">${seule ? 'Retour aux groupes' : 'Retour aux papiers'}</button>${liste && n ? `<button class="b" data-a="revoir">Revoir ${n > 1 ? `les ${n} dépenses` : 'la dépense'}</button>` : ''}${liens()}</div>`;
  }
  function chiffres() {
    const t = R.totaux(S.vue), points = t.phrase ? [] : R.reserves(S.vue.reserves);
    if (t.phrase) return `<div class="carte"><p>${esc(t.phrase)}</p></div>`;
    return `<div class="carte"><p>Sans justificatif en ${an}, ${R.pl(t.nombre, 'paiement')}</p><div class="v${R.eur(t.sans).length > 12 ? ' long' : ''}">${esc(R.eur(t.sans))}</div>${rangs([['Prouvé', R.eur(t.prouve)], ['Total avec les deux', R.eur(t.deux), true], ...(t.reste ? [['Autres charges encore à prouver', R.eur(t.reste)]] : [])])}<p>Totaux du dernier calcul.</p>${points.length ? `<details><summary>Totaux incomplets : ${R.pl(points.length, 'point')}</summary><ul>${points.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></details>` : ''}</div>`;
  }
  function ecranListe() {
    const g = R.groupes(S.vue, aujourdhui()), illisible = S.vue.decisions === null;
    return `<div class="q">${messageHtml()}${chiffres()}${g.map((x) => `<section class="groupe"><h2 class="st" style="font-size:16px">${x.titre}</h2>${x.lignes.map((l) => `<div class="o"><div><b>${esc(l.nom)}</b><small>${esc([R.eur(l.montant), l.sous].filter(Boolean).join(', '))}</small>${l.note ? `<small class="a">${esc(l.note)}</small>` : ''}</div><button data-a="annuler" data-id="${esc(l.id)}"${S.confirme === l.id ? ' class="sur"' : ''} aria-label="${S.confirme === l.id ? 'Confirmer l’annulation' : 'Annuler'} : ${esc(l.nom)}">${S.confirme === l.id ? 'Confirmer' : 'Annuler'}</button></div>`).join('')}</section>`).join('')}
      ${g.length ? note('Si le justificatif est retrouvé, il remplace la validation.', 'oui') : illisible ? '' : '<p class="gris">Aucun choix enregistré.</p>'}</div>
      <div class="bas"><button class="b oui" data-a="retour">Retour à la liste</button></div>`;
  }
  const ecranVerifier = () => `<div class="q"><p class="gris">${R.aVerifier(S.vue).length ? 'Ces dépenses ne peuvent pas encore être tranchées ici.' : 'Aucune dépense à vérifier.'}</p><section>${R.aVerifier(S.vue).map((d) => `<div class="o"><div><b>${esc(R.libelle(d))}</b><small>${esc(`${R.eur(Math.abs(d.montant))}, ${R.dateFr(d.date)}`)}</small><small class="a">Raison : ${esc(R.raison(d.code))}.</small></div></div>`).join('')}</section></div>
      <div class="bas"><button class="b oui" data-a="retour">Retour à la liste</button></div>`;

  /** lot A58q : ce que le contrôle de l'année attend encore, par logement ; aucun geste ici */
  function ecranPapiers() {
    const l = R.papiers(S.vue);
    return `<div class="q"><p class="gris">${!l ? `Les papiers de ${an} ne sont pas encore contrôlés.` : l.length ? `Encore à prouver en ${an}. Liste du dernier calcul.` : 'Aucun papier attendu.'}</p><section>${(l || []).map((x) => `<div class="o entier"><div><b>${esc(x.papier)}</b><small>${esc(x.pour)}</small><small class="a">${esc(x.detail)}</small></div></div>`).join('')}</section></div>
      <div class="bas"><button class="b oui" data-a="retour">Retour à la liste</button></div>`;
  }

  function dessiner() {
    const zone = app.querySelector('.q'), ou = zone && !nouveau ? zone.scrollTop : 0, actif = document.activeElement instanceof HTMLElement ? document.activeElement.dataset : {}, garde = nouveau ? null : { a: actif.a, v: actif.v, id: actif.id };
    nouveau = false;
    const corps = { depense: () => ecranDepense(S.d), choix: () => ecranChoix(S.d), fin: ecranFin, liste: ecranListe, verifier: ecranVerifier, papiers: ecranPapiers }[S.ecran]();
    app.innerHTML = `<div class="ecran">${menu()}<main class="panneau"${envoi ? ' aria-busy="true"' : ''}>${haut()}${corps}</main></div>`;
    if (ou) /** @type {any} */ (app.querySelector('.q')).scrollTop = ou;
    if (envoi) app.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    else if (garde && garde.a) { const b = [...app.querySelectorAll('[data-a]')].find((x) => { const y = /** @type {HTMLElement} */ (x).dataset; return y.a === garde.a && y.v === garde.v && y.id === garde.id; }); if (b) /** @type {HTMLElement} */ (b).focus({ preventScroll: true }); }
  }

  // ——— gestes
  function faire(/** @type {any} */ b) {
    const a = b.dataset.a;
    if (Date.now() < verrou || envoi) return undefined;
    if (a !== 'annuler' && S.confirme) S.confirme = '';
    if (a === 'retour') return reculer();
    if (a === 'quitter') return sortir();
    if (a === 'ajouter') { location.href = '/'; return undefined; } // dépôt existant : bouton « + » de l'accueil
    if (a === 'valider1') return questionner();
    if (a === 'tard') return plusTard();
    if (LISTES.includes(a)) return ouvrir(a);
    if (a === 'changer') return changer();
    if (a === 'revoir') { for (const id of duGroupe(S.passees)) S.passees.delete(id); refus.clear(); return montrer(null); }
    if (a === 'dire') { S.saisie[b.dataset.c] = b.dataset.v; return dessiner(); }
    if (a === 'valider2') return R.pret(S.vue, S.d, S.saisie) ? envoyer({ corps: R.corpsChoix(an, S.d, S.saisie), d: S.d, quoi: 'compter' }) : undefined;
    if (a === 'ne-pas') return envoyer({ corps: R.corpsChoix(an, S.d, null), d: S.d, quoi: 'ne-pas-compter' });
    if (a === 'reprendre') return envoyer({ corps: R.corpsAnnuler(an, S.dernier.d.id), d: S.dernier.d, quoi: 'annuler' });
    if (a === 'annuler') {
      const id = b.dataset.id;
      if (S.confirme !== id) { S.confirme = id; verrou = Date.now() + VERROU; return dessiner(); }
      S.confirme = '';
      return envoyer({ corps: R.corpsAnnuler(an, id), d: null, quoi: 'annuler' });
    }
    return undefined;
  }
  document.addEventListener('click', (ev) => {
    const b = ev.target instanceof Element ? ev.target.closest('[data-a]') : null;
    if (b && !(/** @type {any} */ (b).disabled)) return faire(b);
    if (S.confirme && !envoi) { S.confirme = ''; dessiner(); } // appui ailleurs : « Confirmer » redevient « Annuler »
    return undefined;
  });
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && ev.repeat) ev.preventDefault(); }); // touche tenue : un seul appui
  addEventListener('pageshow', (ev) => { if (ev.persisted) location.reload(); });

  relire();
})();
