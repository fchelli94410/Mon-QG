// Lot base 2 (21/12/2026) : range le FEC du cabinet de l'exercice en faits (compta/faits/fec.js) par api/_faits.js, sur
// demande du robot « Comptes intermédiaires » (POST /api/compta?op=fecfaits&an=AAAA). Lu une fois, rangé en bloc :
// si le jeu actif vient déjà du même fichier (id + date de modification OneDrive), rien n'est téléchargé ni écrit.
// Réponse en comptes seulement (aucun montant : journal public des robots).
import { creerFaits, stockageQgEtat, cleDoc } from './_faits.js';
import { createRequire } from 'node:module';
import { faitsDuFec, jeuDuFec, VERSION_FEC, VERSION_FEC_ENTITE, libellesDuFec, jeuLibellesFec, MOT_FEC_LIBELLES, VERSION_FEC_LIBELLES } from '../compta/faits/fec.js';
import { createHash } from 'node:crypto';
import { INTERMEDIAIRES, SIREN_LMNP, choisirFec, telechargerItem, FecAmbigu } from './_compta_intermediaires.js';
import { sansCabinet } from '../compta/preuves/annee-en-cours.js';
import { dossierExiste, enfants } from './_compta_journal.js';
import { LMNP } from './_config.js';

const req = createRequire(import.meta.url);
/** @type {{ fec: Record<string, { racine: string, dossier: string, sous_dossier: string, motif: string }>, pieces?: Record<string, { jur?: { siren_entite?: string } }> }} */
const JOURNAL = req('../config/journal-entites.json');
const GRAPH = 'https://graph.microsoft.com/v1.0/me/drive';
const chemin = (/** @type {string} */ c) => c.split('/').map(encodeURIComponent).join('/');

/** sous-dossiers d'un dossier OneDrive (nom seulement) @param {string} at @param {string} dossier */
async function sousDossiers(at, dossier) {
  /** @type {string[]} */ const out = [];
  let url = `${GRAPH}/root:/${chemin(dossier)}:/children?$select=name,folder&$top=200`;
  while (url) {
    const r = await fetch(url, { headers: { Authorization: `Bearer ${at}` } });
    if (r.status === 404) return out;
    if (!r.ok) throw new Error(`OneDrive ${r.status} (sous-dossiers)`);
    const j = await r.json();
    for (const x of j.value || []) if (x.folder) out.push(x.name);
    url = j['@odata.nextLink'] || '';
  }
  return out;
}

/**
 * Lot C1 (21/12/2026) : FEC d'une entité (config/journal-entites.json › fec.<ENTITÉ>) : sous-dossier le plus récent dont le nom
 * suit « sous_dossier », fichier de l'exercice suivant « motif ». null si absent.
 * @param {string} at @param {number} an @param {string} entite @param {{ lister?: typeof enfants, dossiers?: typeof sousDossiers, existe?: typeof dossierExiste }} [d]
 */
export async function choisirFecEntite(at, an, entite, d = {}) {
  const c = (JOURNAL.fec || {})[entite];
  if (!c) throw new Error('entité sans source de FEC en config');
  const base = `${c.racine}/${c.dossier}`;
  const sd = (await (d.dossiers || sousDossiers)(at, base)).filter((n) => new RegExp(c.sous_dossier).test(n)).sort();
  // lot annee-en-cours-1 : dossier introuvable = erreur, jamais « absent »
  const present = d.existe || (d.lister || d.dossiers ? async () => true : dossierExiste);
  if (!sd.length) { if (!(await present(at, base))) throw new FecAmbigu('dossier des FEC introuvable'); return null; }
  const re = new RegExp(c.motif.replace('{an}', String(an)));
  const dossier = `${base}/${sd[sd.length - 1]}`, tous = await (d.lister || enfants)(at, dossier);
  const l = tous.filter((x) => re.test(x.nom)).sort((x, y) => x.nom.localeCompare(y.nom));
  if (l.length) return l[l.length - 1];
  if (!tous.length && !(await present(at, dossier))) throw new FecAmbigu('dossier des FEC introuvable');
  // fichier qui se dit FEC de l'année sous un autre nom que le motif : à regarder, jamais « absent »
  if (tous.some((x) => new RegExp(`FEC ?${an}`, 'i').test(x.nom))) throw new FecAmbigu('FEC à vérifier : un fichier porte ce nom et cette année, hors du motif attendu');
  return null;
}

