// Lot A26h (action 26, case 218, 23/12/2026, fiche docs/lancements/LOT-A26h.json) : attestation annuelle du loyer d'un bureau mis
// à disposition d'une entité (loyer encaissé par le loueur), lue une fois et rangée en FAITS (api/_faits.js). Texte « pdftotext
// -layout » (ou OCR) envoyé par le robot « Journal de banque ». Valeurs IMPRIMÉES seulement :
//   « parties » : bénéficiaire du titre (comparé à la config ; référence comparée en clair ou par son empreinte reference_sha) (« Loyer du bureau de la société X – »), référence de l'avenant (« référencé XX000000 ») ;
//   « loyer »   : total mensuel (« soit N € par mois ») ; « effet » : « à compter du jj/mm/aaaa » ;
//   « periode » : « (du jj/mm/aaaa au jj/mm/aaaa) » ; « virement » : une ligne du tableau (n°, date du débit, montant) ;
//   « signe »   : « Fait à …, le jj/mm/aaaa ».
// Contrôles (tout échec = document « à prouver ») : « ATTESTATION » et « Loyer du bureau » imprimés ; chaque valeur lue UNE seule
// fois (l'exercice peut être répété s'il est toujours le même) ; référence et bénéficiaire = ceux de l'entrée de config ; période =
// l'exercice entier ; effet au plus tard au début de la période ; « sans modification » imprimé ; parts (bureau + annexes) = total ;
// montant des virements = loyer ; tableau : lignes 1 à N (N imprimé), dates distinctes dans la période, montants = loyer, totaux
// imprimés = N × loyer ; signature datée après la fin de la période ; empreinte du PDF parmi celles vues signées (config › signes).
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { cleDoc, cleFait } from '../../api/_faits.js';
import { net } from './convention-loyer.js';

const req = createRequire(import.meta.url);
export const VERSION_ATTESTATION_LOYER = req('../../config/lecteurs.json').attestationloyer;
const sha = (/** @type {string} */ x) => createHash('sha256').update(x).digest('hex');
const MONTANT = '(\\d{1,3}(?:[ \\u00a0\\u202f]\\d{3})*(?:,\\d\\d)?)';
/** montant imprimé (milliers séparés par une espace, décimales après la virgule) → centimes */
const cts = (/** @type {string} */ s) => { const x = String(s).replace(/[ \u00a0\u202f]/g, ''); return x.includes(',') ? Number(x.replace(',', '')) : Number(x) * 100; };
/** jj/mm/aaaa → aaaa-mm-jj si la date existe, sinon null */
const iso = (/** @type {string} */ j, /** @type {string} */ m, /** @type {string} */ a) => {
  const d = `${a}-${m}-${j}`, x = new Date(`${d}T12:00:00Z`);
  return !Number.isNaN(x.getTime()) && x.toISOString().slice(0, 10) === d ? d : null;
};

