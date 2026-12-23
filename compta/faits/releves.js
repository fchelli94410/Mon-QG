// Lot base 4a (21/12/2026, plan de la base v4, lot 4, familles F2 et F3) : valeurs IMPRIMÉES des relevés de banque rangées en
// FAITS (api/_faits.js). Le robot « Journal de banque » (compta/preuves/charger.mjs) envoie le texte « pdftotext -layout » de
// chaque relevé ; ce module le lit avec LE lecteur de l'étape 2 (compta/preuves/releves.js › lireReleve, lireCartesDifferees,
// jamais une 2e lecture) qui donne aussi la place de chaque valeur imprimée :
//   faits « releve » : ancien et nouveau solde, total des débits et des crédits, début et fin de la période, date du relevé
//     (BRED) ; une date imprimée sans année (« jj.mm ») est gardée telle quelle (periode_imprimee), jamais complétée ici ;
//   faits « carte » : chaque achat de la carte à débit différé (jour imprimé, libellé, montant) et le « Montant prélevé au … ».
// Chaque fait : position du 1er caractère de la valeur dans le texte reçu + empreinte de ce texte. Une valeur introuvable, ou
// trouvée à plusieurs places avec des valeurs différentes, ou différente de la lecture de l'étape 2, n'est PAS un fait : elle
// est « à prouver » (le jeu le redit à chaque calcul, sans relire le relevé).
// Le jeu « releves » de l'exercice porte ce que le robot CALCULE : année des dates « jj.mm » (règle du lecteur releves-2),
// équilibre de chaque relevé, accord avec le journal de banque (compta_releves, compta_lignes), chaîne des soldes et des
// périodes (jugerChaine), couverture du 01/01 au 31/12, solde au 31/12 par compte (règle 7, soldeFinAnnee), somme des achats
// de carte = prélèvement (jugerCartesDifferees) ; compteurs a_prouver et docs_sans_fait (§ 7.7) ; complet = tout à 0.
// Fonctions pures : aucune lecture réseau ici (api/_compta_faits_releves.js). Aucun n° de carte ni de compte gardé.
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait, cleJeu, cleFin } from '../../api/_faits.js';
import { masquerTexte } from '../../api/_secret.js';
import { BANQUES, FORMATS, lireReleve, lireCartesDifferees, jugerCartesDifferees, jugerChaine, centimes, avecAnnee } from '../preuves/releves.js';
import { soldeFinAnnee } from '../preuves/comptes.js';

const req = createRequire(import.meta.url);
const LECTEURS = req('../../config/lecteurs.json');
export const VERSION_RELEVES = LECTEURS.releves;
// lot 38 : version des RÈGLES du jeu (doublons, mois couverts) ; changée = jeu refait sans relire un seul relevé (les docs gardent VERSION_RELEVES)
export const REGLES_JEU_RELEVES = 'jeu-releves-2';
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const iso = (/** @type {string} */ d) => { const m = /^(\d\d)[./](\d\d)[./](\d{4})$/.exec(String(d)); return m ? `${m[3]}-${m[2]}-${m[1]}` : null; };
const MONTANTS = ['ancien', 'nouveau', 'total_debit', 'total_credit'];
const LECTURE = /** @type {Record<string, string>} */ ({ ancien: 'ancien', nouveau: 'nouveau', total_debit: 'totD', total_credit: 'totC' });
/** valeurs attendues sur tout relevé (BRED : date du relevé en plus ; ses dates de début et de fin sont « jj.mm ») */
const attendues = (/** @type {string} */ banque) => [...MONTANTS, 'debut', 'fin', ...(banque === 'BRED' ? ['date_releve'] : [])];
/** étiquette imprimée juste avant la valeur, sur sa ligne, jusqu'au 1er écart de colonne (jamais le texte d'une autre colonne) */
const etiquetteAvant = (/** @type {string} */ texte, /** @type {number} */ pos) => {
  const debut = texte.lastIndexOf('\n', pos - 1) + 1;
  const morceaux = texte.slice(debut, pos).replace(/\f/g, '').split(/\s{2,}|\t/).map((x) => x.trim()).filter(Boolean);
  return masquerTexte(morceaux.length ? morceaux[morceaux.length - 1] : '').texte;
};

