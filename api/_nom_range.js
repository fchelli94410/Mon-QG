// Nom unique d'une pièce rangée (06/12/2026, exigence COL19, DC12 de docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md) :
//   « AAAA-MM-JJ - Émetteur - Type - 12,34 EUR - Entité » (entité = bien, FCI, Chelsy Invest ou Perso, TOUJOURS en dernier).
// Montant inconnu : omis. Utilisé par le serveur (nomDoc de _boite.js, pièces envoyées à la boîte) et par le robot du PC
// (pc/ranger.mjs, règles qui donnent « type ») pour les pièces NOUVELLES ; les fichiers déjà rangés ne sont jamais renommés.
// 07/12 : aussi par les robots des mails (nomFrais, nomFacture, nomRecu, nomCompta de _lmnp_mails.js). Anciens noms de ces
// robots, toujours lus : « AAAA-MM-JJ - OVH - 4,79 EUR - FCI », « … - 4,79 EUR (Invoice-1) - FCI », « AAAA-MM-JJ - Facture
// Fideliance 00406342 - FCI », « AAAA-MM-JJ - Expéditeur - Sujet (pièce) », « AAAA-MM-JJ - Bilan - LMNP - Comptable (pièce) ».
// Les lecteurs de noms (lireNom du robot, dateDuNom de _lmnp_dates.js, montantsDuNom de _banque_societe.js, fin du nom
// = entité dans trouverAilleurs de _lmnp.js) lisent les anciens noms « AAAA-MM - Type - Entité » ET les nouveaux.
// Module pur, sans aucun import : le robot du PC le charge tel quel.

const p2 = (n) => String(n).padStart(2, '0');
// morceau de nom propre : pas de caractère interdit par OneDrive ni de « - » isolé (il couperait le nom en morceaux)
const net = (x, n = 70) => String(x == null ? '' : x).replace(/[\\/:*?"<>|#%]/g, '-').replace(/\s+-+\s+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^-+|-+$/g, '').trim().slice(0, n).trim();

// Devise écrite avec le montant (« $20.00 », « 12 USD », « 9,99 £ ») ; euro par défaut. Relecture du 06/12 : jamais « EUR » sur un dollar.
/** @type {Array<[RegExp, string]>} */
const DEVISES = [[/usd|\$/i, 'USD'], [/gbp|£/i, 'GBP'], [/chf/i, 'CHF']];
/** @returns {string} */
export const deviseDe = (v) => { const d = typeof v === 'string' ? DEVISES.find(([re]) => re.test(v)) : null; return d ? d[1] : 'EUR'; };
// Montant (nombre, ou texte « 1 234,56 € », « 12.34 », « 45,12 EUR », « $20.00 ») → centimes entiers, ou null
export function centimesDe(v) {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return isFinite(v) ? Math.round(v * 100) : null;
  let s = String(v).replace(/[\s\u00a0\u202f€$£]|eur(os?)?|usd|gbp|chf/gi, '');
  if (!/\d/.test(s)) return null;
  if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/,/g, '');
  const n = Number(s);
  return s && isFinite(n) ? Math.round(n * 100) : null;
}
// centimes → « 1 234,56 EUR » (milliers séparés par une espace : lus ainsi par le pointage et montantsDuNom)
export const montantEcrit = (c, devise = 'EUR') => `${c < 0 ? '-' : ''}${String(Math.floor(Math.abs(c) / 100)).replace(/\B(?=(\d{3})+$)/g, ' ')},${p2(Math.abs(c) % 100)} ${devise}`;

// Date : « AAAA-MM-JJ » (ou « AAAA-MM »), ou { an, mois, jour } → « AAAA-MM-JJ » / « AAAA-MM » ; illisible → null
export function dateEcrite(d) {
  if (d && typeof d === 'object') return d.an ? `${d.an}${d.mois ? '-' + p2(d.mois) + (d.jour ? '-' + p2(d.jour) : '') : ''}` : null;
  const m = /^(20\d\d|19\d\d)(?:-(\d\d)(?:-(\d\d))?)?/.exec(String(d || '').trim());
  return m ? m[0] : null;
}

/** @param {{ date: any, emetteur?: string, type?: string, montant?: any, centimes?: number | null, devise?: string, entite?: string, ext?: string }} o */
export function nomRange({ date, emetteur, type, montant, centimes, devise, entite, ext = '' }) {
  const c = centimes != null ? centimes : centimesDe(montant);
  const morceaux = [dateEcrite(date), net(emetteur, 40), net(type, 70), c != null ? montantEcrit(c, devise || deviseDe(montant)) : '', net(entite, 40)];
  return morceaux.filter(Boolean).join(' - ') + (ext || '');
}

// Lecture d'un nom rangé, ancien (« AAAA-MM - Type - Entité ») ou nouveau (« AAAA-MM-JJ - Émetteur - Type - 12,34 EUR - Entité »).
// entites : liste des entités connues (dernier morceau). → { date, jour?, emetteur?, type, centimes?, entite } ou null
export const MONTANT_NOM = /^(-?\d+(?:[ .\u00a0]\d{3})*),(\d{2}) ?(EUR|€|USD|GBP|CHF|\$|£)$/i;
export function lireNomRange(nom, entites = []) {
  const base = String(nom || '').replace(/\.[a-z0-9]{2,5}$/i, '');
  const m = /^(20\d\d|19\d\d)(?:-(\d{2}))?(?:-(\d{2}))? - (.+)$/.exec(base);
  if (!m) return null;
  const parts = m[4].split(' - ');
  const dernier = parts[parts.length - 1].toLowerCase();
  const entite = entites.find((e) => e.toLowerCase() === dernier) || '';
  let milieu = entite ? parts.slice(0, -1) : parts, centimes = null, devise = 'EUR';
  // ancien nom des frais à plusieurs PDF (avant le 07/12) : « 4,79 EUR (Invoice-1) » : montant lu, détail rendu au morceau d'avant
  const md = milieu.length ? /^(.+?)(?: (\([^()]*\)))?$/.exec(milieu[milieu.length - 1].trim()) : null;
  const mt = md ? MONTANT_NOM.exec(md[1]) : null;
  if (mt && md) {
    const e = mt[1].replace(/[ .\u00a0]/g, ''); centimes = (e.startsWith('-') ? -1 : 1) * (Math.abs(Number(e)) * 100 + Number(mt[2])); devise = deviseDe(mt[3]); milieu = milieu.slice(0, -1);
    if (md[2]) milieu = milieu.length ? [...milieu.slice(0, -1), `${milieu[milieu.length - 1]} ${md[2]}`] : [md[2]];
  }
  return { date: m[1] + (m[2] ? '-' + m[2] : '') + (m[3] ? '-' + m[3] : ''), ...(m[3] ? { jour: Number(m[3]) } : {}), ...(m[3] && milieu.length >= 2 ? { emetteur: milieu[0] } : {}), type: milieu.join(' - '), ...(centimes != null ? { centimes } : {}), ...(devise !== 'EUR' ? { devise } : {}), entite };
}
