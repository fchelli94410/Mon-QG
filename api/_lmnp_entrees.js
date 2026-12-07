// Banque LMNP : les entrées d'argent aussi (06/12/2026, exigence COL12 ; suite de api/_banque_entrees.js pour FCI et Chelsy).
// Le robot lmnp-pointage ne gardait que les débits. Il dépose maintenant aussi les crédits des comptes des biens (« entrees ») et
// les noms des relevés de versement des plateformes rangés dans LMNP (« versements ») ; ils sont jugés à la lecture, avec le
// registre LMNP du moment (onglet Recettes) et les décisions de Franck :
// - décidée : réponse donnée par decider_lmnp, clé banque|<compte>|<date>|<montant>|c (|c2, |c3 : 2e, 3e entrée identique du
//   jour), libellé gardé (clé libelle|…) : si le relevé dit autre chose, la question revient (même règle que les sociétés) ;
// - classée : recette du registre (même montant, date à ±3 jours ; ligne datée du mois seulement = ce mois à ±3 jours ; ligne
//   « (7 x 799) » = 7 entrées de 799 jusqu'à la fin de son mois), une ligne ne sert qu'une fois et seulement sur un compte qui paie
//   ce bien (config/pointage.json › biensCompte) ; ligne « Compté : Non » (caution, dépôt…) : question obligatoire qui cite la
//   ligne (même montant à ±3 jours ne prouve pas que c'est elle : un loyer du même montant serait passé « hors recettes » sans
//   que personne ne le voie ; relecture du 06/12), marqueur nonComptee ; réponse decider_lmnp (« caution, hors recettes ») ;
//   virement entre tes comptes (même règle que les débits) ; compte mixte (N26, Société Générale, Trade Republic) : entrée de
//   300 € au plus sans piste LMNP = perso probable (au-delà : question) ;
// - plateforme (Airbnb, Booking, Abritel, Cleerz : le registre note le brut et les commissions à part, relecture du 06/12) :
//   rapprochée de ses versements seulement, jamais d'une recette directe : ligne de même montant ; versements du mois = brut du
//   mois moins commissions du mois (onglet Charges, au centime) ; versements de l'année = brut moins commissions notées, par bien et
//   par plateforme (au centime) ; relevé de versement rangé dans un bien payé par ce compte (nom : plateforme + montant + date) ;
//   historique annuel des versements rangé (nom : plateforme + année seule + historique/annuel/transactions, sans montant ni
//   date de mois ou de jour, jamais un « relevé de versement ») : couvre les versements de cette plateforme de l'année, seulement
//   sur un compte attitré à ce bien (biensCompte ; compte sans bien attitré : jamais) ; montants non relus dans le fichier. Sinon (06/12, COL12 : plus aucune case
//   « à vérifier » à deviner) : « pièce attendue », la pièce exacte est nommée (relevé de versement du mois ou historique
//   annuel) et la réponse possible aussi (decider_lmnp) ; non bloquante jusqu'au 15 du mois M+2 (le registre et le relevé
//   de la plateforme arrivent après le mois), comptée à l'écran (ligne d'arrivée : « pièces de plateforme attendues »),
//   ensuite question obligatoire (bloquante), après les règles du relevé (virement entre tes comptes) ;
// - question : sinon « c'est quoi ? », obligatoire (bloquante) ; une règle connue seulement en débit (prêt, frais, personnel)
//   ne classe pas une entrée. Comptes de FCI et Chelsy : jugés par etat_gestion, pas ici. Pur (tests/banque-lmnp-entrees.test.js).
import { jugerEntrees, cleLibelle } from './_banque_entrees.js';
import { fichierBanque } from './_banque_societe.js';
import { dateRegistre, centimes } from './_lmnp_calculs.js';
import { POINTAGE } from './_config.js';
import { TOLERANCE_EUROS_CENTIMES } from './_rapprochement.js'; // V5 : aucune tolérance en euros
import { porteEcriture, avecVersion, enFile } from './_porte.js';
import { anValide } from './_lmnp_dates.js';