/**
 * Faits d'un relevé. @param {{ texte: string, banque: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr' }} f
 * @param {Record<string, any>} [formats] formats décrits en configuration
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: { cle: string, raison: string }[] }}
 */
export function faitsReleve(f, formats = FORMATS) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('relevé : empreinte du PDF invalide');
  if (!BANQUES.includes(f.banque) && !Object.hasOwn(formats, f.banque)) throw new Error('relevé : banque inconnue');
  const texte = String(f.texte || ''), texteSha = sha(texte);
  /** @type {Map<string, { pos: number, brut: string, plus: Record<string, any> }[]>} */ const places = new Map();
  // N26 (lot 4a bis, vrai relevé de janvier) : un sous-compte « Espace » imprime son propre bloc « Espaces vue d’ensemble » (ancien,
  // sorties, entrées, nouveau) après celui du compte : une valeur placée dans ce bloc n'est pas celle du compte (l'étape 2 lit la 1re)
  const espaces = f.banque === 'N26' ? [...texte.matchAll(/(Espaces )?[Vv]ue d[’']ensemble/g)].map((m) => ({ pos: m.index ?? 0, espace: !!m[1] })) : [];
  const dansEspace = (/** @type {number} */ pos) => { const t = espaces.filter((x) => x.pos <= pos).pop(); return !!(t && t.espace); };
  const lu = lireReleve(texte, f.banque, (cle, pos, brut, plus) => { if (!dansEspace(pos)) places.set(cle, [...(places.get(cle) || []), { pos, brut, plus }]); }, formats);
  /** @type {[string, any][]} */ const faits = [];
  /** @type {{ cle: string, raison: string }[]} */ const aProuver = [];
  const fait = (/** @type {string} */ type, /** @type {number} */ pos, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type, sha: f.octetsSha, position: pos, version: VERSION_RELEVES }), { libelle_imprime: etiquetteAvant(texte, pos), ...v, texte_sha: texteSha }]);
  // BRED, un seul « Total des mouvements » imprimé : l'autre côté n'est pas imprimé (le jeu le dit, jamais un fait à 0)
  // lot Chelsy-35 : relevé annuel de dépôt à terme (lecteur : « position ») : aucun total imprimé, aucun mouvement (le lecteur
  // refuse s'il en voit un) ; ses deux totaux ne sont pas des faits, le jeu les prend à 0 sur ce seul marqueur
  const position = (places.get('ancien') || []).some((x) => x.plus.position) && lu.position === true;
  const seul = position || [...(places.get('total_debit') || []), ...(places.get('total_credit') || [])].some((x) => x.plus.seul);
  for (const cle of attendues(f.banque)) {
    const l = places.get(cle) || [];
    if (!l.length) { if (!(seul && cle.startsWith('total_'))) aProuver.push({ cle, raison: `${cle} introuvable dans le texte` }); continue; }
    const valeur = (/** @type {string} */ b) => (MONTANTS.includes(cle) ? String(centimes(b)) : b.replace(/\s+/g, ' ').trim());
    const differentes = new Set(l.map((x) => valeur(x.brut)));
    if (differentes.size > 1) { aProuver.push({ cle, raison: `${cle} imprimé plusieurs fois avec des valeurs différentes (rien pour trancher)` }); continue; }
    const x = l[0];
    if (MONTANTS.includes(cle)) {
      const v = lu[LECTURE[cle]];
      if (!Number.isInteger(v) || Math.abs(v) !== centimes(x.brut)) { aProuver.push({ cle, raison: `${cle} illisible (signe ou colonne) ou différent de la lecture de l'étape 2` }); continue; }
      fait('releve', x.pos, { montant: v, champs: { etiquette: cle, ...(x.plus.seul ? { seul: 1 } : {}), ...(position ? { position: 1 } : {}) } });
    } else if (cle === 'date_releve') fait('releve', x.pos, { date: x.plus.date, periode_imprimee: x.brut, champs: { etiquette: cle } });
    else {
      const d = iso(x.brut);
      if (f.banque !== 'BRED' && d !== lu[cle === 'debut' ? 'du' : 'au']) { aProuver.push({ cle, raison: `${cle} différent de la lecture de l'étape 2` }); continue; }
      fait('releve', x.pos, { ...(d ? { date: d } : {}), periode_imprimee: x.brut, champs: { etiquette: cle } });
    }
  }
  // lot FCI-30 : numéro du relevé (CA, imprimé en tête de chaque page) : fait seulement si toutes ses places disent le même
  const numeros = places.get('numero') || [];
  if (numeros.length && new Set(numeros.map((x) => Number(x.brut))).size === 1) fait('releve', numeros[0].pos, { reference: numeros[0].brut, champs: { etiquette: 'numero' } });
  else if (numeros.length) aProuver.push({ cle: 'numero', raison: 'numéro du relevé imprimé plusieurs fois avec des valeurs différentes' });
  lireCartesDifferees(texte, { positions: true }).forEach((b, i) => {
    // achat : libellé imprimé de l'opération (lu par l'étape 4), jour imprimé « jj.mm » gardé tel quel (année : règle du jeu)
    for (const o of b.ops) fait('carte', /** @type {number} */ (o.position), { montant: o.montant, libelle_imprime: masquerTexte(o.libelle).texte, periode_imprimee: o.jour, champs: { etiquette: 'achat', bloc: i + 1, page: o.page, position_montant: o.positionMontant } });
    if (b.preleve !== null && Number.isInteger(b.position)) fait('carte', /** @type {number} */ (b.position), { date: b.preleveLe, montant: b.preleve, champs: { etiquette: 'preleve', bloc: i + 1 } });
    else aProuver.push({ cle: `carte ${i + 1}`, raison: `carte ${i + 1} : montant prélevé illisible` });
  });
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_RELEVES), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_RELEVES, texte_sha: texteSha }]);
  return { doc, faits, aProuver };
}

