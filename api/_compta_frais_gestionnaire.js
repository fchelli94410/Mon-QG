// D410 et D411 (17/12/2026, demande de Franck du 17/12/2026 à 13 h 41 : « la trésorerie Courbevoie 2026 oublie les frais Cleerz »,
// « contrôle automatique à chaque ouverture : pour chaque bien, la trésorerie et le résultat comptable doivent avoir les mêmes frais
// Cleerz que les rapports Cleerz, mois par mois »). Pur et testé (tests/d410-frais-gestionnaire.test.js). Montants en centimes.
// Gestionnaires suivis : config/lmnp.json › cashflow.fraisGestionnaire (aucun nom en dur ici).
//
// D410 — paiement direct : un débit lu sur un relevé bancaire, dont le libellé nomme un gestionnaire suivi, rangé « justifié » par le
// pointage avec sa facture (pièce ET mouvement) et relié à aucune ligne du registre, est de l'argent sorti : compté dans la trésorerie
// de son bien (jamais au résultat : la charge y est déjà par la facture ou le rapport). Bien = dossier de la facture (« 1xx-<Bien>/… »
// ou « …/LMNPaa/<Bien>/… ») ; sinon rien (alerte : jamais déduit d'une autre source). Mois de la facture = début du nom du fichier
// (« AAAA-MM »), refusé si le nom cite un autre mois en toutes lettres. Facture d'un mois sans retenue lue sur un rapport (ou d'une
// année passée : dette réglée dans l'année) : comptée. Facture d'un mois dont un rapport lu montre des frais déjà retenus : comptée seulement si c'est tranché à l'écran (« payée deux fois » = compté +
// créance ; « versement non dû » = hors trésorerie) ; jamais affirmé seul (17/12 : l'égalité versement = loyers − virement ne prouve
// rien, la plateforme avait payé le propriétaire). Mois de facture illisible : doute aussi.
// D411 — contrôle mois par mois : frais du gestionnaire lus sur ses rapports (Σ retenues de toutes les fiches du mois) = frais au
// résultat (lignes du registre du mois qui le nomment) = frais en trésorerie (retenues lues ou lignes du registre comptées), au
// centime ; sinon alerte avec les trois montants.

