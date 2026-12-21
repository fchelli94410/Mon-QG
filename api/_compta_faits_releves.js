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
import { comptesDe, ENTITES, listerReleves, telechargerReleve, rest } from './_compta_journal.js';
import { VERSION_LECTEUR } from '../compta/preuves/releves.js';

export const MAX_TEXTE = 400000; // texte d'un relevé : quelques dizaines de Ko ; au-delà, refusé (jamais coupé)
const SHA = /^[0-9a-f]{64}$/;
/** lot FCI-30 : jeu de l'entité (« releves » = LMNP, nom d'avant ; « releves-fci »… pour une autre) */
export const nomJeu = (/** @type {string} */ entite = 'LMNP') => (entite === 'LMNP' ? 'releves' : `releves-${entite.toLowerCase()}`);
const canon = (/** @type {any} */ x) => JSON.stringify(x, (_k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));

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
  const config = { comptes: [...comptes].map((c) => ({ id: c.id, banque: c.banque, debut: c.debut ?? null, fin: c.fin ?? null, ...(/** @type {any} */ (c).numeros ? { numeros: true } : {}) })).sort((a, b) => a.id.localeCompare(b.id)) };
  const v = actif && actif.valeur;
  const docsVus = envoyes.map((e) => ({ doc: cle(e.empreinte), compte: e.compte, id: e.id, modifie: /** @type {any} */ (fichiers.get(e.empreinte)).modifie })).sort((a, b) => a.doc.localeCompare(b.doc));
  if (!aLire.length && v && v.version_code === VERSION_RELEVES && v.regles_jeu === REGLES_JEU_RELEVES && canon(v.config) === canon(config) && canon(v.manquants) === canon(manquants.map((m) => ({ compte: m.compte, id: m.id })))
    && canon([...v.docs].map((/** @type {any} */ x) => ({ doc: x.doc, compte: x.compte, id: x.id, modifie: x.modifie })).sort((a, b) => a.doc.localeCompare(b.doc))) === canon(docsVus) && v.docs.every((/** @type {any} */ x) => x.journal)) {
    // jeu complet = chaque relevé a toutes ses lignes et l'en-tête en base est le même : aucune ligne ne peut s'ajouter sur un
    // relevé connu (chargerReleve n'ajoute que des rangs manquants) ; le journal n'est relu que si le jeu n'est pas complet
    // relecture 1 (GRAVE) : historique absent (année rangée avant le lot 38, ou écriture échouée) = écrit, même si le jeu est complet
    const sansHisto = !(await faits.jeuActif(nom.replace(/^releves/, 'journal-banque'), an).catch(() => null));
    const h = v.complet && !sansHisto ? { ecrites: 0 } : await historiqueJournal(an, envoyes.map((e) => e.empreinte), faits, nom, d.journal || journalDesReleves, d.maintenant || new Date());
    return { ok: true, deja: true, releves: envoyes.length, aLire: [], aProuver: v.a_prouver.length, docsSansFait: v.docs_sans_fait, complet: v.complet, ecrites: h.ecrites, ...(h.erreur_historique ? { erreur_historique: h.erreur_historique } : {}), ms: Date.now() - t0 };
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
  return { ok: true, deja: false, releves: envoyes.length, lus: nouveaux.size, aLire: [], aProuver: j.a_prouver.length, docsSansFait: j.docs_sans_fait, complet: j.complet, ecrites, ...(h.erreur_historique ? { erreur_historique: h.erreur_historique } : {}), ms: Date.now() - t0 };
}

/**
 * chercher_base, table « soldes » : solde au 31/12 de chaque compte suivi, lu dans le jeu actif « releves » (aucun calcul ici).
 * @param {number} an @param {ReturnType<typeof creerFaits>} [faits] @param {string} [entite] lot FCI-30 (LMNP par défaut)
 */
export async function lignesSoldes(an, faits = creerFaits(stockageQgEtat()), entite = 'LMNP') {
  const actif = await faits.jeuActif(nomJeu(entite), an);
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