/**
 * Lecture d'un relevé tirée de ses faits (ce que le jeu juge). Les dates « jj.mm » (BRED) prennent leur année par la règle du
 * lecteur releves-2 (avecAnnee : fin d'après la date du relevé, début d'après la fin).
 * @param {[string, any][]} faits @param {string} banque
 */
function lectureDesFaits(faits, banque) {
  /** @type {Record<string, any>} */ const par = {};
  for (const [, v] of faits) if (v.champs && !String(v.champs.etiquette).match(/^(achat|preleve|numero)$/)) par[v.champs.etiquette] = v;
  const position = !!(par.ancien && par.ancien.champs.position && par.nouveau && par.nouveau.champs.position); // lot Chelsy-35 (DAT)
  const manque = attendues(banque).filter((c) => !par[c] && !(c.startsWith('total_') && (position || Object.values(par).some((v) => v.champs.seul))));
  /** @type {Record<string, any>} */ const r = { ancien: par.ancien?.montant ?? null, nouveau: par.nouveau?.montant ?? null, totD: par.total_debit?.montant ?? null, totC: par.total_credit?.montant ?? null };
  if (Object.values(par).some((v) => v.champs.seul)) { if (r.totD === null && par.total_credit) r.totD = 0; if (r.totC === null && par.total_debit) r.totC = 0; }
  if (position) { if (r.totD === null) r.totD = 0; if (r.totC === null) r.totC = 0; }
  if (banque === 'BRED') {
    r.au = par.fin && par.date_releve ? avecAnnee(String(par.fin.periode_imprimee), String(par.date_releve.date)) : null;
    r.du = par.debut && r.au ? avecAnnee(String(par.debut.periode_imprimee), r.au) : null;
  } else { r.du = par.debut?.date ?? null; r.au = par.fin?.date ?? null; }
  return { r, manque };
}

/**
 * Lot 38 : mois de l'exercice où le compte est actif (mois attendus) et mois dont chaque jour actif est dans la période d'un
 * relevé équilibré (mois couverts). Fonction pure.
 * @param {number} an
 * @param {{ debut?: string | null, fin?: string | null }} c
 * @param {{ du: string | null, au: string | null, equilibre: boolean | null }[]} releves
 */