const E = POINTAGE.entrees;
const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const jour = (d) => Date.parse(`${d}T12:00:00Z`) / 86400000;
const cents = (x) => Math.round(Number(x) * 100);
const fr = (d) => String(d).split('-').reverse().join('/');
const euros = (c) => (c / 100).toFixed(2).replace('.', ',') + ' €';
export const plateformeDe = (s) => (E.plateformes.find(([, re]) => re.test(String(s || ''))) || [null])[0];
// biens payés par ce compte (null = compte sans bien attitré : tous)
const bienDuCompte = (compte) => (POINTAGE.biensCompte.find(([re]) => re.test(compte)) || [null, null])[1];
const MARGE = 3;
const aujParis = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
// dernier jour où une pièce de plateforme peut encore manquer sans bloquer : le 15 du mois M+2 (M = mois de l'entrée)
export const limitePiece = (date) => { const [a, m] = String(date).slice(0, 7).split('-').map(Number), n = m + 2; return `${a + Math.floor((n - 1) / 12)}-${String(((n - 1) % 12) + 1).padStart(2, '0')}-15`; };

// Lignes de l'onglet Recettes → places à remplir : { de, a, montant, bien, plateforme, lib, mois, unique }
function places(recettes) {
  const out = [];
  (recettes || []).forEach((r, i) => {
    const m = centimes(r.Montant), d = dateRegistre(r.Date);
    if (!m || m < 0 || !d || d.vide || !d.mois) return; // montant ou date illisible : l'écran « Les chiffres » le signale déjà
    const debut = jour(`${d.an}-${String(d.mois).padStart(2, '0')}-${String(d.jour || 1).padStart(2, '0')}`);
    const finMois = jour(`${d.an}-${String(d.mois).padStart(2, '0')}-01`) + new Date(Date.UTC(d.an, d.mois, 0)).getUTCDate() - 1;
    const base = { bien: String(r.Bien || ''), plateforme: plateformeDe(`${r.Source} ${r.Objet}`), lib: `recette du registre : ${r.Source || '?'}, ${r.Objet || '?'} (ligne ${i + 2})`, mois: `${d.an}-${String(d.mois).padStart(2, '0')}`, compte: String(r['Compté'] || '') };
    const fois = /\((\d{1,2})\s*x\s*(\d+(?:[.,]\d{1,2})?)\)/i.exec(String(r.Objet || ''));
    const unite = fois ? centimes(fois[2]) : null;
    if (fois && unite && Number(fois[1]) * unite === m) {
      for (let k = 0; k < Number(fois[1]); k++) out.push({ ...base, de: jour(`${d.an}-01-01`) - MARGE, a: finMois + MARGE, montant: unite });
      return;
    }
    out.push({ ...base, unique: !d.jour, jour: d.jour ? debut : null, de: (d.jour ? debut : jour(`${d.an}-${base.mois.slice(5)}-01`)) - MARGE, a: (d.jour ? debut : finMois) + MARGE, montant: m });
  });
  return out;
}
const bienOk = (compte, bien) => { const re = bienDuCompte(compte); return !re || re.test(bien); };

// Commissions notées (onglet Charges) : fournisseur ou objet d'une plateforme, même bien, charge comptée (ni Exclu, ni Perso…)
function commissions(charges) {
  const out = [];
  for (const c of charges || []) {
    const pf = plateformeDe(`${c.Fournisseur} ${c.Objet}`), m = centimes(c['Montant TTC']), d = dateRegistre(c.Date);
    if (!pf || !m || !d || d.vide || /exclu|perso|venir|manquant/i.test(String(c.Traitement || ''))) continue;
    out.push({ pf, bien: String(c.Bien || ''), montant: m, mois: d.mois ? `${d.an}-${String(d.mois).padStart(2, '0')}` : null });
  }
  return out;
}
const somme = (xs, f) => xs.reduce((t, x) => t + f(x), 0);
// V5 (06/12) : somme exacte au centime entre brut moins commissions et versements reçus (avant : ±1 €) ; règle de api/_rapprochement.js
const TOLERANCE = TOLERANCE_EUROS_CENTIMES;

/**
 * @param {{ entrees: any[], recettes?: any[], charges?: any[], versements?: string[], decisions?: Record<string, string>, auj?: string }} o
 * entrees : crédits des relevés pointés [{ compte, date, libelle, montant, sens }] ; recettes, charges : onglets du registre (objets) ;
 * versements : chemins des relevés de versement des plateformes rangés dans LMNP ; auj : jour (Europe/Paris) du calcul
 */
