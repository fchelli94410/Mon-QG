// Lot base 4a (21/12/2026, plan de la base v4, lot 4, F2 et F3) : valeurs imprimées des relevés de banque rangées en faits
// (compta/faits/releves.js) par api/_faits.js, sur demande du robot « Journal de banque » (POST /api/compta?op=relevefaits&an=AAAA,
// compta/preuves/charger.mjs). Même échange que les factures (api/_compta_faits_factures.js) : le serveur n'a pas pdftotext.
//   corps { releves: [{ compte, id, nom, empreinte }] } (relevés lus par le robot pour l'exercice : dossiers AAAA et AAAA+1) :
//     relevés dont le document doc:<empreinte>:<version> n'existe pas encore → réponse { aLire: [empreintes] }, rien écrit ;
//     aucun à lire et jeu actif calculé sur les mêmes relevés, la même config et un journal complet → rien lu, rien écrit ;
//   mêmes relevés avec { texte } pour quelques-uns (lots de 10 au plus) : le serveur re-télécharge chaque PDF, refait son
//     empreinte (différente = rien écrit), range doc + faits ; quand plus aucun ne manque, refait le jeu « releves » depuis les
//     faits rangés et le journal de banque (compta_releves, compta_lignes : lecture seule), puis sa fin si le jeu a changé.
// Lu une fois : un relevé déjà rangé n'est ni relu ni réécrit. Un relevé de l'exercice (dossier AAAA) non envoyé = « à prouver ».
// Réponses en comptes seulement (journal public du robot).
import { creerFaits, stockageQgEtat, cleDoc } from './_faits.js';
import { faitsReleve, jeuReleves, jeuJournalBanque, VERSION_RELEVES, REGLES_JEU_RELEVES } from '../compta/faits/releves.js';
import { comptesDe, ENTITES, SUIVIS, listerReleves, telechargerReleve, rest } from './_compta_journal.js';
import { facturesControlees, annuelsControles, fraisControles, ventesControlees, achatsControles, ventesEtapeC, entreesDe, nomJeuDocuments } from './_compta_faits_documents.js';
import { soldesClientsN1 } from '../compta/faits/ventes-entite.js';
import { jeuBanqueEntite, reglesDe, nomJeuClassement, STATUTS, entreesAvenant } from '../compta/faits/banque-entite.js';
import { jeuBanqueProvisoire, nomJeuClassementProvisoire, STATUT_PROVISOIRE } from '../compta/faits/banque-entite.js'; // lot 2026-prov-2
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';
import { rangerTvaEntite } from './_compta_faits_tva.js';