export function moisCouverts(an, c, releves) {
  const periodes = releves.filter((r) => r.equilibre === true && r.du && r.au).map((r) => [String(r.du), String(r.au)]);
  let attendus = 0, couverts = 0;
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, '0'), der = new Date(Date.UTC(an, m, 0)).getUTCDate();
    const jours = [];
    for (let d = 1; d <= der; d++) {
      const j = `${an}-${mm}-${String(d).padStart(2, '0')}`;
      if ((!c.debut || c.debut <= j) && (!c.fin || c.fin >= j)) jours.push(j);
    }
    if (!jours.length) continue;
    attendus++;
    if (jours.every((j) => periodes.some(([du, au]) => du <= j && j <= au))) couverts++;
  }
  return { mois_couverts: couverts, mois_attendus: attendus };
}

/**
 * Jeu « releves » de l'exercice.
 * @param {number} an
 * @param {{ comptes: { id: string, banque: string, debut?: string | null, fin?: string | null, numeros?: boolean }[],
 *   docs: { doc: string, compte: string, id: string, nom: string, modifie: string | null, texte_sha: string | null, faits: [string, any][] }[],
 *   journal: Map<string, { releve: any, lignes: { rang: number, date_op: string, montant: number, libelle: string }[] }>,
 *   manquants: { compte: string, id: string, nom: string }[] }} e
 * @param {Date} maintenant
 * @param {string} [nom] nom du jeu (lot FCI-30 : « releves » = comptes de l'entité LMNP, « releves-fci »… pour une autre entité)
 */
