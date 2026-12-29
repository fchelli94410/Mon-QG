// Page « Grand livre » (lot grand-livre-page-2 ; maquette validée le 28/12/2026) : règles pures, sans page ni réseau.
// Aucun montant calculé ici : comptes, soldes, totaux après chaque ligne, nombres et lignes de relevé viennent de
// /api/home?op=grand-livre-lmnp ou op=grand-livre-entite (compta/faits/grand-livre.js). Montants en centimes, dates AAAA-MM-JJ.
// Formats et phrases des réserves : public/sans-justificatif-regles.js, chargé avant. Cas : docs/lancements/LOT-grand-livre-page-2.json.
(function (racine) {
  const F = racine.SansJustificatif, A_PROUVER = 'à prouver', REPRIS = 'repris de N-1, jamais une preuve', LMNP = 'lmnp', PAGE = 100;
  const objet = (x) => !!x && typeof x === 'object' && !Array.isArray(x), entier = Number.isSafeInteger, texte = (x) => typeof x === 'string', nul = (x) => x === null || texte(x);
  const nb = (x) => entier(x) && x >= 0, net = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const pl = (n, m) => `${n} ${m}${n > 1 ? 's' : ''}`;

  /** réponse utilisable de la route, ou null : jamais montrée en partie @param {any} j @param {{ entite: string, an: number }} o */
  function lire(j, { entite, an }) {
    if (!objet(j) || j.code !== null || j.an !== an || (entite !== LMNP && net(j.entite) !== net(entite)) || !texte(j.statut) || !texte(j.maj) || Number.isNaN(Date.parse(j.maj))) return null;
    if (![j.lignes, j.a_prouver, j.ecritures_refusees, j.releves_illisibles].every(nb) || !Array.isArray(j.comptes) || !j.comptes.length || !Array.isArray(j.reserves) || !j.reserves.every(objet) || !Array.isArray(j.limites) || !j.limites.every(texte) || !objet(j.releves)) return null;
    if (!Object.values(j.releves).every((r) => objet(r) && texte(r.date) && texte(r.compte) && entier(r.debit) && entier(r.credit))) return null;
    // papiers par écriture : exigés pour la location meublée ; société : absents (« pas encore montré ici ») ou entiers, clé du document sans rien autour
    const lienOk = entite === LMNP ? (p) => texte(p.id) && /^[A-Za-z0-9!_-]{1,80}$/.test(p.id) : (p) => texte(p.doc) && /^doc:[0-9a-f]{64}:[A-Za-z0-9._-]{1,40}$/.test(p.doc);
    const papierOk = (p) => objet(p) && (p.id === undefined && p.doc === undefined ? texte(p.dit) && p.dit !== '' : lienOk(p) && nul(p.nom)), papiersOk = (l) => (entite !== LMNP && j.papiers === undefined) || (Object.hasOwn(j.papiers, l.num) && Array.isArray(j.papiers[l.num]) && j.papiers[l.num].length > 0 && j.papiers[l.num].every(papierOk));
    if ((entite === LMNP || j.papiers !== undefined) && !objet(j.papiers)) return null;
    const ligneOk = (l) => objet(l) && texte(l.date) && F.dateFr(l.date) !== '' && texte(l.num) && texte(l.origine) && texte(l.libelle) && texte(l.statut) && nul(l.raison) && nul(l.reference) && nul(l.tiers) && [l.debit, l.credit, l.solde].every(entier) && papiersOk(l);
    return j.comptes.every((c) => objet(c) && texte(c.compte) && nul(c.intitule) && entier(c.solde) && nb(c.a_prouver) && Array.isArray(c.lignes) && c.nb_lignes === c.lignes.length && c.lignes.every(ligneOk)) ? j : null;
  }

  /** solde lu : montant sans signe et sens */
  const solde = (s) => ({ montant: F.eur(Math.abs(s)), sens: s > 0 ? 'débit' : s < 0 ? 'crédit' : 'soldé' });
  /** débit et crédit lus d'une ligne ; les deux remplis ou négatifs : montrés tels quels, jamais compensés */
  function mouvement(l) {
    if (l.debit && !l.credit) return { montant: F.eur(l.debit), sens: 'débit' };
    if (l.credit && !l.debit) return { montant: F.eur(l.credit), sens: 'crédit' };
    if (!l.debit && !l.credit) return { montant: F.eur(0), sens: '' };
    return { montant: `${F.eur(l.debit)} débit, ${F.eur(l.credit)} crédit`, sens: '' };
  }
  const intitule = (c) => c.intitule || 'intitulé non lu';
  const jour = (d) => F.dateFr(d).replace(/ \d{4}$/, '');
  /** état d'une ligne : seulement ce qui n'est pas « prouvé » au journal ; « prouvé » n'est jamais écrit, la pièce n'est pas contrôlée ici */
  const etat = (l) => (l.statut === A_PROUVER ? 'sans preuve' : l.statut === REPRIS ? 'repris de l’an dernier' : '');
  const sousCompte = (c, montrees = c.nb_lignes) => [montrees === c.nb_lignes ? pl(c.nb_lignes, 'ligne') : `${pl(montrees, 'ligne')} montrée${montrees > 1 ? 's' : ''} sur ${c.nb_lignes}`, c.a_prouver ? `${c.a_prouver} sans preuve` : ''].filter(Boolean).join(', ');

  /** ligne du relevé de l'écriture : seulement celle rendue par la route */
  function banque(g, l) {
    const r = Object.hasOwn(g.releves, l.num) ? g.releves[l.num] : null;
    if (r) { const m = mouvement(r); return `${jour(r.date)}, ${m.montant}${m.sens ? `, ${m.sens}` : ''} au compte ${r.compte}`; }
    if (l.origine === 'ligne de relevé') return 'ligne de relevé à revoir';
    return l.origine === 'à-nouveau' ? 'repris au 1er janvier' : 'pas encore montrée ici';
  }
  /** numéro d'écriture → comptes touchés, dans l'ordre des comptes @param {any} g */
  function parEcriture(g) {
    const m = new Map();
    for (const c of g.comptes) for (const l of c.lignes) { if (!m.has(l.num)) m.set(l.num, new Set()); m.get(l.num).add(c); }
    return m;
  }
  /** autres comptes de la même écriture, chacun une fois ; trois au plus, puis leur nombre */
  function enFace(index, c, l) {
    const autres = [...(index.get(l.num) || [])].filter((x) => x !== c), dits = autres.slice(0, 3).map((x) => `${x.compte} · ${intitule(x)}`);
    if (!autres.length) return ['même compte'];
    return autres.length > 3 ? [...dits, `et ${pl(autres.length - 3, 'autre')}`] : dits;
  }
  /** papiers de l'écriture : texte, ou { lien, texte } pour un fichier ouvrable ; « Papier » est déjà écrit devant @param {string} [entite] identifiant de la société, tel que la page le porte */
  const lienDe = (g, p, entite) => (p.doc ? `/api/compta-etat?s=${encodeURIComponent(entite)}&an=${g.an}&vue=piece-doc&doc=${encodeURIComponent(p.doc)}` : `/api/home?op=pieces-ouvrir&id=${encodeURIComponent(p.id)}`);
  const papiers = (g, l, entite) => (!g.papiers ? ['pas encore montré ici'] : g.papiers[l.num].map((p) => (p.id || p.doc ? { lien: lienDe(g, p, entite), texte: p.nom || 'ouvrir le document' } : p.dit.replace(/^papiers? /, ''))));
  /** détail d'une ligne ouverte : [nom, textes ou liens] */
  const detail = (g, index, c, l, entite) => [['Papier', papiers(g, l, entite)], ['Banque', [banque(g, l)]], ['En face', enFace(index, c, l)], ...(l.tiers ? [['Tiers', [l.tiers]]] : []), ['Origine', [`${l.origine}${l.journal ? `, journal ${l.journal}` : ''}`]],
    ...(l.reference ? [['Référence', [l.reference]]] : []), ...(l.raison ? [['Raison', [l.raison]]] : [])];

  /** texte cherché → mots, et montant en centimes si c'en est un */
  function demande(q) {
    const mots = net(q).split(/\s+/).filter(Boolean), m = /^[+\-−]?(\d+|\d{1,3}(?:\.\d{3})+)(?:[.,](\d{1,2}))?€?$/.exec(net(q).replace(/\s+/g, ''));
    return { mots, montant: m ? Number(m[1].replace(/\./g, '')) * 100 + Number((m[2] || '').padEnd(2, '0')) : null };
  }
  /** comptes et lignes à montrer ; soldes, totaux et nombres restent ceux de la route @returns {{ compte: any, lignes: any[] }[]} */
  function choisir(g, { q = '', sansPreuve = false } = {}) {
    const { mots, montant } = demande(q), out = [];
    const vaut = (x) => montant !== null && Math.abs(x) === montant;
    for (const c of g.comptes) {
      const nom = net(c.intitule), entete = !mots.length || mots.every((w) => c.compte.startsWith(w) || nom.includes(w)) || vaut(c.solde);
      const lignes = c.lignes.filter((l) => {
        if (sansPreuve && l.statut !== A_PROUVER) return false;
        if (entete || (l.debit && vaut(l.debit)) || (l.credit && vaut(l.credit))) return true;
        const t = `${nom} ${net(l.libelle)} ${net(l.tiers)}`;
        return mots.every((w) => c.compte.startsWith(w) || t.includes(w));
      });
      if (lignes.length) out.push({ compte: c, lignes });
    }
    return out;
  }

  /** instant ISO → « 5 février 2032 à 8 h 30 », heure de Paris */
  function quand(iso) {
    const [d, h] = new Date(iso).toLocaleString('sv-SE', { timeZone: 'Europe/Paris' }).split(' ');
    return `${F.dateFr(d)} à ${Number(h.slice(0, 2))} h ${h.slice(3, 5)}`;
  }
  const pied = (g) => `${g.statut.charAt(0).toUpperCase()}${g.statut.slice(1)}, calculé le ${quand(g.maj)}`;
  /** limites rendues par les deux routes, en mots simples ; une autre : recopiée telle quelle, jamais cachée */
  const limite = (t) => (t.startsWith('La référence est celle du journal') ? 'La référence d’une ligne ne prouve pas qu’une pièce existe.' : /^(Changés après la date du calcul|Le journal peut dater d’avant)/.test(t) ? 'Un changement fait après la date du calcul n’est pas vu ici.' : t);
  const FICHIER = 'Dans le fichier, « prouvé » est le statut du journal, pas la preuve du papier.';
  /** ce que ce grand livre ne dit pas : écritures refusées, relevés à revoir, réserves, limites de la route */
  function aSavoir(g) {
    const reserves = new Map();
    for (const r of g.reserves) { const p = r.code === 'sans-justificatif' ? 'des dépenses sont sans justificatif' : F.reserves([r])[0]; reserves.set(p, (reserves.get(p) || new Set()).add(entier(r.nombre) && r.nombre > 0 && !/^un autre/.test(p) ? r.nombre : null)); }
    return [g.ecritures_refusees ? `${pl(g.ecritures_refusees, 'écriture')} refusée${g.ecritures_refusees > 1 ? 's' : ''}, absente${g.ecritures_refusees > 1 ? 's' : ''} d’ici.` : '', g.releves_illisibles ? `${g.releves_illisibles} ligne${g.releves_illisibles > 1 ? 's' : ''} de relevé à revoir.` : '',
      ...[...reserves].flatMap(([p, ns]) => [...ns].filter((n) => n || ns.size === 1).map((n) => [p, n])).map(([p, n]) => `${p.charAt(0).toUpperCase()}${p.slice(1)}${n ? ` (${n})` : ''}.`), ...g.limites.map(limite)].filter(Boolean);
  }

  /** date du calcul écrite dans le fichier téléchargé ; '' si elle n'y est pas */
  const dateFichier = (t) => (/^Journal calculé le;(\S+)\s*$/m.exec(t) || [])[1] || '';

  /** adresse de la page → entité et année ; perso n'a pas de grand livre ; année donnée mais illisible : refus, jamais une autre année */
  function adresse(recherche, aujourdhui) {
    const q = new URLSearchParams(recherche), an = q.get('an') || '', e = (q.get('e') || '').trim().toLowerCase(), lisible = /^20\d\d$/.test(an);
    return { entite: e || LMNP, an: Number(lisible ? an : String(aujourdhui).slice(0, 4)), refus: e === 'perso' || (e !== '' && !/^[a-z0-9_-]{1,40}$/.test(e)) ? 'Pas de grand livre pour cette entité.' : an && !lisible ? 'Année illisible dans l’adresse.' : '' };
  }
  const route = ({ entite, an }) => (entite === LMNP ? `/api/home?op=grand-livre-lmnp&an=${an}` : `/api/home?op=grand-livre-entite&s=${encodeURIComponent(entite)}&an=${an}`);
  /** entités qui peuvent avoir un grand livre, telles que la liste les nomme ; [] si la liste n'est pas lue */
  const entites = (j) => (objet(j) && Array.isArray(j.entites) ? j.entites.filter((x) => objet(x) && texte(x.id) && texte(x.nom) && (x.id === LMNP || x.type === 'societeIS')).map((x) => ({ id: x.id, nom: x.nom })) : []);
  const initiales = (nom) => nom.split(/[^\p{L}\p{N}]+/u).filter(Boolean).slice(0, 2).map((m) => m[0].toUpperCase()).join('');

  const api = { lire, solde, mouvement, intitule, jour, etat, sousCompte, banque, parEcriture, enFace, papiers, detail, demande, choisir, quand, pied, aSavoir, dateFichier, FICHIER, adresse, route, entites, initiales, PAGE, LMNP };
  racine.GrandLivre = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
