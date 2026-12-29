// Page « Valider l'année » (lots valider-ecran-1 et 3 ; écrans 2 et 3 de la maquette validée le 28/12/2026) : règles pures, sans page ni réseau.
// Aucun nombre calculé ici : lignes, raisons, papiers et montants viennent de /api/home?op=valider-annee (compta/preuves/valider-annee.js).
// Montants en centimes. Adresse, entités et dates : public/grand-livre-regles.js, chargé avant. Cas : docs/lancements/LOT-valider-ecran-1.json.
(function (racine) {
  const G = racine.GrandLivre, F = racine.SansJustificatif;
  const objet = (x) => !!x && typeof x === 'object' && !Array.isArray(x), entier = Number.isSafeInteger, texte = (x) => typeof x === 'string', plein = (x) => texte(x) && x.trim() !== '', nb = (x) => entier(x) && x >= 0;
  const jourOk = (x) => texte(x) && /^\d{4}-\d\d-\d\d$/.test(x) && !Number.isNaN(Date.parse(`${x}T00:00:00Z`)) && new Date(`${x}T00:00:00Z`).toISOString().startsWith(x);
  const A_FINIR = 'compte d\'attente, recherche du papier à faire'; // ce que rend compta/preuves/journal-validable.js

  const lignesOk = (l) => l === null || (objet(l) && [l.total, l.a_prouver, l.reprises, l.prouvees].every(nb) && l.a_prouver + l.reprises + l.prouvees === l.total);
  const raisonOk = (x) => objet(x) && [x.texte, x.ou, x.champ, x.exige, x.vu].every(plein) && (x.nombre === null || nb(x.nombre));
  const groupeOk = (g, id) => objet(g) && g.id === id && plein(g.titre) && texte(g.sous) && Array.isArray(g.raisons) && g.raisons.every(raisonOk) && g.points === g.raisons.length;
  function papiersOk(p) {
    if (!objet(p) || !plein(p.phrase) || !Array.isArray(p.motifs) || !p.motifs.every((m) => objet(m) && plein(m.vu) && nb(m.nombre) && entier(m.montant)) || !Array.isArray(p.non_mesures) || !p.non_mesures.every((m) => objet(m) && plein(m.vu))) return false;
    return p.mesure === 'non-mesure' ? p.nombre === null && p.montant === null : (p.mesure === 'mesure' || p.mesure === 'au-moins') && nb(p.nombre) && entier(p.montant);
  }
  /** les quatre contrôles, chacun une fois ; seul « emprunts » peut être sans objet */
  const CONTROLES = ['banque', 'equilibre', 'emprunts', 'expert'];
  const controlesOk = (l) => Array.isArray(l) && l.length === CONTROLES.length && l.every((x, i) => objet(x) && x.id === CONTROLES[i] && plein(x.texte) && (x.juste === true || (x.juste === false && x.id === 'emprunts')));
  const heureOk = (x) => texte(x) && !Number.isNaN(Date.parse(x)) && new Date(x).toISOString() === x;
  /** réponse utilisable de la route, ou null : jamais montrée en partie ; « pret » : seulement avec l'heure du contrôle, aucun point et des lignes comptées @param {any} j @param {{ entite: string, an: number }} o */
  function lire(j, { entite, an }) {
    if (!objet(j) || j.an !== an || !texte(j.entite) || j.entite.toLowerCase() !== entite.toLowerCase() || !texte(j.maj) || Number.isNaN(Date.parse(j.maj)) || !lignesOk(j.lignes) || !Array.isArray(j.groupes)) return null;
    if (j.etat === 'valide') return !jourOk(j.valide_le) || j.groupes.length ? null : j.papiers === undefined ? { ...j, papiers: null } : j.papiers === null || papiersOk(j.papiers) ? j : { ...j, papiers: null, papiers_illisibles: true };
    if (j.controle_le !== undefined && j.controle_le !== null && !heureOk(j.controle_le)) return null;
    if (j.calcul !== undefined && !/^[0-9a-f]{64}$/.test(j.calcul)) return null;
    if (j.etat === 'pret') return controlesOk(j.controles) && nb(j.choix) && j.controle_le && j.valide_le === null && j.lignes !== null && j.groupes.length === 2 && groupeOk(j.groupes[0], 'reponse') && groupeOk(j.groupes[1], 'appli') && !(j.groupes[0].points + j.groupes[1].points) && papiersOk(j.papiers) ? j : null;
    if (j.etat !== 'bloque' || j.valide_le !== null || j.groupes.length !== 2 || !groupeOk(j.groupes[0], 'reponse') || !groupeOk(j.groupes[1], 'appli') || !(j.groupes[0].points + j.groupes[1].points)) return null;
    return j.papiers === null ? (j.lignes === null ? j : null) : papiersOk(j.papiers) ? j : null;
  }
  /** journal à recalculer : rien n'a été jugé, ni lignes ni papiers rendus */
  const perime = (v) => v.etat === 'bloque' && v.lignes === null && v.papiers === null;

  /** parts de la barre, dans l'ordre de la légende ; une part à zéro n'existe pas */
  const parts = (l) => [['v', l.prouvees, 'prouvées selon le journal', 'prouvée selon le journal'], ['b', l.reprises, 'reprises de l’an dernier', 'reprise de l’an dernier'], ['o', l.a_prouver, 'sans preuve', 'sans preuve']]
    .filter(([, n]) => n > 0).map(([couleur, n, plusieurs, une]) => ({ couleur, nombre: n, dit: `${nombre(n)} ${n > 1 ? plusieurs : une}` }));
  const points = (g) => `${nombre(g.points)} point${g.points > 1 ? 's' : ''}`;
  const lignes = (n) => `${nombre(n)} ligne${n > 1 ? 's' : ''}`;

  /** groupe « Papier attendu » ; null s'il n'est pas rendu. tete : à côté du titre ; motifs : une ligne chacun ; dits : phrases sous les motifs @param {any} v */
  function papiers(v) {
    const p = v.papiers;
    if (!p) return null;
    const aFinir = v.groupes.some((g) => g.raisons.some((x) => x.vu === A_FINIR)), motifs = [...p.motifs.filter((m) => m.nombre > 0).map((m) => ({ texte: m.vu, nombre: lignes(m.nombre), montant: F.eur(m.montant) })), ...p.non_mesures.map((m) => ({ texte: m.vu, nombre: '', montant: 'montant non mesuré' }))];
    if (p.mesure === 'non-mesure') return { tete: 'Pas mesuré', motifs, dits: ['Un papier attendu ne bloque pas.'] };
    if (p.nombre > 0) return { tete: `${p.mesure === 'au-moins' ? 'au moins ' : aFinir ? 'déjà comptés : ' : ''}${lignes(p.nombre)} · ${F.eur(p.montant)}`, motifs, dits: [...(aFinir ? ['Recherche des papiers pas finie.'] : []), p.phrase] };
    const vide = p.mesure === 'au-moins' ? 'Pas encore compté en entier' : aFinir ? 'Recherche des papiers pas finie' : p.non_mesures.length ? '' : 'Aucune ligne comptée en papier attendu';
    return { tete: '', motifs, dits: [vide ? `${vide}.` : '', 'Un papier attendu ne bloque pas.'].filter(Boolean) };
  }
  /** la page du grand livre refuse un journal à recalculer, et ne lit pas encore la validation de la location meublée */
  const lienGrandLivre = (v, { entite }) => entite !== G.LMNP || (v.etat !== 'valide' && !perime(v));

  const adresse = (recherche, aujourdhui) => { const a = G.adresse(recherche, aujourdhui); return { ...a, refus: a.refus && !a.refus.startsWith('Année') ? 'Pas d’année à valider pour cette entité.' : a.refus }; };
  const route = ({ entite, an }) => `/api/home?op=valider-annee&e=${encodeURIComponent(entite)}&an=${an}`;
  /** nombre écrit avec une espace entre les milliers */
  const nombre = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, '\u202f');
  /** écran « prêt » (lot valider-ecran-3) : phrases de la maquette validée ; @param {any} v @param {number} an */
  const effet = (an) => [`Les écritures de ${an} sont figées : elles ne changent plus.`, 'Un papier retrouvé après se note à part, par une correction datée. Rien n’est effacé.', 'Rien n’est envoyé aux impôts.'];
  /** ce que le clic envoie : le calcul reçu à l'affichage ; null = bouton grisé. Le serveur relit tout @param {any} v @param {{ entite: string, an: number }} o */
  const demande = (v, { entite, an }) => (v && v.etat === 'pret' && entite === G.LMNP && v.calcul ? { e: entite, an, calcul: v.calcul } : null);
  const DOUTE = 'On ne sait pas encore si la validation est enregistrée.';
  /** phrase à montrer quand la relecture ne dit pas « validée » ; r : réponse du clic, null = perdue @param {{ statut: number, corps: any } | null} r */
  const apresClic = (r) => (r && r.statut !== 200 && objet(r.corps) && r.corps.code !== 'a-verifier' && plein(r.corps.code) && plein(r.corps.message) ? r.corps.message : DOUTE);
  /** année validée, mais pas le journal que la personne vient de confirmer : à dire même sur une année « Validée » */
  const autreCalcul = (r) => !!r && objet(r.corps) && r.corps.code === 'deja-autre-calcul';
  /** sous le bouton, avant tout clic */
  const sousBouton = (v, o) => (v.etat !== 'pret' ? 'Possible quand les deux premiers groupes sont vides. Un papier attendu ne bloque pas.' : demande(v, o) ? 'L’appli demande une confirmation. C’est définitif.' : o.entite === G.LMNP ? 'Journal non identifié : validation impossible.' : 'Valider une société n’est pas encore possible.');
  /** heure du dernier calcul complet ; société : la nuit, relevés et papiers ne sont pas relus, la phrase le dit (lot valider-societe-1) */
  const controle = (v, { entite }) => (entite === G.LMNP ? `Contrôlé en entier le ${G.quand(v.controle_le)}` : `Recalculé le ${G.quand(v.controle_le)}, avec les papiers déjà lus`);
  const choix = (v) => (v.choix > 0 ? `${nombre(v.choix)} dépense${v.choix > 1 ? 's' : ''} sans facture tranchée${v.choix > 1 ? 's' : ''} par choix écrit, comptée${v.choix > 1 ? 's' : ''} ou non.` : '');
  const api = { DOUTE, demande, apresClic, autreCalcul, sousBouton, lire, effet, controle, choix, nombre, perime, parts, points, papiers, lienGrandLivre, adresse, route, jour: F.dateFr, quand: G.quand, entites: G.entites, initiales: G.initiales, LMNP: G.LMNP };
  racine.ValiderAnnee = api;
})(typeof window === 'undefined' ? globalThis : window);