export function jeuReleves(an, e, maintenant, nom = 'releves') {
  /** @type {{ compte: string, doc: string | null, raison: string }[]} */ const aProuver = [];
  const tries = [...e.docs].sort((a, b) => a.compte.localeCompare(b.compte) || a.nom.localeCompare(b.nom) || a.doc.localeCompare(b.doc));
  for (const m of e.manquants) aProuver.push({ compte: m.compte, doc: null, raison: `relevé de l'exercice non envoyé par le robot (${m.nom.replace(/\d{5,}/g, '…')})` });
  const comptes = [];
  for (const c of [...e.comptes].sort((a, b) => a.id.localeCompare(b.id))) {
    const actif = (!c.debut || c.debut <= `${an}-12-31`) && (!c.fin || c.fin >= `${an}-01-01`);
    const docs = tries.filter((d) => d.compte === c.id);
    if (!actif && !docs.length) continue;
    const lectures = [], releves = [], cartes = [];
    for (const d of docs) {
      const { r, manque } = lectureDesFaits(d.faits, c.banque); // faits « carte » écartés par leur étiquette
      for (const k of manque) aProuver.push({ compte: c.id, doc: d.doc, raison: `${k} non rangé en fait (introuvable dans le texte, imprimé plusieurs fois avec des valeurs différentes, ou différent de la lecture de l'étape 2)` });
      const j = e.journal.get(d.doc.split(':')[1]) || null;
      const complet = !manque.length && [r.ancien, r.nouveau, r.totD, r.totC].every(Number.isInteger) && !!r.du && !!r.au;
      // LCL : « TOTAUX » imprimé avec l'ancien solde (règle du lecteur releves-2)
      let td = r.totD, tc = r.totC;
      if (complet && c.banque === 'LCL') { if (r.ancien >= 0) tc -= r.ancien; else td += r.ancien; }
      const equilibre = complet ? r.ancien + tc - td === r.nouveau : null;
      if (equilibre === false) aProuver.push({ compte: c.id, doc: d.doc, raison: 'soldes imprimés incohérents (ancien + crédits − débits ≠ nouveau)' });
      if (!j || !j.releve) aProuver.push({ compte: c.id, doc: d.doc, raison: 'relevé absent du journal de banque (compta_releves)' });
      else {
        const diff = [['ancien', r.ancien], ['nouveau', r.nouveau], ['total_debit', r.totD], ['total_credit', r.totC], ['du', r.du], ['au', r.au]].filter(([k, v]) => String(j.releve[/** @type {string} */ (k)] ?? null) !== String(v ?? null)).map(([k]) => k);
        if (diff.length) aProuver.push({ compte: c.id, doc: d.doc, raison: `faits ≠ journal de banque (${diff.join(', ')})` });
        if (j.lignes.length !== j.releve.operations) aProuver.push({ compte: c.id, doc: d.doc, raison: 'lignes du journal de banque incomplètes' });
      }
      const ops = j ? j.lignes.map((l) => ({ date: l.date_op, montant: Number(l.montant), libelle: l.libelle, rang: l.rang })) : null;
      releves.push({ doc: d.doc, du: r.du, au: r.au, ancien: r.ancien, nouveau: r.nouveau, total_debit: r.totD, total_credit: r.totC, equilibre, operations: ops ? ops.length : null });
      const fn = d.faits.find(([, v]) => v.champs && v.champs.etiquette === 'numero');
      if (complet) lectures.push({ doc: d.doc, du: r.du, au: r.au, ancien: r.ancien, nouveau: r.nouveau, ops: ops || [], journal: !!ops, numero: fn ? Number(fn[1].reference) : null });
      // carte à débit différé : blocs rebâtis depuis les faits « carte »
      const parBloc = new Map();
      for (const [, v] of d.faits) if (v.champs && (v.champs.etiquette === 'achat' || v.champs.etiquette === 'preleve')) {
        const b = parBloc.get(v.champs.bloc) || { preleveLe: null, preleve: null, ops: [] };
        if (v.champs.etiquette === 'preleve') { b.preleveLe = v.date; b.preleve = v.montant; } else b.ops.push({ montant: v.montant });
        parBloc.set(v.champs.bloc, b);
      }
      const blocs = [...parBloc].sort(([a], [b]) => a - b).map(([, b]) => b);
      if (blocs.length || (ops && ops.some((o) => /(D[ée]penses|Virement) Carte X\d/i.test(o.libelle)))) {
        if (!ops) aProuver.push({ compte: c.id, doc: d.doc, raison: 'carte à débit différé : lignes du journal absentes, prélèvement non vérifiable' });
        else {
          const jc = jugerCartesDifferees(/** @type {any} */ (blocs), ops);
          for (const x of jc.ecarts) aProuver.push({ compte: c.id, doc: d.doc, raison: `carte à débit différé : ${x}` });
          blocs.forEach((b, i) => cartes.push({ doc: d.doc, bloc: i + 1, preleve_le: b.preleveLe, preleve: b.preleve, achats: b.ops.length, somme_achats: b.ops.reduce((/** @type {number} */ s, /** @type {any} */ o) => s + o.montant, 0), somme_egale: b.preleve !== null && b.ops.reduce((/** @type {number} */ s, /** @type {any} */ o) => s + o.montant, 0) === b.preleve, ligne_rang: jc.ventilees[i] ?? null }));
        }
      }
    }
    const ordre = [...lectures].sort((a, b) => String(a.au).localeCompare(String(b.au)));
    // lot 38 : doublon = même compte, même date d'arrêté (règle mesurée sur les relevés réels : un chevauchement de périodes
    // est normal chez certaines banques, qui reprennent le jour d'arrêté précédent)
    let doublons = 0;
    ordre.forEach((l, i) => { if (i && ordre[i - 1].au === l.au) { doublons++; aProuver.push({ compte: c.id, doc: l.doc, raison: `relevé en double (même date d'arrêté que ${ordre[i - 1].doc})` }); } });
    const mois = moisCouverts(an, c, releves);
    // lot FCI-30 : compte dont la banque numérote ses relevés (config numeros) : numéros consécutifs dans l'année (du relevé
    // qui la termine), repartant à 1 l'année suivante ; numéro absent = continuité à prouver (la chaîne des soldes est jugée à part)
    if (c.numeros) ordre.forEach((l, i) => {
      if (!Number.isInteger(l.numero)) { aProuver.push({ compte: c.id, doc: l.doc, raison: 'numéro du relevé non imprimé ou illisible : continuité à prouver' }); return; }
      const p = ordre[i - 1];
      if (!p || !Number.isInteger(p.numero)) return;
      const attendu = String(p.au).slice(0, 4) === String(l.au).slice(0, 4) ? /** @type {number} */ (p.numero) + 1 : 1;
      if (l.numero !== attendu) aProuver.push({ compte: c.id, doc: l.doc, raison: `numéros de relevé non consécutifs (${p.numero} puis ${l.numero}) : relevé manquant à prouver` });
    });
    const ch = jugerChaine(ordre);
    if (ch.ruptures.length) aProuver.push({ compte: c.id, doc: null, raison: `soldes non enchaînés (relevés ${ch.ruptures.join(', ')})` });
    if (ch.trous.length) aProuver.push({ compte: c.id, doc: null, raison: `période non continue, relevé manquant avant les relevés ${ch.trous.join(', ')}` });
    const debutOk = ordre.length && ordre[0].du <= `${an}-01-01`, finOk = ordre.length && String(ordre[ordre.length - 1].au) >= `${an}-12-31`;
    if (!debutOk) aProuver.push({ compte: c.id, doc: null, raison: 'début d\'année non couvert' });
    if (!finOk) aProuver.push({ compte: c.id, doc: null, raison: 'fin d\'année non couverte' });
    let solde = null, ouverture = null;
    const partiel = (c.debut && c.debut > `${an}-01-01`) || (c.fin && c.fin < `${an}-12-31`);
    if (partiel) aProuver.push({ compte: c.id, doc: null, raison: 'compte ouvert ou fermé en cours d\'année : solde au 31/12 pas encore codé' });
    else if (!ch.ok || !debutOk || !finOk) aProuver.push({ compte: c.id, doc: null, raison: 'solde au 31/12 non calculé : relevés de l\'année incomplets' });
    else if (ordre.some((l) => !l.journal)) aProuver.push({ compte: c.id, doc: null, raison: 'solde au 31/12 non calculé : lignes du journal de banque absentes' });
    else {
      const s = soldeFinAnnee(ordre, an);
      if (s.ok) { solde = /** @type {number} */ (s.solde); ouverture = /** @type {number} */ (s.debut); } else aProuver.push({ compte: c.id, doc: null, raison: `solde au 31/12 : ${s.ecart}` });
    }
    comptes.push({ compte: c.id, banque: c.banque, releves, chaine: ch.ok, debut_couvert: !!debutOk, fin_couverte: !!finOk, solde_31_12: solde, solde_ouverture: ouverture, cartes, doublons, ...mois });
  }
  const docsSansFait = tries.filter((d) => !d.faits.length).length;
  const nbFaits = tries.reduce((s, d) => s + d.faits.length, 0);
  const contenu = {
    regle: 'relevés : faits imprimés (soldes, totaux, période, achats et prélèvement de carte) ; année des dates « jj.mm » par la règle du lecteur releves-2 ; LCL : TOTAUX imprimés avec l\'ancien solde ; BRED : un seul total imprimé = l\'autre côté vide ; ancien + crédits − débits = nouveau ; faits = journal de banque ; soldes et périodes enchaînés (jugerChaine) ; 01/01 → 31/12 couverts ; solde au 31/12 = règle 7 (soldeFinAnnee, deux calculs au centime) ; somme des achats de carte = montant prélevé et ligne du relevé (jugerCartesDifferees) ; tout manque = à prouver',
    version_code: VERSION_RELEVES, regles_jeu: REGLES_JEU_RELEVES,
    config: { comptes: [...e.comptes].map((c) => ({ id: c.id, banque: c.banque, debut: c.debut ?? null, fin: c.fin ?? null, ...(c.numeros ? { numeros: true } : {}) })).sort((a, b) => a.id.localeCompare(b.id)) },
    docs: tries.map((d) => ({ doc: d.doc, compte: d.compte, id: d.id, modifie: d.modifie, texte_sha: d.texte_sha, faits: d.faits.length, journal: e.journal.has(d.doc.split(':')[1]) })),
    manquants: e.manquants.map((m) => ({ compte: m.compte, id: m.id })),
    comptes, a_prouver: aProuver, docs_sans_fait: docsSansFait,
    compteurs: { releves: tries.length, faits: nbFaits, a_prouver: aProuver.length, docs_sans_fait: docsSansFait,
      doublons: comptes.reduce((s, c) => s + c.doublons, 0), mois_couverts: comptes.reduce((s, c) => s + c.mois_couverts, 0), mois_attendus: comptes.reduce((s, c) => s + c.mois_attendus, 0) },
    complet: aProuver.length === 0 && docsSansFait === 0
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu(nom, an, contenu), contenu]);
  const fin = /** @type {[string, any]} */ ([cleFin(nom, an, maintenant), { jeu: jeu[0], version_code: VERSION_RELEVES, releves: tries.length, a_prouver: aProuver.length, docs_sans_fait: docsSansFait }]);
  return { jeu, fin };
}