/**
 * Lot annee-sans-cabinet-1 : FEC du loueur pour une année sans cabinet : cherché, jamais rangé (l'appli ne se compare pas à elle-même).
 * Dossiers des échanges et de l'archive regardés tous les deux ; introuvable = erreur, jamais « absent ». Tout fichier qui se dit
 * FEC de l'année est à vérifier, sauf celui d'une autre société (autre SIREN dans son nom, ou nom d'une entité suivie).
 * @param {string} at @param {number} an @param {{ lister?: typeof enfants, existe?: typeof dossierExiste, siren?: string | null }} [d]
 * @returns {Promise<string | null>} erreur, ou null si aucun FEC de l'année
 */
export async function fecSansCabinet(at, an, d = {}) {
  const siren = d.siren !== undefined ? d.siren : SIREN_LMNP, sources = [INTERMEDIAIRES.fec, ...(INTERMEDIAIRES.fec.archives || [])];
  // nom convenu d'un autre exercice = pas celui-ci ; sinon tout nom qui porte « FEC » et l'année, où qu'elle soit (date de rangement en tête ôtée)
  const convenus = sources.map((x) => new RegExp(x.motif.replace('{an}', '(?<an>\\d{4})')));
  const dit = (/** @type {string} */ nom) => { const a = convenus.map((re) => re.exec(nom)?.groups?.an).find(Boolean), n = nom.replace(/^\d{4}-\d\d-\d\d/, ''); return a ? a === String(an) : /(?<!\p{L})FEC/iu.test(n) && n.includes(String(an)); };
  const autres = Object.keys(JOURNAL.fec || {}).map((e) => new RegExp(`(^|[^A-Z])${e}([^A-Z]|$)`, 'i'));
  const dUneAutre = (/** @type {string} */ nom) => { const s = (/(?<!\d)(\d{9})(?=FEC)/i.exec(nom) || [])[1]; return s ? siren != null && s !== String(siren) : !/LMNP/i.test(nom) && autres.some((re) => re.test(nom)); };
  for (const x of sources) {
    const dossier = `${INTERMEDIAIRES.racine}/${x.dossier}`, l = await (d.lister || enfants)(at, dossier);
    if (!l.length && !(await (d.existe || dossierExiste)(at, dossier))) return 'dossier des FEC introuvable';
    if (l.some((f) => dit(f.nom) && !dUneAutre(f.nom))) return 'FEC trouvé pour une année sans cabinet : à vérifier, rien rangé';
  }
  return null;
}

/**
 * @param {string} at jeton OneDrive @param {number} an
 * @param {{ faits?: ReturnType<typeof creerFaits>, choisir?: (at: string, an: number) => Promise<any>, telecharger?: typeof telechargerItem, maintenant?: Date, entite?: string, cabinet?: any, dossiers?: Parameters<typeof fecSansCabinet>[2], seul?: boolean, siren?: string | null }} [d]
 *   entite : FEC d'une entité (jeu « fec-<entité> », version fec-entite, CompteLib et CompAux gardés) ; absent = FEC LMNP (jeu « fec »)
 *   seul : lot fec-seul-1, choix « FEC seul » du Journal de banque : ne remplace jamais un jeu actif (autre fichier ou autre version)
 *   siren : SIREN attendu de l'entité (essais) ; absent = config/journal-entites.json › pieces.<E>.jur.siren_entite
 */
