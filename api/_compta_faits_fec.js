// Lot base 2 (21/12/2026) : range le FEC du cabinet de l'exercice en faits (compta/faits/fec.js) par api/_faits.js, sur
// demande du robot « Comptes intermédiaires » (POST /api/compta?op=fecfaits&an=AAAA). Lu une fois, rangé en bloc :
// si le jeu actif vient déjà du même fichier (id + date de modification OneDrive), rien n'est téléchargé ni écrit.
// Réponse en comptes seulement (aucun montant : journal public des robots).
import { creerFaits, stockageQgEtat } from './_faits.js';
import { createRequire } from 'node:module';
import { faitsDuFec, jeuDuFec, VERSION_FEC, VERSION_FEC_ENTITE } from '../compta/faits/fec.js';
import { choisirFec, telechargerItem, FecAmbigu } from './_compta_intermediaires.js';
import { dossierExiste, enfants } from './_compta_journal.js';

const req = createRequire(import.meta.url);
/** @type {{ fec: Record<string, { racine: string, dossier: string, sous_dossier: string, motif: string }> }} */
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
 * @param {string} at jeton OneDrive @param {number} an
 * @param {{ faits?: ReturnType<typeof creerFaits>, choisir?: (at: string, an: number) => Promise<any>, telecharger?: typeof telechargerItem, maintenant?: Date, entite?: string }} [d]
 *   entite : FEC d'une entité (jeu « fec-<entité> », version fec-entite, CompteLib et CompAux gardés) ; absent = FEC LMNP (jeu « fec »)
 */
export async function rangerFec(at, an, d = {}) {
  if (!Number.isInteger(an) || an < 2000) throw new Error('année illisible');
  const t0 = Date.now();
  const faits = d.faits || creerFaits(stockageQgEtat());
  const ent = d.entite ? String(d.entite).toUpperCase() : null;
  if (ent && !/^[A-Z][A-Z0-9]{1,19}$/.test(ent)) throw new Error('entité illisible');
  const mot = ent ? `fec-${ent.toLowerCase()}` : 'fec', version = ent ? VERSION_FEC_ENTITE : VERSION_FEC;
  /** @type {any} */ let f;
  // lot A-5a-6 (G1) : FEC ambigu dans l'archive (plusieurs SIREN ou contenus) = rien rangé, erreur bloquante (jamais « absent »)
  try { f = await (d.choisir || (ent ? (/** @type {string} */ a, /** @type {number} */ n) => choisirFecEntite(a, n, ent) : choisirFec))(at, an); }
  catch (x) { if (x instanceof FecAmbigu) return { ok: false, erreur: x.message }; throw x; }
  const actif = await faits.jeuActif(mot, an);
  // lot annee-en-cours-1 : jamais_range = aucun FEC de cette année rangé un jour ; un FEC rangé puis disparu n'est pas un FEC jamais reçu
  if (!f) return { ok: false, absent: true, ...(actif ? {} : { jamais_range: true }), erreur: 'FEC de l\'année absent du dossier des échanges comptables' };
  const v = actif && actif.valeur;
  if (v && v.version_code === version && v.fichier && v.fichier.id === f.id && f.modifie && v.fichier.modifie === f.modifie) {
    return { ok: true, deja: true, lignes: v.lignes, telecharge: false, ecrites: 0, ms: Date.now() - t0 };
  }
  const octets = f.octets || await (d.telecharger || telechargerItem)(at, f.id);
  const { doc, faits: lignes } = faitsDuFec({ octets, nom: f.nom, id: f.id, modifie: f.modifie }, { version });
  // § 7.7 : document sans aucun fait = étape non tenue, rien n'est écrit (le robot le compte bloquant)
  if (!lignes.length) return { ok: false, erreur: 'FEC sans aucune ligne d\'écriture : étape non tenue, rien écrit' };
  // lot A-5a-6 : FEC LMNP (dossier d'archive compris) : toute ligne datée hors de l'exercice demandé = rien écrit (jamais le FEC d'une
  // autre année rangé sous cette année) ; exercice civil (config/intermediaires.json › fec.archives)
  if (!ent && lignes.some(([, v]) => !String(v.date).startsWith(`${an}-`))) return { ok: false, erreur: 'FEC avec des lignes hors de l\'exercice demandé : rien écrit' };
  // FEC équilibré (total débit = total crédit) : sinon une colonne est mal lue, rien n'est écrit
  const sommes = lignes.reduce((t, [, v]) => [t[0] + v.champs.debit, t[1] + v.champs.credit], [0, 0]);
  if (sommes[0] !== sommes[1]) return { ok: false, erreur: 'FEC déséquilibré (total débit différent du total crédit) : rien écrit' };
  const { jeu, fin } = jeuDuFec(an, doc, lignes, f, d.maintenant || new Date(), { mot, version });
  // même jeu déjà actif (fichier re-déposé à l'identique) : aucune nouvelle fin
  // même contenu déjà rangé sous un autre nom ou une autre date : le doc d'origine reste (ajout seul), le fichier lu est dans le jeu
  const docDeja = (await faits.lire([doc[0]])).has(doc[0]);
  const paires = [...(docDeja ? [] : [doc]), ...lignes, jeu, ...(actif && actif.cle === jeu[0] ? [] : [fin])];
  const r = await faits.ajouter(paires);
  return { ok: true, deja: false, lignes: lignes.length, telecharge: true, ecrites: r.ecrites, dejaEcrites: r.deja, ms: Date.now() - t0 };
}