const sa = (/** @type {any} */ t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const plat = (/** @type {any} */ t) => sa(t).replace(/[^a-z]/g, '');
export const euros = (/** @type {number} */ c) => `${(c / 100).toFixed(2).replace('.', ',').replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} €`;
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
export const nomMois = (/** @type {string} */ ym, /** @type {number} */ an) => { const [a, m] = String(ym).split('-').map(Number); return `${MOIS[m - 1] || ym}${a !== an ? ` ${a}` : ''}`; };

/** Nom du gestionnaire suivi que nomme un texte (mot entier), sinon null. @param {RegExp|null} re @param {any} t */
export function gestionnaireDe(re, t) {
  if (!(re instanceof RegExp)) return null;
  const m = new RegExp(`(^|[^a-z0-9])(${re.source})([^a-z0-9]|$)`, 'i').exec(sa(t));
  return m ? m[2].toLowerCase() : null;
}

/** Bien d'une pièce rangée, lu sur son chemin : « 112-Courbevoie/… » ou « …/LMNP25/Courbevoie/… » ; un seul bien possible, sinon null.
 * @param {any} chemin @param {string[]} noms */
export function bienDuChemin(chemin, noms) {
  const segs = String(chemin || '').split('/').slice(0, -1).map((s) => plat(s.replace(/^\d{3}-/, '').split(' - ')[0]));
  const t = (noms || []).filter((n) => plat(n) && segs.includes(plat(n)));
  return t.length === 1 ? t[0] : null;
}

const MOIS_NOM = [/\bjanv(ier)?\b/, /\bfevr(ier)?\b/, /\bmars\b/, /\bavr(il)?\b/, /\bmai\b/, /\bjuin\b/, /\bjuil(let)?\b/, /\baout\b/, /\bsept(embre)?\b/, /\boct(obre)?\b/, /\bnov(embre)?\b/, /\bdec(embre)?\b/];
/** Mois de la facture lu au début du nom du fichier (« 2026-01 - … », « 2025-12-30 - … ») ; null si absent, ou si le nom cite en
 * toutes lettres un autre mois (« 2026-02-03 - Facture janvier » : date d'émission ≠ mois facturé). @param {any} chemin */
export function moisDuFichier(chemin) {
  const n = String(chemin || '').split('/').pop() || '';
  const m = /^(\d{4})-(\d\d)(-\d\d)?(?=[\s_.-])/.exec(n);
  if (!m || Number(m[2]) < 1 || Number(m[2]) > 12) return null;
  const reste = sa(n.slice(m[0].length)), cites = MOIS_NOM.map((r, k) => (r.test(reste) ? k + 1 : 0)).filter(Boolean);
  if (cites.some((k) => k !== Number(m[2]))) return null;
  // relecture 2 (GRAVE) : « AAAA-MM-JJ » = date d'émission ; mois facturé accepté seulement s'il est aussi cité en toutes lettres
  return m[3] && !cites.length ? null : `${m[1]}-${m[2]}`;
}
/** Première pièce d'un justificatif qui en joint plusieurs (« a.pdf + b.pdf »). @param {any} j */
const premiere = (j) => String(j || '').split(/\s\+\s/)[0].trim();

/**
 * D410 : paiements directs aux gestionnaires suivis.
 * @param {{ debits: any[], pris: Set<number>, re: RegExp|null, noms: string[], lignesReleves?: any[] }} o
 *  debits : débits offerts au rapprochement (mêmes index que pris) ; pris : index déjà reliés à une ligne du registre ;
 *  lignesReleves : lignes des relevés de versement (payeur, bien, mois, retenues, versement).
 * @returns {{ paiements: any[], sansBien: any[] }} paiements = { i, bien, gestionnaire, date, centimes, libelle, justif, moisFacture, dejaRetenu, retenuRapport, moisInconnu }
 */
export function paiementsDirects({ debits, pris, re, noms, lignesReleves = [], }) {
  const paiements = [], sansBien = [];
  if (!(re instanceof RegExp)) return { paiements, sansBien };
  const L = (lignesReleves || []).filter((l) => l && l.bien && /^\d{4}-\d\d$/.test(String(l.mois)));
  (debits || []).forEach((d, i) => {
    if (!d || d.sens === 'credit' || d.entree || pris.has(i) || /^compte du g[ée]rant\b/i.test(String(d.compte || ''))) return;
    const g = gestionnaireDe(re, d.libelle);
    const c = Math.round(Number(d.montant) * 100);
    if (!g || !Number.isFinite(c) || c <= 0 || d.statut !== 'justifié' || !d.justif || !/^\d{4}-\d\d-\d\d/.test(String(d.date || ''))) return;
    const deCeGest = L.filter((l) => gestionnaireDe(re, l.payeur) === g);
    const piece = premiere(d.justif);
    const bien = bienDuChemin(piece, noms); // relecture : jamais déduit des rapports
    const moisFacture = moisDuFichier(piece);
    const x = { i, gestionnaire: g, date: String(d.date).slice(0, 10), centimes: c, libelle: String(d.libelle || ''), justif: String(d.justif), moisFacture };
    if (!bien) { sansBien.push(x); return; }
    // Facture d'un mois dont un rapport lu montre des frais déjà retenus sur le versement : virement ET retenue = l'un des deux n'était
    // pas dû (double paiement, ou versement du gestionnaire sans encaissement : 17/12, janvier Courbevoie, plateforme qui a payé le
    // propriétaire directement, rapport Airbnb lu). Jamais tranché seul : hors trésorerie, doute avec boutons (D410, relecture 17/12).
    const retenu = moisFacture ? deCeGest.filter((l) => l.bien === bien && l.mois === moisFacture).reduce((a, l) => a + (Number(l.retenues) || 0), 0) : 0;
    paiements.push({ ...x, bien, dejaRetenu: retenu > 0, retenuRapport: retenu, moisInconnu: !moisFacture });
  });
  return { paiements, sansBien };
}

/**
 * D411 : contrôle des frais du gestionnaire, mois par mois, pour un bien.
 * @param {{ an: number, M: number, bien: string, re: RegExp|null, lignesReleves?: any[], resultat: Map<string, number>, tresorerie: Map<string, number> }} o
 *  resultat / tresorerie : clé « gestionnaire|AAAA-MM » → centimes.
 * @returns {{ mois: string, gestionnaire: string, rapport: number|null, resultat: number, tresorerie: number, fichiers: string[], ok: boolean }[]}
 */
export function controleFrais({ an, M, bien, re, lignesReleves = [], resultat, tresorerie }) {
  if (!(re instanceof RegExp)) return [];
  const out = [];
  const L = (lignesReleves || []).filter((l) => l && l.bien === bien && gestionnaireDe(re, l.payeur));
  const gests = new Set([...L.map((l) => /** @type {string} */ (gestionnaireDe(re, l.payeur))), ...[...resultat.keys(), ...tresorerie.keys()].map((k) => k.split('|')[0])]);
  for (const g of gests) {
    for (let m = 1; m <= M; m++) {
      const ym = `${an}-${String(m).padStart(2, '0')}`;
      const ls = L.filter((l) => gestionnaireDe(re, l.payeur) === g && l.mois === ym && typeof l.retenues === 'number');
      const rapport = ls.length ? ls.reduce((a, l) => a + l.retenues, 0) : null;
      const res = resultat.get(`${g}|${ym}`) || 0, tre = tresorerie.get(`${g}|${ym}`) || 0;
      if (rapport === null && !res && !tre) continue;
      out.push({ mois: ym, gestionnaire: g, rapport, resultat: res, tresorerie: tre, fichiers: [...new Set(ls.map((l) => String(l.fichier || '')).filter(Boolean))], ok: rapport !== null && rapport === res && rapport === tre });
    }
  }
  return out;
}

/**
 * D410 et D411 dans le calcul de la trésorerie d'un bien (sorti de api/_compta_cashflow.js, plafond de 700 lignes) : ajoute les virements
 * directs comptés, les doutes et alertes ; renvoie les lignes prouvées ajoutées et le contrôle mois par mois.
 * @param {any} o outils et données du calcul du bien (voir l'appel dans api/_compta_cashflow.js)
 */
export function fraisDuBien(o) {
  const { b, an, M, directs, fraisRe, lignesReleves, controler, paye, compte, moisDe, ajoute, ajouteFam, detail, al, dt, court, regler, empreintePoint, sansArgent, fraisTre, estBloc } = o;
  const fraisRes = new Map(), controles = /** @type {any[]} */ ([]);
  let prouvees = 0;
  const ajouteFrais = (/** @type {Map<string, number>} */ t, /** @type {string|null} */ g, /** @type {any} */ m, /** @type {number} */ v) => { if (g && typeof m === 'number' && m >= 1 && m <= M) { const k = `${g}|${an}-${String(m).padStart(2, '0')}`; t.set(k, (t.get(k) || 0) + v); } };
  // D410 : virements directs au gestionnaire (facture rangée) : argent sorti en trésorerie, jamais au résultat (la facture y est déjà) ;
  // facture d'un mois déjà retenue sur un versement, ou mois illisible : doute, compté seulement si tranché « payée deux fois »
  for (const x of directs.paiements.filter((y) => y.bien === b.nom)) {
    const m = moisDe(x.date, an);
    if (m === -1 || m === null) continue;
    const fm = x.moisFacture ? nomMois(x.moisFacture, an) : 'mois non lu', le = x.date.split('-').reverse().join('/'), k = `${x.date}|${x.centimes}|${sa(x.libelle).replace(/[^a-z0-9]/g, '').slice(0, 24)}`;
    // relecture 2 : frais de ce mois déjà en trésorerie (retenue ou ligne du registre payée) = déjà retenue aussi
    const dejaTre = x.moisFacture && x.moisFacture.startsWith(`${an}-`) ? fraisTre.get(`${x.gestionnaire}|${x.moisFacture}`) || 0 : 0;
    if (dejaTre && !x.dejaRetenu) Object.assign(x, { dejaRetenu: true, retenuRapport: dejaTre });
    const deux = paye('frais_deux_fois', k, b.nom), nonDu = paye('frais_non_du', k, b.nom);
    if ((x.dejaRetenu || x.moisInconnu) && !deux) {
      if (!nonDu && compte(m)) dt.push({ texte: `${b.nom} : virement ${x.gestionnaire} du ${le} à trancher, hors trésorerie`, detail: `${euros(x.centimes)} virés (« ${x.libelle.slice(0, 70)} », pièce ${x.justif})${x.moisInconnu ? ' : mois de la facture illisible dans le nom du fichier' : ` alors que le rapport de ${fm} montre ${euros(x.retenuRapport)} de frais déjà comptés (retenue sur le versement ou ligne payée) : l'un des deux n'était pas dû (facture payée deux fois, ou versement du gestionnaire sans encaissement, quand la plateforme a payé le propriétaire)`} (D410)`, actions: [regler('Payée deux fois : compter', [empreintePoint(b.nom, `frais_deux_fois ${k}`, String(an))], `${b.nom} : virement ${x.gestionnaire} du ${le}`, 'payée deux fois : virement compté en trésorerie, trop-payé à réclamer (créance, hors résultat)'), regler('Versement non dû : ne pas compter', [empreintePoint(b.nom, `frais_non_du ${k}`, String(an))], `${b.nom} : virement ${x.gestionnaire} du ${le}`, 'le versement du gestionnaire n’était pas dû : virement laissé hors trésorerie (frais déjà comptés par la retenue)')] });
      continue;
    }
    ajoute(m, 'depenses', x.centimes); ajouteFam(m, 'Gestion', x.centimes);
    if (!compte(m)) continue;
    prouvees++;
    detail.push({ k: 'depenses', m, date: x.date, libelle: court(`virement à ${x.gestionnaire} du ${le} : facture de ${fm}${deux ? ' payée deux fois' : ''}`), montant: x.centimes, source: `relevé bancaire (${x.libelle.slice(0, 60)}) + pièce ${x.justif} (D410)`, famille: 'Gestion' });
    if (deux) dt.push({ texte: `${b.nom} : ${euros(x.centimes)} à réclamer à ${x.gestionnaire}`, detail: `facture de ${fm} payée deux fois (dit à l'écran) : virement du ${le} et retenue sur le versement ; créance, hors résultat (D410)` });
  }
  // D411 : frais du gestionnaire au résultat (lignes du registre du mois qui le nomment) et contrôle mois par mois contre ses rapports
  if (fraisRe) {
    for (const c of b.lignesCharges || []) if (c && c.traitement === 'Charge' && c.ligne !== 244 && !(estBloc && estBloc(c.objet)) && !sansArgent.test(`${c.categorie || ''} ${c.objet || ''} ${c.fournisseur || ''}`)) ajouteFrais(fraisRes, gestionnaireDe(fraisRe, `${c.fournisseur || ''} ${c.justificatif || ''}`), moisDe(c.date, an), Number(c.deductible) || 0);
    const ctl = controler ? controleFrais({ an, M, bien: b.nom, re: fraisRe, lignesReleves, resultat: fraisRes, tresorerie: fraisTre }) : [];
    controles.push(...ctl.map((x) => ({ ...x, bien: b.nom })));
    const ko = ctl.filter((x) => !x.ok);
    if (ko.length) {
      const g = [...new Set(ko.map((x) => x.gestionnaire))].join(', ');
      al.push({ texte: `${b.nom} : frais ${g} ≠ rapports (${ko.length} mois)`, detail: ko.map((x) => `${nomMois(x.mois, an)} : rapport ${x.rapport === null ? 'non lu' : euros(x.rapport)} ; résultat ${euros(x.resultat)} ; trésorerie ${euros(x.tresorerie)}${x.fichiers.length ? ` (${x.fichiers.join(' + ')})` : ''}`).join(' · ') + ' (D411 : mêmes frais attendus au centime, mois par mois)' });
    }
  }
  return { prouvees, controles };
}

/** D411 : ajoute v centimes aux frais du gestionnaire g du mois m (1..M) de l'année an (pur, modifie la Map t). */
export function fraisAjoute(/** @type {Map<string, number>} */ t, /** @type {string|null} */ g, /** @type {any} */ m, /** @type {number} */ v, /** @type {any} */ an, /** @type {number} */ M) {
  if (g && typeof m === 'number' && m >= 1 && m <= M) { const k = `${g}|${an}-${String(m).padStart(2, '0')}`; t.set(k, (t.get(k) || 0) + v); }
}

/**
 * D410 : virements directs à un gestionnaire suivi (facture rangée, reliés à aucune ligne du registre) : argent sorti, compté dans la
 * trésorerie du bien ; facture d'un mois déjà retenue sur un versement = doute à trancher. Virement sans bien = alerte (hors trésorerie).
 * @param {{ config: any[], paiements: Map<any, any>|null|undefined, debitsTous: any[], nomsBiens: string[], releves: any, moisDe: Function, an: any, alertes: any[] }} o
 * @returns {{ directs: { paiements: any[], sansBien: any[] }, fraisRe: RegExp|null }}
 */
export function directsGestionnaires({ config, paiements, debitsTous, nomsBiens, releves, moisDe, an, alertes }) {
  const fraisRe = ((config || []).find((c) => c && c._fraisGestionnaire instanceof RegExp) || {})._fraisGestionnaire || null;
  const pris = new Set([...(paiements ? paiements.values() : [])].flatMap((x) => (x && Array.isArray(x.debits) ? x.debits.map((/** @type {any} */ d) => d.i) : [])));
  const directs = paiements && fraisRe ? paiementsDirects({ debits: debitsTous, pris, re: fraisRe, noms: nomsBiens, lignesReleves: releves && Array.isArray(releves.lignes) ? releves.lignes : [] }) : { paiements: [], sansBien: [] };
  for (const x of directs.sansBien) if (moisDe(x.date, an) !== -1) alertes.push({ texte: `Virement à ${x.gestionnaire} sans bien : à rattacher`, detail: `${x.date} ${euros(x.centimes)} « ${x.libelle.slice(0, 80)} », pièce ${x.justif} : ni le dossier de la facture ni les rapports ne donnent un seul bien ; hors trésorerie (D410)` });
  return { directs, fraisRe };
}