export const MAX_TEXTE = 400000; // texte d'un relevé : quelques dizaines de Ko ; au-delà, refusé (jamais coupé)
const SHA = /^[0-9a-f]{64}$/;
/** lot FCI-30 : jeu de l'entité (« releves » = LMNP, nom d'avant ; « releves-fci »… pour une autre) */
export const nomJeu = (/** @type {string} */ entite = 'LMNP') => (entite === 'LMNP' ? 'releves' : `releves-${entite.toLowerCase()}`);
const canon = (/** @type {any} */ x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

/** réglage des comptes suivis gardé dans le jeu des relevés (comparé ici et par api/_compta_societe_base.js) @param {any[]} comptes */
export const configReleves = (comptes) => ({ comptes: [...comptes].map((c) => ({ id: c.id, banque: c.banque, debut: c.debut ?? null, fin: c.fin ?? null, ...(c.numeros ? { numeros: true } : {}) })).sort((a, b) => a.id.localeCompare(b.id)) });

/** en-têtes et lignes du journal de banque (version du lecteur de l'étape 2) des relevés donnés, par empreinte ; lecture seule */
export async function journalDesReleves(/** @type {string[]} */ shas, base = rest) {
  /** @type {Map<string, { releve: any, lignes: any[] }>} */ const m = new Map();
  const v = encodeURIComponent(VERSION_LECTEUR);
  for (let i = 0; i < shas.length; i += 20) {
    const dans = encodeURIComponent(`(${shas.slice(i, i + 20).filter((s) => SHA.test(s)).join(',')})`);
    for (const e of (await base(`compta_releves?empreinte=in.${dans}&version_lecteur=eq.${v}&select=empreinte,compte,du,au,ancien,nouveau,total_debit,total_credit,operations`)) || []) m.set(e.empreinte, { releve: e, lignes: [] });
    for (let o = 0; ; o += 1000) {
      const p = (await base(`compta_lignes?releve=in.${dans}&version_lecteur=eq.${v}&select=releve,rang,date_op,montant,libelle&order=releve,rang&limit=1000&offset=${o}`)) || [];
      for (const l of p) { const x = m.get(l.releve); if (x) x.lignes.push({ rang: l.rang, date_op: l.date_op, montant: Number(l.montant), libelle: l.libelle }); }
      if (p.length < 1000) break;
    }
  }
  return m;
}

/**
 * Lot 38 (métrique 11c) : historique du journal de banque des relevés de l'exercice (jeu « journal-banque[-entité] » + fin quand
 * le jeu actif diffère). Écrit APRÈS le jeu des relevés, avec sa propre erreur : un échec ici ne change jamais la réponse du rangement.
 * @param {number} an @param {string[]} shas @param {ReturnType<typeof creerFaits>} faits @param {string} nom
 * @param {(shas: string[]) => Promise<Map<string, any>>} lireJournal @param {Date} maintenant @param {Map<string, any>} [journal] déjà lu
 */
export async function historiqueJournal(an, shas, faits, nom, lireJournal, maintenant, journal) {
  try {
    const jn = nom.replace(/^releves/, 'journal-banque');
    const [j, actif] = await Promise.all([journal || lireJournal(shas), faits.jeuActif(jn, an)]);
    const h = jeuJournalBanque(an, j, actif, maintenant, jn);
    return { ecrites: h.fin ? (await faits.ajouter([h.jeu, h.fin])).ecrites : 0 };
  } catch (e) { return { ecrites: 0, erreur_historique: String(/** @type {Error} */ (e).message).replace(/\d{5,}/g, '…').slice(0, 160) }; }
}

/**
 * @param {string} at @param {number} an @param {{ releves?: { compte: string, id: string, nom: string, empreinte: string, texte?: string, origine?: 'texte'|'ocr' }[] }} corps
 * @param {{ faits?: ReturnType<typeof creerFaits>, comptes?: { id: string, banque: string, debut?: string | null, fin?: string | null }[], lister?: typeof listerReleves,
 *   telecharger?: (at: string, compte: string, id: string) => Promise<{ empreinte: string }>, journal?: (shas: string[]) => Promise<Map<string, any>>, maintenant?: Date }} [d]
 * @param {string} [entite] lot FCI-30 : comptes suivis de cette entité, jeu à son nom (LMNP par défaut)
 */
export async function rangerReleves(at, an, corps = {}, d = {}, entite = 'LMNP') {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  if (!d.comptes && !ENTITES.includes(entite)) return { ok: false, erreur: 'entité sans compte suivi' };
  const t0 = Date.now();
  const faits = d.faits || creerFaits(stockageQgEtat());
  const comptes = d.comptes || comptesDe(entite), nom = nomJeu(entite);
  const envoyes = Array.isArray(corps.releves) ? corps.releves : [];
  if (!envoyes.length) return { ok: false, erreur: 'aucun relevé envoyé' };
  for (const e of envoyes) if (!e || typeof e !== 'object' || !comptes.some((c) => c.id === e.compte) || typeof e.id !== 'string' || !SHA.test(String(e.empreinte)) || (e.origine !== undefined && !['texte', 'ocr'].includes(e.origine))) return { ok: false, erreur: 'relevé illisible dans l\'envoi (compte suivi, id, empreinte) : rien écrit' };
  if (new Set(envoyes.map((e) => e.empreinte)).size !== envoyes.length) return { ok: false, erreur: 'même relevé deux fois dans l\'envoi : rien écrit' };
  // le serveur dit quels fichiers sont des relevés de l'exercice (dossiers AAAA et AAAA+1 des comptes suivis), jamais le robot
  const liste = await (d.lister || listerReleves)(at, an, entite);
  if (!liste || !liste.ok) return { ok: false, erreur: 'liste des relevés illisible' };
  /** @type {Map<string, { nom: string, modifie: string | null }>} */ const fichiers = new Map();
  for (const e of envoyes) {
    const lc = (/** @type {any[]} */ (liste.comptes || [])).find((/** @type {any} */ c) => c.id === e.compte);
    const f = lc && [...(lc.annee || []), ...(lc.suivante || [])].find((/** @type {any} */ x) => x.id === e.id);
    if (!f) return { ok: false, erreur: 'relevé hors des dossiers du compte suivi : rien écrit' };
    fichiers.set(e.empreinte, { nom: f.nom, modifie: f.modifie || null });
  }
  const manquants = (liste.comptes || []).filter((/** @type {any} */ c) => comptes.some((x) => x.id === c.id)).flatMap((/** @type {any} */ c) => (c.annee || []).filter((/** @type {any} */ f) => !envoyes.some((e) => e.compte === c.id && e.id === f.id)).map((/** @type {any} */ f) => ({ compte: c.id, id: f.id, nom: f.nom })));
  const cle = (/** @type {string} */ s) => cleDoc(s, VERSION_RELEVES);
  const [existants, actif] = await Promise.all([faits.lire(envoyes.map((e) => cle(e.empreinte))), faits.jeuActif(nom, an)]);
  const aLire = envoyes.filter((e) => !existants.has(cle(e.empreinte)));
  const avecTexte = aLire.filter((e) => typeof e.texte === 'string');
  if (aLire.length && !avecTexte.length) return { ok: true, deja: false, aLire: aLire.map((e) => e.empreinte), ecrites: 0, ms: Date.now() - t0 };
  const config = configReleves(comptes);
  const v = actif && actif.valeur;
  const docsVus = envoyes.map((e) => ({ doc: cle(e.empreinte), compte: e.compte, id: e.id, modifie: /** @type {any} */ (fichiers.get(e.empreinte)).modifie })).sort((a, b) => a.doc.localeCompare(b.doc));
  if (!aLire.length && v && v.version_code === VERSION_RELEVES && v.regles_jeu === REGLES_JEU_RELEVES && canon(v.config) === canon(config) && canon(v.manquants) === canon(manquants.map((m) => ({ compte: m.compte, id: m.id })))
    && canon([...v.docs].map((/** @type {any} */ x) => ({ doc: x.doc, compte: x.compte, id: x.id, modifie: x.modifie })).sort((a, b) => a.doc.localeCompare(b.doc))) === canon(docsVus) && v.docs.every((/** @type {any} */ x) => x.journal)) {
    // jeu complet = chaque relevé a toutes ses lignes et l'en-tête en base est le même : aucune ligne ne peut s'ajouter sur un
    // relevé connu (chargerReleve n'ajoute que des rangs manquants) ; le journal n'est relu que si le jeu n'est pas complet
    // relecture 1 (GRAVE) : historique absent (année rangée avant le lot 38, ou écriture échouée) = écrit, même si le jeu est complet
    const sansHisto = !(await faits.jeuActif(nom.replace(/^releves/, 'journal-banque'), an).catch(() => null));
    const h = v.complet && !sansHisto ? { ecrites: 0 } : await historiqueJournal(an, envoyes.map((e) => e.empreinte), faits, nom, d.journal || journalDesReleves, d.maintenant || new Date());
    return { ok: true, deja: true, releves: envoyes.length, aLire: [], aProuver: v.a_prouver.length, docsSansFait: v.docs_sans_fait, complet: v.complet, ecrites: h.ecrites, ...(h.erreur_historique ? { erreur_historique: h.erreur_historique } : {}), ms: Date.now() - t0, ...(await classementApres(an, entite, faits, d)) };
  }
  // tout est contrôlé AVANT la moindre écriture : texte, banque, empreinte du PDF re-téléchargé
  for (const e of avecTexte) if (/** @type {string} */ (e.texte).length > MAX_TEXTE) return { ok: false, erreur: 'texte d\'un relevé trop long : rien écrit' };
  const pdfs = await Promise.all(avecTexte.map((e) => (d.telecharger || telechargerReleve)(at, e.compte, e.id)));
  if (pdfs.some((p, i) => p.empreinte !== avecTexte[i].empreinte)) return { ok: false, erreur: 'empreinte envoyée différente du PDF re-téléchargé : rien écrit' };
  /** @type {Map<string, { doc: [string, any], faits: [string, any][] }>} */ const nouveaux = new Map();
  for (const e of avecTexte) {
    const c = /** @type {{ banque: any }} */ (comptes.find((x) => x.id === e.compte)), f = /** @type {{ nom: string, modifie: string | null }} */ (fichiers.get(e.empreinte));
    const r = faitsReleve({ texte: /** @type {string} */ (e.texte), banque: c.banque, octetsSha: e.empreinte, nom: f.nom, id: e.id, modifie: f.modifie, origine: e.origine === 'ocr' ? 'ocr' : 'texte' });
    nouveaux.set(e.empreinte, { doc: r.doc, faits: r.faits });
  }
  let ecrites = 0;
  if (nouveaux.size) ecrites += (await faits.ajouter([...nouveaux.values()].flatMap((x) => [x.doc, ...x.faits]))).ecrites;
  const reste = aLire.filter((e) => !nouveaux.has(e.empreinte));
  if (reste.length) return { ok: true, deja: false, lus: nouveaux.size, aLire: reste.map((e) => e.empreinte), ecrites, ms: Date.now() - t0 };
  const docs = [];
  for (const e of envoyes) {
    const n = nouveaux.get(e.empreinte), f = /** @type {{ nom: string, modifie: string | null }} */ (fichiers.get(e.empreinte));
    const dv = n ? n.doc[1] : existants.get(cle(e.empreinte));
    const l = n ? n.faits : [...(await faits.faitsDuDoc('releve', cle(e.empreinte))), ...(await faits.faitsDuDoc('carte', cle(e.empreinte)))].filter(([, y]) => y.texte_sha === dv.texte_sha);
    docs.push({ doc: cle(e.empreinte), compte: e.compte, id: e.id, nom: f.nom, modifie: f.modifie, texte_sha: dv.texte_sha || null, faits: l });
  }
  const journal = await (d.journal || journalDesReleves)(envoyes.map((e) => e.empreinte));
  const { jeu, fin } = jeuReleves(an, { comptes: config.comptes, docs, journal, manquants }, d.maintenant || new Date(), nom);
  ecrites += (await faits.ajouter(actif && actif.cle === jeu[0] ? [jeu] : [jeu, fin])).ecrites;
  const h = await historiqueJournal(an, envoyes.map((e) => e.empreinte), faits, nom, d.journal || journalDesReleves, d.maintenant || new Date(), journal);
  ecrites += h.ecrites;
  const j = jeu[1];
  return { ok: true, deja: false, releves: envoyes.length, lus: nouveaux.size, aLire: [], aProuver: j.a_prouver.length, docsSansFait: j.docs_sans_fait, complet: j.complet, ecrites, ...(h.erreur_historique ? { erreur_historique: h.erreur_historique } : {}), ms: Date.now() - t0, ...(await classementApres(an, entite, faits, d)) };
}

/** lot FCI-31a : après les relevés d'une entité qui a des règles, son jeu « classement-<entité> » (jamais LMNP, jamais en test injecté) */
async function classementApres(/** @type {number} */ an, /** @type {string} */ entite, /** @type {any} */ faits, /** @type {any} */ d) {
  if (entite === 'LMNP' || d.comptes || !reglesDe(entite)) return {};
  try { return { classement: await rangerClassementEntite(an, entite, { faits, maintenant: d.maintenant }) }; } catch (e) { return { classement: { ok: false, erreur: String(/** @type {any} */ (e).message || e).slice(0, 200) } }; }
}

/** lot annee-en-cours-1 : raisons du jeu (compta/faits/releves.js) qui disent seulement que l'année n'est pas finie */
const RAISONS_FIN = ['fin d\'année non couverte', 'solde au 31/12 non calculé : relevés de l\'année incomplets'];
export const manqueSeulementLaFin = (/** @type {any} */ v) => Array.isArray(v.a_prouver) && v.a_prouver.length > 0 && v.a_prouver.every((/** @type {any} */ x) => RAISONS_FIN.includes(x.raison))
  && v.a_prouver.some((/** @type {any} */ x) => x.raison === RAISONS_FIN[0]) && v.docs_sans_fait === 0 && Array.isArray(v.manquants) && v.manquants.length === 0;

/**
 * Lot FCI-31a : jeu « classement-<entité> » = statut de chaque ligne de banque de l'exercice (compta/faits/banque-entite.js).
 * Population = lignes du journal de banque des relevés du jeu « releves-<entité> » actif, qui doit être complet (sinon rien écrit).
 * @param {number} an @param {string} entite
 * @param {{ faits?: ReturnType<typeof creerFaits>, journal?: typeof journalDesReleves, autres?: (an: number, entite: string) => Promise<any[]>, maintenant?: Date }} [d]
 *   lot FCI-34-471-causes-1 : état des relevés des autres comptes (etatAutresComptes, même lecteur du journal) passé au classement
 */
export async function rangerClassementEntite(an, entite, d = {}) {
  if (entite === 'LMNP' || !reglesDe(entite)) return { ok: false, erreur: 'entité sans règles de classement' };
  const faits = d.faits || creerFaits(stockageQgEtat());
  const rel = await faits.jeuActif(nomJeu(entite), an);
  // lot annee-en-cours-1 : code fermé quand il ne manque QUE la fin d'année (le robot décide si elle est déjà attendue)
  // lot 2026-prov-2 : dans ce seul cas, classement rangé dans un jeu provisoire à part (jamais lu par le journal, la TVA ni la validation)
  const prov = !!rel && !rel.valeur.complet && manqueSeulementLaFin(rel.valeur);
  if (!rel || (!rel.valeur.complet && !prov)) return { ok: false, erreur: 'relevés de l\'exercice incomplets : classement non calculé' };
  const nom = prov ? nomJeuClassementProvisoire(entite) : nomJeuClassement(entite), actif = await faits.jeuActif(nom, an);
  const docs = /** @type {any[]} */ (rel.valeur.docs);
  const journal = await (d.journal || journalDesReleves)(docs.map((x) => x.doc.split(':')[1]));
  if (docs.some((x) => !journal.has(x.doc.split(':')[1]))) return { ok: false, erreur: 'relevé absent du journal de banque : classement non calculé' };
  const lignes = docs.flatMap((x) => { const sha = x.doc.split(':')[1]; return /** @type {any} */ (journal.get(sha)).lignes.map((/** @type {any} */ l) => ({ id: `${x.compte}|${sha}|${l.rang}`, compte: x.compte, date: l.date_op, montant: l.montant, libelle: l.libelle })); });
  const autres = await (d.autres || lignesAutresComptes)(an, entite);
  const autresEtat = await etatAutresComptes(an, entite, faits, autres, d.journal || journalDesReleves); // lot FCI-34-471-causes-1 (C1)
  const docs2 = await facturesControlees(an, entite, faits); // lot FCI-31b-1 : relevés de factures contrôlés (famille 2)
  const annuels = await annuelsControles(an, entite, faits); // lot FCI-31b-2 : relevés annuels et historique des titres contrôlés (familles 13, 14)
  const frais = await fraisControles(an, entite, faits); // lot FCI-31c-2b-1 : notes de frais et relevés de km (famille 7)
  const ventes = await ventesControlees(an, entite, faits); // lot FCI-31d-2 : factures émises (famille 12)
  const achats = await achatsControles(an, entite, faits); // lot FCI-32-achats-2 : factures d'achat (familles de l'entrée « achats »)
  // lot FCI-32-5 : étape C du lien encaissement-facture : toutes les factures émises et soldes clients du FEC de l'exercice précédent (faits rangés)
  const fecN1 = await faits.jeuActif(`fec-${String(entite).toLowerCase()}`, an - 1);
  const fecLus = fecN1 && fecN1.valeur && fecN1.valeur.doc ? (await faits.faitsDuDoc('fec', fecN1.valeur.doc, { max: 200000 })).map((/** @type {[string, any]} */ [, v]) => v) : null;
  // relecture 2 du 28/12/2026 (FAIBLE 3) : même garde que api/_compta_journal_entite.js : nombre de faits lus ≠ « lignes » du jeu = FEC N-1 non lu
  const fecFaits = fecLus && fecN1 && Number.isInteger(fecN1.valeur.lignes) && fecLus.length === fecN1.valeur.lignes ? fecLus : null;
  const ventesC = { ...(await ventesEtapeC(an, entite, faits)), fecN1: soldesClientsN1(fecFaits), fecN1Cle: fecN1 ? fecN1.cle : null };
  // clés des jeux de documents lus, par entrée (une nouvelle clé d'un seul jeu change la clé du classement) ; null sans entrée
  const entrees = entreesDe(entite);
  const documents = entrees.length ? Object.fromEntries(await Promise.all(entrees.map(async (x) => [x.id, x.id === 'factures' ? docs2.documents : (annuels.find((a) => a.id === x.id) || { jeu: (await faits.jeuActif(nomJeuDocuments(entite, x.id), an))?.cle ?? null }).jeu]))) : null;
  const avenants = await avenantsRanges(reglesDe(entite), faits); // lot FCI-32-9 : avenant signé rangé en base (une clé lue, jamais le scan)
  const entrees2 = { lignes, autres, autresEtat, releves: rel.cle, ...docs2, documents, annuels, frais, ventes, achats, ventesC, avenants };
  const { jeu, fin, juge } = prov ? jeuBanqueProvisoire(entite, an, entrees2, d.maintenant || new Date(), rel.valeur) : jeuBanqueEntite(entite, an, entrees2, d.maintenant || new Date());
  const ecrites = actif && actif.cle === jeu[0] ? 0 : (await faits.ajouter([jeu, fin])).ecrites;
  if (prov) return { ok: true, provisoire: true, code: 'fin-annee', statut: STATUT_PROVISOIRE, jeu: nom, lignes: juge.total, aProuver: juge.parStatut['a-prouver'].lignes, reliees: juge.parStatut.reliee.lignes, annulees: juge.parStatut.annulee.lignes, sansRegle: juge.sansRegle, facturesSansLigne: null, sansLigne: null, relieesParTotal: juge.parTotal, notesReliees: juge.notesReliees, ventesReliees: juge.ventesReliees, ecrites };
  // lot FCI-32-1 : cases de TVA par trimestre, depuis ce classement (erreur rendue, jamais bloquante pour le classement)
  let tva;
  if (reglesDe(entite).tva) try { tva = await rangerTvaEntite(an, entite, { faits, classement: jeu, ventes, factures: docs2.factures, achats: achats ? achats.factures : [], maintenant: d.maintenant }); } catch (e) { tva = { ok: false, erreur: String(/** @type {any} */ (e).message || e).slice(0, 200) }; }
  return { ok: true, tva, jeu: nom, lignes: juge.total, aProuver: juge.parStatut['a-prouver'].lignes, reliees: juge.parStatut.reliee.lignes, annulees: juge.parStatut.annulee.lignes, sansRegle: juge.sansRegle, facturesSansLigne: juge.sansLigne.filter((x) => /^facture/.test(x.raison)).length, sansLigne: juge.sansLigne.length, relieesParTotal: juge.parTotal, notesReliees: juge.notesReliees, ventesReliees: juge.ventesReliees, achatsRelies: juge.achatsRelies, ecrites };
}

/**
 * Lot FCI-32-9 : pour chaque entrée de documents qui porte l'empreinte d'un avenant signé (entreesAvenant), lit la seule clé
 * « piece_lue:<empreinte> » (écrite par lire_piece_jointe) : rangé = objet avec noms non vides (même test que raisonEmpreinte).
 * Le scan n'est jamais relu, son texte (texte-piece:) jamais lu. Aucune entrée = aucune lecture. Base muette : l'erreur remonte
 * (classement non calculé pour ce passage, jeu précédent gardé), jamais lue comme « non rangé ».
 * @param {any} cfg @param {{ lire: (c: string[]) => Promise<Map<string, any>> }} faits
 */
export async function avenantsRanges(cfg, faits) {
  const out = [];
  for (const e of entreesAvenant(cfg)) {
    const cle = `piece_lue:${e.scan}`, v = (await faits.lire([cle])).get(cle);
    out.push({ ...e, range: !!v && typeof v === 'object' && Array.isArray(v.noms) && v.noms.length > 0 });
  }
  return out;
}

/** lignes de l'exercice des comptes suivis d'AUTRES entités (jambes en face des familles 6/10/11) */
export async function lignesAutresComptes(/** @type {number} */ an, /** @type {string} */ entite, base = rest) {
  const ids = SUIVIS.comptes.map((/** @type {any} */ c) => c.id).filter((/** @type {string} */ id) => !comptesDe(entite).some((c) => c.id === id));
  const v = encodeURIComponent(VERSION_LECTEUR), out = [];
  for (let o = 0; ids.length; o += 1000) {
    const p = (await base(`compta_lignes?version_lecteur=eq.${v}&compte=in.(${ids.join(',')})&date_op=gte.${an}-01-01&date_op=lte.${an}-12-31&select=compte,releve,rang,date_op,montant,libelle&order=id&limit=1000&offset=${o}`)) || [];
    out.push(...p.map((/** @type {any} */ l) => ({ id: `${l.compte}|${l.releve}|${l.rang}`, compte: l.compte, date: l.date_op, montant: Number(l.montant), libelle: l.libelle })));
    if (p.length < 1000) break;
  }
  return out;
}

/**
 * Lot FCI-34-471-causes-1 (C1, avis G1 et M8) : relevés de l'exercice de chaque AUTRE compte suivi complets ou non, sans 2e calcul de
 * complétude : états par soldesDuJeu (même calcul que lignesSoldes), relevés du champ docs de la même valeur de jeu. Compte « complet »
 * seulement si : un jeu actif d'une de ses entités est « complet » (true) et le porte « prouve » avec au moins un relevé ; aucun jeu actif
 * d'une de ses entités ne le porte non prouvé ; CHAQUE relevé du compte dans ces jeux est au journal de banque à la version du lecteur
 * (journalDesReleves, même garde que rangerClassementEntite) ; chaque ligne lue du compte vient d'un de ces relevés. Valeur illisible :
 * jamais complet. Fonction pure. @param {{ an: number, comptes: any[], jeux: Map<string, any>, journal: Set<string> | Map<string, any>, lignes: any[] }} e
 * @returns {Record<string, { complet: boolean, cle: string | null }>}
 */
export function jugerAutresReleves({ an, comptes, jeux, journal, lignes }) {
  /** @type {Record<string, { complet: boolean, cle: string | null }>} */ const out = {};
  const deLexercice = (/** @type {any} */ c) => (!c.debut || String(c.debut) <= `${an}-12-31`) && (!c.fin || String(c.fin) >= `${an}-01-01`);
  for (const c of comptes.filter(deLexercice)) {
    let prouve = null, non = null;
    /** @type {Set<string>} */ const shas = new Set();
    for (const E of c.entites || []) {
      const a = jeux.get(E);
      if (!a) continue;
      const v = a.valeur && typeof a.valeur === 'object' ? a.valeur : null;
      const docs = v && Array.isArray(v.docs) ? v.docs.filter((/** @type {any} */ d) => d && d.compte === c.id) : null;
      let s = null;
      try { s = v && Array.isArray(v.comptes) && Array.isArray(v.a_prouver) ? soldesDuJeu(a) : null; } catch { s = null; }
      const l = s ? s.lignes.find((/** @type {any} */ x) => x.compte === c.id) : null;
      const porte = !!l || !!(docs && docs.length);
      if (!porte && s && docs) continue; // jeu lisible qui ne porte pas ce compte
      const bon = !!s && v.complet === true && !!l && l.statut === 'prouve' && !!docs && docs.length > 0
        && docs.every((/** @type {any} */ d) => typeof d.doc === 'string' && journal.has(d.doc.split(':')[1]));
      if (bon) { prouve = prouve || a.cle; for (const d of /** @type {any[]} */ (docs)) shas.add(d.doc.split(':')[1]); } else non = non || a.cle || null;
    }
    const lu = lignes.filter((x) => x && x.compte === c.id).every((x) => shas.has(String(x.id).split('|')[1]));
    const complet = !!prouve && !non && lu;
    out[c.id] = { complet, cle: complet ? prouve : (non ?? prouve ?? null) };
  }
  return out;
}

/**
 * Lot FCI-34-471-causes-1 : état des relevés des autres comptes suivis d'une entité (jugerAutresReleves) ; jeu de chaque entité lu UNE
 * fois, journal de banque lu une fois. Erreur de lecture : remonte (classement non calculé, jeu précédent gardé).
 * @param {number} an @param {string} entite @param {any} faits @param {any[]} autres lignes lues (lignesAutresComptes) @param {typeof journalDesReleves} [lire]
 */
export async function etatAutresComptes(an, entite, faits, autres, lire = journalDesReleves) {
  const comptes = SUIVIS.comptes.filter((/** @type {any} */ c) => !comptesDe(entite).some((x) => x.id === c.id));
  /** @type {Map<string, any>} */ const jeux = new Map();
  for (const E of [...new Set(comptes.flatMap((/** @type {any} */ c) => c.entites || []))]) jeux.set(E, await faits.jeuActif(nomJeu(E), an));
  const ids = new Set(comptes.map((/** @type {any} */ c) => c.id));
  const shas = [...new Set([...jeux.values()].flatMap((a) => (a && a.valeur && Array.isArray(a.valeur.docs) ? a.valeur.docs : []).filter((/** @type {any} */ d) => d && ids.has(d.compte) && typeof d.doc === 'string').map((/** @type {any} */ d) => d.doc.split(':')[1])))];
  const journal = shas.length ? await lire(shas) : new Map();
  return jugerAutresReleves({ an, comptes, jeux, journal, lignes: autres });
}

/**
 * chercher_base, table « soldes » : solde au 31/12 de chaque compte suivi, lu dans le jeu actif « releves » (aucun calcul ici).
 * @param {number} an @param {ReturnType<typeof creerFaits>} [faits] @param {string} [entite] lot FCI-30 (LMNP par défaut)
 */
export async function lignesSoldes(an, faits = creerFaits(stockageQgEtat()), entite = 'LMNP') {
  return soldesDuJeu(await faits.jeuActif(nomJeu(entite), an));
}

/**
 * Lot FCI-34-471-causes-1 : calcul de lignesSoldes sur la valeur du jeu actif déjà lue (une seule lecture par entité, aucun 2e calcul).
 * @param {any} actif jeu actif « releves[-entité] » ({ cle, valeur }) ou null
 */
export function soldesDuJeu(actif) {
  if (!actif) return { jeu: null, complet: false, compteurs: null, a_prouver: [], lignes: [] };
  const j = actif.valeur;
  // relecture lot 4a (MOYEN 1) : « prouvé » seulement si le solde est calculé ET qu'aucun point à prouver de ce compte ne reste ouvert
  const lignes = j.comptes.map((/** @type {any} */ c) => {
    const raisons = j.a_prouver.filter((/** @type {any} */ x) => x.compte === c.compte).map((/** @type {any} */ x) => x.raison);
    const prouve = c.solde_31_12 !== null && !raisons.length;
    return { compte: c.compte, banque: c.banque, montant: c.solde_31_12, montant_verifie: prouve,
      statut: prouve ? 'prouve' : 'a-prouver', solde_ouverture: c.solde_ouverture, releves: c.releves.length, raisons };
  });
  return { jeu: actif.cle, complet: j.complet, compteurs: j.compteurs, a_prouver: j.a_prouver, lignes };
}

/**
 * Lot FCI-31a, chercher_base table « banque » d'une entité : lignes du jeu actif « classement-<entité> », aucun calcul ici.
 * @param {number} an @param {string} entite @param {{ statut?: string, mois?: string }} a @param {string} q @param {ReturnType<typeof creerFaits>} faits @param {{ provisoire?: boolean }} [o]
 */
export async function chercherBanqueEntite(an, entite, a, q, faits, o = {}) {
  if (!reglesDe(entite)) return { erreur: `domaine sans règles de classement (connus : lmnp, perso, ${ENTITES.filter((x) => reglesDe(x)).map((x) => x.toLowerCase()).join(', ')})` };
  if (a.statut && !STATUTS.includes(a.statut)) return { erreur: `statut inconnu (${STATUTS.join(', ')})` };
  // lot 2026-prov-2 : o.provisoire (paramètre à part, posé par chercher_base seulement) : sans jeu définitif, le jeu provisoire, dit comme tel
  const actif = (await faits.jeuActif(nomJeuClassement(entite), an)) || (o.provisoire === true ? await faits.jeuActif(nomJeuClassementProvisoire(entite), an) : null);
  if (!actif) return { lignes: [], enPlus: { jeu: null, complet: false, note: 'aucun passage complet du robot « Journal de banque » pour cette entité et cet exercice' } };
  const j = actif.valeur, bas = (/** @type {any} */ x) => String(x ?? '').toLowerCase();
  const lignes = j.lignes.map((/** @type {any[]} */ r) => Object.fromEntries(j.colonnes.map((/** @type {string} */ c, /** @type {number} */ i) => [c, r[i]])))
    .filter((/** @type {any} */ l) => (!a.statut || l.statut === a.statut) && (!a.mois || String(l.date).startsWith(`${an}-${String(a.mois).padStart(2, '0')}`)) && (!q || [l.libelle, l.regle, l.raison, l.compte].some((x) => bas(x).includes(bas(q)))));
  return { lignes, enPlus: { jeu: actif.cle, complet: j.complet, ...(j.provisoire ? { provisoire: j.provisoire } : {}), compteurs: j.compteurs, montants: j.montants, montant_est: 'montant signé de la ligne de banque (centimes, débit < 0) ; statut fermé reliee / annulee / a-prouver + raison (compta/faits/banque-entite.js)' } };
}