export function jugerEntreesLMNP({ entrees, recettes = [], charges = [], versements = [], decisions = {}, auj = aujParis() }) {
  const credits = (entrees || []).filter((o) => o && o.sens === 'credit' && !E.societes.test(String(o.compte || '')));
  const base = jugerEntrees({ operations: credits, decisions: decisions || {} });
  const lignes = base.lignes;
  const ouvertes = () => lignes.filter((l) => l.statut === 'question' && !l.libelleChange && !l.libelleNonGarde && !l.nonComptee); // nonComptee : question « Compté : Non » déjà posée
  const classer = (l, extra) => { lignes[lignes.indexOf(l)] = { ...l, statut: 'classée', question: undefined, ...extra }; };
  // 1) une entrée = une ligne du registre (même plateforme ou aucune des deux, bon bien, même montant, date à ±3 jours) ;
  //    ligne « Compté : Non » : question obligatoire qui cite la ligne (marqueur nonComptee), jamais classée d'office
  const ps = places(recettes), prises = new Set(), couples = [];
  for (const l of ouvertes()) for (const p of ps) {
    const t = jour(l.date);
    if (p.montant === cents(l.montant) && t >= p.de && t <= p.a && p.plateforme === plateformeDe(l.libelle) && bienOk(l.compte, p.bien)) couples.push({ l, p, ecart: p.jour != null ? Math.abs(t - p.jour) : Math.max(0, p.de + MARGE - t, t - (p.a - MARGE)) }); // ligne du mois : dans le mois d'abord, puis premier arrivé
  }
  for (const c of couples.sort((a, b) => a.ecart - b.ecart || a.l.date.localeCompare(b.l.date))) {
    if (prises.has(c.p) || !ouvertes().includes(c.l)) continue;
    prises.add(c.p);
    if (/^non$/i.test(c.p.compte.trim())) lignes[lignes.indexOf(c.l)] = { ...c.l, nonComptee: true, question: `Entrée de ${euros(cents(c.l.montant))} le ${fr(c.l.date)} sur le compte ${c.l.compte} (« ${c.l.libelle} ») : même montant que la ${c.p.lib}, notée « Compté : Non » : est-ce bien elle (hors recettes, ex. caution) ou une recette à compter ? Réponse : decider_lmnp.` };
    else classer(c.l, { lib: c.p.lib, sorte: c.p.plateforme ? 'versement' : 'recette' });
  }
  // Plateformes (Airbnb, Booking, Abritel, Cleerz) : le registre note le brut (nuitées, total encaissé) et les commissions à part
  const coms = commissions(charges), pfDe = (l) => plateformeDe(l.libelle);
  const pfOuvertes = (pf, bien) => ouvertes().filter((l) => pfDe(l) === pf && bienOk(l.compte, bien));
  // 2) même mois : versements du mois = brut du mois moins commissions du mois (au centime)
  const mensuelles = ps.filter((p) => p.plateforme && p.unique && !prises.has(p));
  for (const k of new Set(mensuelles.map((p) => `${p.plateforme}|${p.bien}|${p.mois}`))) {
    const [pf, bien, mois] = k.split('|');
    const ls = pfOuvertes(pf, bien).filter((l) => l.date.slice(0, 7) === mois);
    if (!ls.length) continue;
    const brut = somme(mensuelles.filter((p) => `${p.plateforme}|${p.bien}|${p.mois}` === k), (p) => p.montant), com = somme(coms.filter((c) => c.pf === pf && c.bien === bien && c.mois === mois), (c) => c.montant);
    if (Math.abs(somme(ls, (l) => cents(l.montant)) - (brut - com)) > TOLERANCE) continue;
    for (const l of ls) classer(l, { lib: `versements ${pf} de ${mois} (${bien}) : brut ${euros(brut)}${com ? ` moins commissions ${euros(com)}` : ''} au registre = total des versements du mois`, sorte: 'versement' });
  }
  // 3) période : par bien et par plateforme, puis toutes les lignes de la plateforme : tous ses versements de l'année = brut moins
  //    commissions notées (au centime)
  const toutesPf = ps.filter((p) => p.plateforme);
  const periode = (pf, biens) => {
    const brut = somme(toutesPf.filter((p) => p.plateforme === pf && biens.includes(p.bien)), (p) => p.montant), com = somme(coms.filter((c) => c.pf === pf && biens.includes(c.bien)), (c) => c.montant);
    const recus = lignes.filter((l) => pfDe(l) === pf && biens.some((b) => bienOk(l.compte, b)));
    if (!recus.length || Math.abs(somme(recus, (l) => cents(l.montant)) - (brut - com)) > TOLERANCE) return;
    for (const l of recus) if (ouvertes().includes(l)) classer(l, { lib: `versements ${pf} de l'année (${biens.join(', ')}) : brut ${euros(brut)} moins commissions ${euros(com)} au registre = total des versements`, sorte: 'versement' });
  };
  for (const pf of new Set(toutesPf.map((p) => p.plateforme))) {
    const biens = [...new Set(toutesPf.filter((p) => p.plateforme === pf).map((p) => p.bien))];
    for (const b of biens) periode(pf, [b]);
    if (biens.length > 1) periode(pf, biens);
  }
  // 4) relevé de versement rangé dans le dossier d'un bien payé par ce compte (nom : plateforme + montant, daté du jour à ±3 jours, ou du mois)
  const docs = (versements || []).map((v) => ({ v, f: fichierBanque({ nom: String(String(v).split('/').pop()) }), pf: plateformeDe(v) })).filter((x) => x.pf && x.f.date && x.f.montants.length);
  const servis = new Set();
  for (const l of ouvertes()) {
    const pf = pfDe(l);
    const doc = pf && docs.find((x) => !servis.has(x) && x.pf === pf && bienOk(l.compte, x.v) && x.f.montants.includes(cents(l.montant))
      && (x.f.jourConnu ? Math.abs(jour(String(x.f.date)) - jour(l.date)) <= MARGE : Math.abs(jour(l.date) - jour(`${String(x.f.date).slice(0, 7)}-15`)) <= 15 + MARGE));
    if (doc) { servis.add(doc); classer(l, { lib: `versement ${pf} : relevé de versement rangé (${doc.v})`, sorte: 'versement' }); }
  }
  // 4 bis) historique annuel des versements de la plateforme rangé dans le dossier d'un bien payé par ce compte
  //    relecture du 06/12 : un relevé de versement du mois (nom daté du jour ou du mois) n'est jamais pris pour l'historique de
  //    l'année ; compte sans bien attitré (biensCompte) : l'historique d'un bien ne couvre pas ses entrées
  const annuels = (versements || []).map((v) => { const nom = String(v).split('/').pop() || ''; const an = /(?:^|\D)(20\d\d)(?:\D|$)/.exec(nom); return { v, nom, pf: plateformeDe(v), an: an && an[1], f: fichierBanque({ nom }) }; })
    .filter((x) => x.pf && x.an && !x.f.montants.length && !x.f.date && /historique|annuel|transactions?/i.test(x.nom) && !/relev[ée]s? de versement/i.test(plat(x.nom)));
  for (const l of ouvertes()) {
    const re = bienDuCompte(l.compte);
    const pf = pfDe(l), doc = pf && re && annuels.find((x) => x.pf === pf && x.an === l.date.slice(0, 4) && re.test(x.v));
    if (doc) classer(l, { lib: `versement ${pf} : historique ${doc.an} des versements rangé (${doc.v})`, sorte: 'versement' });
  }
  // 5) plateforme pas rapprochée : « pièce attendue » (pièce nommée), non bloquante jusqu'au 15 du mois M+2 ; ensuite elle
  //    passe par les règles du relevé (6) et, sinon, devient une question obligatoire qui nomme la pièce
  for (const l of ouvertes()) {
    const pf = pfDe(l);
    if (!pf) continue;
    const mois = l.date.slice(0, 7), limite = limitePiece(l.date);
    const piece = `relevé de versement ${pf} de ${mois.slice(5)}/${mois.slice(0, 4)} (nom : « ${l.date} - ${pf} - Relevé de versement - ${euros(cents(l.montant))} ») ou historique ${mois.slice(0, 4)} des versements ${pf}, rangé dans le dossier LMNP du bien payé par ${l.compte}`;
    const raison = `versement ${pf} pas rapproché : ni ligne ${pf} de ce montant, ni total du mois ou de l'année (brut moins commissions notées, au centime), ni relevé de versement rangé`;
    if (String(auj) <= limite) lignes[lignes.indexOf(l)] = { ...l, statut: 'pièce attendue', question: undefined, raison, piece, limite };
    else lignes[lignes.indexOf(l)] = { ...l, piece, enRetard: `${raison} ; attendu depuis le ${fr(limite)} : ${piece}. Sinon : c'est quoi ?` };
  }
  // 6) règles du relevé (virement entre tes comptes), puis compte mixte : petite entrée sans piste LMNP = perso probable ;
  //    au-delà du seuil, question. Le reste : question.
  for (const l of ouvertes()) {
    const lib = plat(l.libelle), regle = POINTAGE.sansFacture.find(([re]) => re.test(lib));
    if (regle && /entre tes comptes/.test(regle[1])) { classer(l, { lib: regle[1], sorte: 'virement interne', piece: undefined, enRetard: undefined }); continue; }
    if (l.enRetard) { lignes[lignes.indexOf(l)] = { ...l, question: `Entrée de ${euros(cents(l.montant))} le ${fr(l.date)} sur le compte ${l.compte} (« ${l.libelle} ») : ${l.enRetard}`, enRetard: undefined }; continue; }
    const mixte = !regle && POINTAGE.comptesMixtes.test(l.compte) && !E.pisteMixte.test(lib);
    if (mixte && cents(l.montant) <= E.seuilMixte * 100) { classer(l, { lib: 'perso probable (compte mixte)', sorte: 'perso' }); continue; }
    const pourquoi = mixte ? `compte mixte, plus de ${E.seuilMixte} € sans mot LMNP, et aucune recette de ce montant à ±${MARGE} jours dans l'onglet Recettes du registre LMNP`
      : regle ? `libellé connu seulement en débit (${regle[1]}) et aucune recette de ce montant à ±${MARGE} jours dans l'onglet Recettes du registre LMNP`
        : `aucune recette de ce montant à ±${MARGE} jours dans l'onglet Recettes du registre LMNP`;
    lignes[lignes.indexOf(l)] = { ...l, question: `Entrée de ${euros(cents(l.montant))} le ${fr(l.date)} sur le compte ${l.compte} (« ${l.libelle} ») : ${pourquoi} : c'est quoi ?` };
  }
  const questions = lignes.filter((l) => l.statut === 'question');
  return {
    total: lignes.length,
    classees: lignes.filter((l) => l.statut === 'classée').length,
    decidees: lignes.filter((l) => l.statut === 'décidée').length,
    questions: questions.map(({ cle, compte, date, montant, libelle, question, piece, nonComptee }) => ({ cle, compte, date, montant, libelle, question, ...(piece ? { piece } : {}), ...(nonComptee ? { nonComptee } : {}) })),
    // 06/12 (COL12) : plus de « à vérifier » : chaque entrée de plateforme pas encore rapprochée a sa pièce nommée et sa date limite
    piecesAttendues: lignes.filter((l) => l.statut === 'pièce attendue').map(({ cle, compte, date, montant, libelle, raison, piece, limite }) => ({ cle, compte, date, montant, libelle, raison, piece, limite })),
    lignes,
    bloquant: questions.length > 0
  };
}