/** @param {string} texte @param {{ reference?: string, reference_sha?: string, beneficiaire?: string, signes?: string[] } | null} [cfg] @param {string} [octetsSha] */
export function lireAttestationLoyer(texte, cfg = null, octetsSha = '') {
  /** @type {string[]} */ const aProuver = [];
  const t = String(texte || '');
  const vide = { reference: null, beneficiaire: null, exercice: null, mensuel: null, effet: null, du: null, au: null, signe: null, nombre: null, virements: [], pos: {} };
  if (!/\bATTESTATION\b/.test(t) || !/Loyer du bureau/i.test(t)) return { aProuver: ['format non lu (« ATTESTATION » ou « Loyer du bureau » absent)'], ...vide };
  const une = (/** @type {RegExp} */ re, /** @type {string} */ quoi) => { const m = [...t.matchAll(re)]; if (m.length !== 1) { aProuver.push(`${quoi} non lu une seule fois`); return null; } return m[0]; };
  const ex = [...new Set([...t.matchAll(/exercice\s+(\d{4})\b/gi)].map((m) => m[1]))];
  if (ex.length !== 1) aProuver.push('exercice non lu une seule fois');
  const exercice = ex.length === 1 ? ex[0] : null;
  const b = une(/Loyer du bureau de la soci[ée]t[ée]\s+([^\n–-]+?)\s*[–-]/gi, 'bénéficiaire');
  const r = une(/r[ée]f[ée]renc[ée]\s+([A-Z]{1,5}\d{6})(?![A-Za-z0-9])/g, 'référence de l\'avenant');
  const l = une(new RegExp(`soit\\s+${MONTANT}\\s*€\\s+par\\s+mois`, 'g'), 'loyer mensuel');
  const mensuel = l ? cts(l[1]) : null;
  const parts = [...t.matchAll(new RegExp(`[àa]\\s+${MONTANT}\\s*€(?:\\s*TTC)?\\s+pour\\s+le\\s+bureau\\s+et\\s+${MONTANT}\\s*€`, 'g'))];
  if (parts.length > 1) aProuver.push('parts du loyer lues plusieurs fois');
  if (!parts.length && /pour\s+le\s+bureau/i.test(t)) aProuver.push('parts du loyer illisibles');
  if (parts.length === 1 && mensuel !== null && cts(parts[0][1]) + cts(parts[0][2]) !== mensuel) aProuver.push('parts du loyer différentes du loyer mensuel');
  const e = une(/[àa]\s+compter\s+du\s+(\d\d)\/(\d\d)\/(\d{4})/g, 'date d\'effet');
  const effet = e ? iso(e[1], e[2], e[3]) : null;
  if (e && !effet) aProuver.push('date d\'effet impossible');
  const p = une(/\(\s*du\s+(\d\d)\/(\d\d)\/(\d{4})\s+au\s+(\d\d)\/(\d\d)\/(\d{4})\s*\)/g, 'période attestée');
  const du = p ? iso(p[1], p[2], p[3]) : null, au = p ? iso(p[4], p[5], p[6]) : null;
  if (p && (!du || !au)) aProuver.push('période attestée impossible');
  if (du && au && (!exercice || du !== `${exercice}-01-01` || au !== `${exercice}-12-31`)) aProuver.push('période attestée différente de l\'exercice entier');
  if (effet && du && effet > du) aProuver.push('date d\'effet après le début de la période');
  if (!/sans\s+modification[^.]*exercice/i.test(t)) aProuver.push('conditions de l\'exercice non attestées (« sans modification » absent)');
  const v = une(new RegExp(`par\\s+(\\d{1,2})\\s+virements\\s+de\\s+${MONTANT}\\s*€`, 'g'), 'nombre de virements');
  const n = v ? Number(v[1]) : null;
  if (v && mensuel !== null && cts(v[2]) !== mensuel) aProuver.push('montant des virements différent du loyer mensuel');
  const tot = une(new RegExp(`soit\\s+${MONTANT}\\s*€\\s+pour\\s+l\\S{0,2}\\s*exercice`, 'g'), 'total de l\'exercice');
  const totTab = une(new RegExp(`Total\\s+(\\d{4})\\s+${MONTANT}\\s*€`, 'g'), 'total du tableau');
  if (totTab && totTab[1] !== exercice) aProuver.push('année du total du tableau différente de l\'exercice');
  if (n !== null && mensuel !== null && ((tot && cts(tot[1]) !== n * mensuel) || (totTab && cts(totTab[2]) !== n * mensuel))) aProuver.push('total imprimé différent du nombre de virements × loyer');
  // tableau : « N   jj/mm/aaaa   libellé   montant € » en début de ligne
  const lignes = [...t.matchAll(new RegExp(`^[ \\t]*(\\d{1,2})[ \\t]+(\\d\\d)\\/(\\d\\d)\\/(\\d{4})[ \\t]+[^\\n]*?[ \\t]${MONTANT}[ \\t]*€[ \\t]*$`, 'gm'))];
  const virements = lignes.map((m) => ({ rang: Number(m[1]), date: iso(m[2], m[3], m[4]), montant: cts(m[5]), pos: /** @type {number} */ (m.index) }));
  if (n !== null && (virements.length !== n || virements.some((x, i) => x.rang !== i + 1))) aProuver.push('tableau des virements différent du nombre imprimé');
  if (virements.some((x) => !x.date || !du || !au || x.date < du || x.date > au)) aProuver.push('date d\'un virement hors de la période ou impossible');
  if (new Set(virements.map((x) => x.date)).size !== virements.length) aProuver.push('deux virements à la même date');
  if (mensuel !== null && virements.some((x) => x.montant !== mensuel)) aProuver.push('montant d\'un virement différent du loyer mensuel');
  const s = une(/Fait[ \t]+[àa][ \t]+[^\n,]+,[ \t]*le[ \t]+(\d\d)\/(\d\d)\/(\d{4})/g, 'date de signature');
  const signe = s ? iso(s[1], s[2], s[3]) : null;
  if (s && !signe) aProuver.push('date de signature impossible');
  if (signe && au && signe <= au) aProuver.push('attestation signée avant la fin de la période');
  // référence de l'entrée : en clair (reference) ou par son empreinte (reference_sha = sha256 de la référence en minuscules sans
  // accents) quand la config ne doit porter aucun numéro de contrat ; aucune des deux = à prouver
  const refCfg = cfg ? (typeof cfg.reference_sha === 'string' ? cfg.reference_sha : typeof cfg.reference === 'string' ? sha(net(cfg.reference)) : null) : undefined;
  if (cfg && refCfg === null) aProuver.push('référence absente de l\'entrée');
  else if (cfg && r && sha(net(r[1])) !== refCfg) aProuver.push('référence différente de celle de l\'entrée');
  if (cfg && b && net(b[1]) !== net(String(cfg.beneficiaire || ''))) aProuver.push('bénéficiaire différent de l\'entité de l\'entrée');
  if (cfg && !(Array.isArray(cfg.signes) && cfg.signes.includes(String(octetsSha)))) aProuver.push('signature non vue pour ce PDF (empreinte absente de la config)');
  const pos = (/** @type {RegExpMatchArray | null} */ m) => (m ? /** @type {number} */ (m.index) : 0);
  return { aProuver: [...new Set(aProuver)], reference: r ? r[1] : null, beneficiaire: b ? b[1].trim() : null, exercice, mensuel, effet, du, au, signe, nombre: n,
    virements: virements.filter((x) => x.date), pos: { parties: pos(b), loyer: pos(l), effet: pos(e), periode: pos(p), signe: pos(s), nombre: pos(v) } };
}