/**
 * Lot 38 (métrique 11c) : historique du journal de banque de l'exercice, en ajout seul. Le jeu ne garde que l'état (par relevé :
 * compte, opérations imprimées, lignes en base ; aucun montant) ; même état = même clé = rien d'écrit. La fin, écrite seulement
 * quand le jeu actif diffère, compte depuis le jeu actif précédent : relevés déjà connus, lignes ajoutées sur ces relevés
 * (reprise d'un chargement coupé ; un vrai doublon se voit dans compteurs.lignes_en_trop), relevés nouveaux et leurs lignes. Fonction pure.
 * @param {number} an
 * @param {Map<string, { releve: any, lignes: any[] }>} journal en-têtes et lignes, par empreinte du relevé
 * @param {{ cle: string, valeur: any } | null} actif jeu actif précédent (même nom, même exercice)
 * @param {Date} maintenant
 * @param {string} [nom]
 */
export function jeuJournalBanque(an, journal, actif, maintenant, nom = 'journal-banque') {
  const releves = [...journal].filter(([, x]) => x && x.releve).map(([releve, x]) => ({ releve, compte: String(x.releve.compte ?? ''), operations: Number(x.releve.operations), lignes: x.lignes.length }))
    .sort((a, b) => a.releve.localeCompare(b.releve));
  const contenu = {
    regle: 'journal de banque de l\'exercice : par relevé (empreinte du PDF), opérations imprimées et lignes en base (compta_lignes, version du lecteur) ; aucune ligne ajoutée sur un relevé déjà connu = aucun réimport',
    version_code: VERSION_RELEVES, releves,
    compteurs: { releves: releves.length, lignes: releves.reduce((s, r) => s + r.lignes, 0), lignes_attendues: releves.reduce((s, r) => s + r.operations, 0), releves_incomplets: releves.filter((r) => r.lignes !== r.operations).length,
      // relecture 1 (MOYEN) : lignes au-delà des opérations imprimées = vrai doublon de chargement (une reprise ne dépasse jamais)
      lignes_en_trop: releves.reduce((s, r) => s + Math.max(0, r.lignes - r.operations), 0) }
  };
  const jeu = /** @type {[string, any]} */ ([cleJeu(nom, an, contenu), contenu]);
  if (actif && actif.cle === jeu[0]) return { jeu, fin: null };
  const avant = new Map(((actif && actif.valeur && actif.valeur.releves) || []).map((/** @type {any} */ r) => [r.releve, r.lignes]));
  const connus = releves.filter((r) => avant.has(r.releve)), nouveaux = releves.filter((r) => !avant.has(r.releve));
  const fin = /** @type {[string, any]} */ ([cleFin(nom, an, maintenant), { jeu: jeu[0], version_code: VERSION_RELEVES, precedent: actif ? actif.cle : null,
    releves_connus: connus.length, lignes_ajoutees_connus: connus.reduce((s, r) => s + Math.max(0, r.lignes - Number(avant.get(r.releve))), 0),
    lignes_retirees_connus: connus.reduce((s, r) => s + Math.max(0, Number(avant.get(r.releve)) - r.lignes), 0),
    releves_nouveaux: nouveaux.length, lignes_nouveaux: nouveaux.reduce((s, r) => s + r.lignes, 0) }]);
  return { jeu, fin };
}