export const CONSIGNE_ENTREES_LMNP = "Chaque entrée « c'est quoi ? » : cherche-la (onglet Recettes du registre, relevé de la plateforme, mails) ; sinon demande à Franck. Réponse : decider_lmnp avec cle = banque.entrees.questions[].cle, decision = ce que c'est en clair (ex. « caution du locataire, à rendre »), libelle = banque.entrees.questions[].libelle.";
export const CONSIGNE_PIECES_LMNP = "Chaque entrée de banque.entrees.piecesAttendues : télécharge la pièce nommée (piece) sur le site de la plateforme et range-la dans le dossier LMNP du bien, nom comme indiqué ; ou, si tu sais ce que c'est, decider_lmnp (cle, decision, libelle). Après la date limite, elle devient une question obligatoire.";
/**
 * Entrées du pointage déposé, jugées avec le registre et les décisions du moment (résumé pour l'écran et etat_lmnp).
 * Onglets Recettes et Charges lus une seule fois par calcul (lire.registre). Entrées au-delà de la coupure du dépôt : alerte.
 * @param {any} p contenu de « Pointage bancaire.json »
 * @param {{ registre: () => Promise<{ recettes: any[]|null, charges: any[]|null }>, decisions: () => Promise<any> }} lire
 */
export async function entreesDuPointage(p, lire) {
  if (!p || !Array.isArray(p.entrees)) return { absent: true, bloquant: false, questions: [], piecesAttendues: [], consigne: "entrées d'argent pas encore déposées par le robot lmnp-pointage : jugées à son prochain passage" };
  let reg, decisions;
  try { [reg, decisions] = await Promise.all([lire.registre(), lire.decisions()]); } catch (e) {
    if (e && e.reconnect) throw e;
    return { erreur: `entrées d'argent non jugées : ${(e && e.message) || e}`, bloquant: true, questions: [], piecesAttendues: [] };
  }
  if (!reg || !Array.isArray(reg.recettes)) return { erreur: "entrées d'argent non jugées : onglet Recettes du registre LMNP introuvable", bloquant: true, questions: [], piecesAttendues: [] };
  const r = jugerEntreesLMNP({ entrees: p.entrees, recettes: reg.recettes, charges: reg.charges || [], versements: p.versements || [], decisions: decisions || {} });
  const coupees = Number(p.entreesCoupees) || 0;
  return { ...r, lignes: undefined, ...(coupees ? { alerte: `entrées non jugées : ${coupees} (au-delà de la coupure du dépôt)`, bloquant: true } : {}), ...(r.questions.length || r.piecesAttendues.length ? { consigne: [r.questions.length ? CONSIGNE_ENTREES_LMNP : '', r.piecesAttendues.length ? CONSIGNE_PIECES_LMNP : ''].filter(Boolean).join(' ') } : {}) };
}