/**
 * Doc + faits. @param {{ texte: string, octetsSha: string, nom: string, id: string, modifie?: string | null, origine?: 'texte'|'ocr', cfg?: any }} f
 * @returns {{ doc: [string, any], faits: [string, any][], aProuver: string[] }}
 */
export function faitsAttestationLoyer(f) {
  if (!/^[0-9a-f]{64}$/.test(String(f.octetsSha))) throw new Error('attestation de loyer : empreinte du PDF invalide');
  const texte = String(f.texte || ''), texteSha = sha(texte), lu = lireAttestationLoyer(texte, f.cfg || null, f.octetsSha);
  /** @type {[string, any][]} */ const faits = [];
  const fait = (/** @type {number} */ pos, /** @type {Record<string, any>} */ v) => faits.push([cleFait({ type: 'attestation-loyer', sha: f.octetsSha, position: pos, version: VERSION_ATTESTATION_LOYER }), { ...v, texte_sha: texteSha }]);
  // positions distinctes : chaque fait a sa position dans le texte (décalée de 1 à 3 quand deux valeurs partagent un début)
  // l'exercice n'est pas rangé (nom de champ refusé par api/_faits.js) : le lecteur a contrôlé que la période imprimée = l'exercice entier
  if (lu.reference || lu.beneficiaire) fait(lu.pos.parties, { champs: { etiquette: 'parties', reference: lu.reference, beneficiaire: lu.beneficiaire } });
  if (lu.mensuel !== null) fait(lu.pos.loyer + 1, { montant: lu.mensuel, champs: { etiquette: 'loyer' } });
  if (lu.effet) fait(lu.pos.effet + 2, { date: lu.effet, champs: { etiquette: 'effet' } });
  if (lu.du && lu.au) fait(lu.pos.periode + 3, { date: lu.du, champs: { etiquette: 'periode', au: lu.au } });
  for (const x of lu.virements) fait(x.pos + 4, { date: x.date, montant: x.montant, champs: { etiquette: 'virement', rang: x.rang } });
  if (lu.nombre !== null) fait(lu.pos.nombre + 6, { champs: { etiquette: 'virements', nombre: lu.nombre } });
  if (lu.signe) fait(lu.pos.signe + 5, { date: lu.signe, champs: { etiquette: 'signe' } });
  const doc = /** @type {[string, any]} */ ([cleDoc(f.octetsSha, VERSION_ATTESTATION_LOYER), { nom: f.nom, sources: [f.id], modifie: f.modifie || null, pages: (texte.match(/\f/g) || []).length + 1, origine: f.origine === 'ocr' ? 'ocr' : 'texte', version_code: VERSION_ATTESTATION_LOYER, texte_sha: texteSha }]);
  return { doc, faits, aProuver: lu.aProuver };
}

/**
 * Lecture tirée des faits : période (du, au ; « periode » = année de la période imprimée, égale à l'exercice contrôlé à la lecture), effet imprimé, loyer mensuel, dates des débits attestés, signature, parties ;
 * nature « attestation » (compta/preuves/contrat-loyer.js exige alors les dates des virements).
 * @param {[string, any][]} faits
 */
export function lectureAttestationLoyer(faits) {
  const de = (/** @type {string} */ k) => faits.find(([, v]) => v.champs && v.champs.etiquette === k);
  const p = de('parties'), l = de('loyer'), e = de('effet'), pe = de('periode'), s = de('signe'), nb = de('virements');
  const dates = faits.filter(([, v]) => v.champs && v.champs.etiquette === 'virement').map(([, v]) => v.date).sort();
  return { nature: 'attestation', du: pe ? pe[1].date : null, au: pe ? pe[1].champs.au : null, effet: e ? e[1].date : null, signe: s ? s[1].date : null,
    mensuel: l ? l[1].montant : null, dates, nombre: nb ? nb[1].champs.nombre : null, periode: pe ? String(pe[1].date).slice(0, 4) : null, reference: p ? p[1].champs.reference : null, beneficiaire: p ? p[1].champs.beneficiaire : null };
}