export async function rangerFec(at, an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const faits = d.faits || creerFaits(stockageQgEtat());
  const ent = d.entite ? String(d.entite).toUpperCase() : null;
  if (ent && !/^[A-Z][A-Z0-9]{1,19}$/.test(ent)) throw new Error('entité illisible');
  const mot = ent ? `fec-${ent.toLowerCase()}` : 'fec', version = ent ? VERSION_FEC_ENTITE : VERSION_FEC;
  // lot annee-sans-cabinet-1 : avant tout téléchargement et tout rangement
  if (!ent && sansCabinet(an, d.cabinet === undefined ? LMNP.cabinet : d.cabinet)) {
    const erreur = await fecSansCabinet(at, an, d.dossiers);
    if (erreur) return { ok: false, sans_cabinet: true, erreur };
    return { ok: false, absent: true, sans_cabinet: true, ...(await faits.jeuActif(mot, an) ? {} : { jamais_range: true }), erreur: 'aucun FEC du cabinet : année sans cabinet' };
  }
  /** @type {any} */ let f;
  // lot A-5a-6 (G1) : FEC ambigu dans l'archive (plusieurs SIREN ou contenus) = rien rangé, erreur bloquante (jamais « absent »)
  try { f = await (d.choisir || (ent ? (/** @type {string} */ a, /** @type {number} */ n) => choisirFecEntite(a, n, ent) : choisirFec))(at, an); }
  catch (x) { if (x instanceof FecAmbigu) return { ok: false, erreur: x.message }; throw x; }
  const actif = await faits.jeuActif(mot, an);
  // lot annee-en-cours-1 : jamais_range = aucun FEC de cette année rangé un jour ; un FEC rangé puis disparu n'est pas un FEC jamais reçu
  if (!f) return { ok: false, absent: true, ...(actif ? {} : { jamais_range: true }), erreur: 'FEC de l\'année absent du dossier des échanges comptables' };
  const v = actif && actif.valeur;
  // lot fec-libelles-lmnp-4 : location meublée seule : CompteLib dans un jeu à part, lié au doc fec-v1 du même contenu
  // « FEC seul » ou entité : jamais de jeu fec-libelles ; jeu introuvable derrière sa fin = comme absent (refait), jamais un blocage du FEC
  const sansLib = !!ent || !!d.seul;
  /** @type {any} */ let libActif = null;
  if (!sansLib) { try { libActif = await faits.jeuActif(MOT_FEC_LIBELLES, an); } catch (e) { if (!/: jeu .* introuvable$/.test(String(e && /** @type {any} */ (e).message))) throw e; } }
  const lv = libActif && libActif.valeur;
  const memeFichier = (/** @type {any} */ x) => !!x && !!x.fichier && x.fichier.id === f.id && !!f.modifie && x.fichier.modifie === f.modifie;
  if (v && v.version_code === version && memeFichier(v)) {
    if (sansLib || (lv && lv.version_code === VERSION_FEC_LIBELLES && lv.doc === v.doc && memeFichier(lv))) return { ok: true, deja: true, lignes: v.lignes, telecharge: false, ecrites: 0, ms: Date.now() - t0, ...(sansLib ? {} : { libelles: 'deja' }) };
    // jeu fec déjà rangé, libellés absents : un téléchargement, le doc recalculé doit être celui du jeu fec, sinon rien rangé (non bloquant)
    const oct = f.octets || await (d.telecharger || telechargerItem)(at, f.id);
    const docLu = cleDoc(createHash('sha256').update(oct).digest('hex'), VERSION_FEC);
    if (docLu !== v.doc) return { ok: true, deja: true, lignes: v.lignes, telecharge: true, ecrites: 0, ms: Date.now() - t0, libelles: 'contenu-different' };
    const { jeu: jl, fin: fl } = jeuLibellesFec(an, docLu, libellesDuFec(oct), f, d.maintenant || new Date());
    const rl = await faits.ajouter([jl, ...(libActif && libActif.cle === jl[0] ? [] : [fl])]);
    return { ok: true, deja: true, lignes: v.lignes, telecharge: true, ecrites: rl.ecrites, ms: Date.now() - t0, libelles: 'range' };
  }
  // lot fec-seul-1, avant tout téléchargement : (c) « FEC seul » = ajout seul, jamais un jeu actif remplacé (autre fichier, autre date de
  // modification ou autre version de code) ; (a) FEC d'une entité : SIREN en tête du nom = celui de la config, pour tous les passages
  if (d.seul && ent && actif) return { ok: false, erreur: 'déjà rangé depuis un autre fichier : à regarder, rien écrit' };
  if (ent) {
    const attendu = d.siren !== undefined ? d.siren : (((JOURNAL.pieces || {})[ent] || {}).jur || {}).siren_entite;
    if (!attendu || !/^\d{9}$/.test(String(attendu))) return { ok: false, erreur: 'SIREN de l\'entité absent de la config : rien écrit' };
    if ((/^(\d{9})/.exec(String(f.nom || '')) || [])[1] !== String(attendu)) return { ok: false, erreur: 'FEC d\'une autre société (SIREN du nom) : rien écrit' };
  }
  const octets = f.octets || await (d.telecharger || telechargerItem)(at, f.id);
  const { doc, faits: lignes } = faitsDuFec({ octets, nom: f.nom, id: f.id, modifie: f.modifie }, { version });
  // § 7.7 : document sans aucun fait = étape non tenue, rien n'est écrit (le robot le compte bloquant)
  if (!lignes.length) return { ok: false, erreur: 'FEC sans aucune ligne d\'écriture : étape non tenue, rien écrit' };
  // lot A-5a-6 : FEC LMNP (dossier d'archive compris) : toute ligne datée hors de l'exercice demandé = rien écrit (jamais le FEC d'une
  // autre année rangé sous cette année) ; exercice civil (config/intermediaires.json › fec.archives)
  if (!ent && lignes.some(([, v]) => !String(v.date).startsWith(`${an}-`))) return { ok: false, erreur: 'FEC avec des lignes hors de l\'exercice demandé : rien écrit' };
  // lot fec-seul-1 (b) : FEC d'une entité = date la plus tardive dans l'année demandée (un premier exercice long reste accepté)
  if (ent && !String(lignes.reduce((m, [, v]) => (String(v.date) > m ? String(v.date) : m), '')).startsWith(`${an}-`)) return { ok: false, erreur: 'FEC avec des lignes hors de l\'exercice demandé (date la plus tardive) : rien écrit' };
  // FEC équilibré (total débit = total crédit) : sinon une colonne est mal lue, rien n'est écrit
  const sommes = lignes.reduce((t, [, v]) => [t[0] + v.champs.debit, t[1] + v.champs.credit], [0, 0]);
  if (sommes[0] !== sommes[1]) return { ok: false, erreur: 'FEC déséquilibré (total débit différent du total crédit) : rien écrit' };
  const { jeu, fin } = jeuDuFec(an, doc, lignes, f, d.maintenant || new Date(), { mot, version });
  // même jeu déjà actif (fichier re-déposé à l'identique) : aucune nouvelle fin
  // même contenu déjà rangé sous un autre nom ou une autre date : le doc d'origine reste (ajout seul), le fichier lu est dans le jeu
  const docDeja = (await faits.lire([doc[0]])).has(doc[0]);
  // lot fec-libelles-lmnp-4 : libellés du même contenu dans le même envoi (fins en dernier : rien d'actif à moitié)
  const lib = sansLib ? null : jeuLibellesFec(an, doc[0], libellesDuFec(octets), f, d.maintenant || new Date());
  const libPaires = lib ? [lib.jeu, ...(libActif && libActif.cle === lib.jeu[0] ? [] : [lib.fin])] : [];
  const paires = [...(docDeja ? [] : [doc]), ...lignes, jeu, ...libPaires.slice(0, 1), ...(actif && actif.cle === jeu[0] ? [] : [fin]), ...libPaires.slice(1)];
  const r = await faits.ajouter(paires);
  return { ok: true, deja: false, lignes: lignes.length, telecharge: true, ecrites: r.ecrites, dejaEcrites: r.deja, ms: Date.now() - t0, ...(lib ? { libelles: 'range' } : {}) };
}