const CLE_ENTREE = /^banque\|[^|]{1,60}\|20\d\d-\d\d-\d\d\|\d+\.\d\d\|c([2-9]|[1-9]\d)?$/;
// Réponse sur une entrée (decider_lmnp, clé …|c) : la raison en clair et le libellé de l'entrée, gardés ensemble dans
// « Pointage décisions.json » de l'année. Rien n'est effacé ; refusé sans sauvegarde de moins de 26 h.
export async function deciderEntreeLMNP(at, an, cle, decision, libelle, { motif = '' } = {}) {
  const d = String(decision || '').trim();
  if (!CLE_ENTREE.test(String(cle || '')) || d.length < 3 || d.length > 160 || /[|\n]/.test(d)) return { erreur: 'décision illisible' };
  const l = String(libelle || '').trim();
  if (!l || l.length > 200) return { erreur: 'libellé de l’entrée obligatoire (banque.entrees.questions[].libelle)' };
  const L = await import('./_lmnp.js');
  if (!(an = anValide(an))) return { erreur: 'année illisible' };
  const { verrou } = await porteEcriture({ periode: { decl: 'lmnp', an }, motif }); // 05/12 (SEC1, ST2) : sauvegarde de moins de 26 h ; 06/12 (V6) : période validée = motif écrit
  const chemin = L.decisionsChemin(an);
  return enFile(`decisions|${chemin}`, async () => { // V6 : même file que deciderDoc et deciderPointage sur ce fichier
    const decisions = await L.lireJsonStrict(at, chemin);
    const avantV = decisions[cle];
    decisions[cle] = d;
    decisions[cleLibelle(cle)] = l;
    const { version } = await avecVersion({ verrou, cle, avant: avantV, apres: d }, async () => { // V6 : l'ancienne décision reste lisible ; confirmée seulement si OneDrive accepte
      const r = await fetch(`https://graph.microsoft.com/v1.0${L.cheminApi(chemin)}:/content`, {
        method: 'PUT',
        headers: { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' },
        body: JSON.stringify(decisions)
      });
      if (!r.ok) throw new Error('OneDrive a refusé (' + r.status + ')');
    });
    L.oublierEtat(); // seul le cache de l'état LMNP (les points réglés restent)
    return version ? { ok: true, version } : { ok: true };
  });
}
