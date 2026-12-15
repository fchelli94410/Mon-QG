// Doublon reconnu par sa fiche (06/12/2026, exigence COL19, DC12 de docs/AUDIT-PROMPT-COLLECTE-2026-12-06.md).
// La même facture reçue par mail ET téléchargée à la main ne compte qu'une fois, quel que soit son nom ou son dossier.
// Même pièce : même entité (bien LMNP, ou société FCI / Chelsy / perso : début de fiche.bien avant « : »), même fournisseur
// (normFournisseur de _boite_arrivee.js), même montant au centime, périodes de fiche jamais différentes, et :
//   - jour connu des DEUX pièces (07/12 : date de la fiche, date_piece, d'abord ; sinon jour écrit dans le nom) (date séparée par tirets ou espaces, jamais un n° de facture ni un « AAAAMMJJ ») à un jour près ;
//   - sinon même période au mois (« AAAA-MM ») ; une période trimestrielle ou annuelle exige le jour dans les deux noms.
// Laquelle garder (relecture du 06/12) : celle qui remplit une case (classée par Franck, puis nom rangé « AAAA-MM… - … »,
// puis fiche sûre), l'âge seulement en dernier ; l'autre est le doublon.
// Retirée du calcul (cases, « à classer », pointage) SEULEMENT sur « même contenu » (même empreinte OneDrive quickXorHash,
// règle de la contre-relecture du 06/12). « Même n° de facture » (n° précédé de facture / n° / invoice…, ni date, ni n° client
// répété sur d'autres pièces du fournisseur) ou « mail et main » (dossier « Pièces jointes reçues » + dépôt à la main, jour
// lisible dans les deux noms) : « doublon possible », signalé mais compté deux fois, comme une pièce sans aucun signe (deux nuits
// d'hôtel identiques le même jour restent deux justificatifs). Fiche illisible, sans montant, sans fournisseur ou déjà tranchée
// par Franck = jamais doublon. Rien n'est supprimé ni déplacé. Règle pure, sans réseau (tests/doublons.test.js).
import { normFournisseur } from './_boite_arrivee.js';
import { SEUIL_CONFIANCE } from './_pieces.js';

const JOUR_MS = 86400000;
// Jour écrit dans le nom : « 2026-11-14 - … » ou une date isolée « 2026-11-14 », « 14-11-2026 », « 14 11 2026 » (entourée
// d'espaces, de « _ », de parenthèses ou du bord du nom) ; jamais « INV-2025-1103 » ni « facture_20261114 » (date de téléchargement)
export function jourDuNom(nom) {
  const s = String(nom || '').replace(/\.[a-z0-9]{2,5}$/i, '');
  const ok = (a, m, j) => (m >= 1 && m <= 12 && j >= 1 && j <= 31 ? Date.UTC(a, m - 1, j) : null);
  let m = /(?:^|[\s_(])(20\d\d)([- ])(\d\d)\2(\d\d)(?=$|[\s_)])/.exec(s);
  if (m) { const t = ok(+m[1], +m[3], +m[4]); if (t != null) return t; }
  m = /(?:^|[\s_(])(\d\d)([- ])(\d\d)\2(20\d\d)(?=$|[\s_)])/.exec(s);
  return m ? ok(+m[4], +m[3], +m[1]) : null;
}
// 07/12 (COL19) : jour de la pièce : d'abord la date gardée dans sa fiche (date_piece, api/_pieces.js : facture électronique ou
// nom donné au rangement), sinon le jour lu dans le nom actuel (fichier renommé, fiche d'avant la colonne)
export function jourDe(fiche) { return jourSource(fiche).t; }
// → { t, source } : source 'xml' (date de la facture électronique, nom sans ce jour), 'nom' (jour du nom ou date de fiche venue du nom)
function jourSource(fiche) {
  const n = jourDuNom(fiche && fiche.nom);
  const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(String((fiche && fiche.date_piece) || '').slice(0, 10));
  if (m) { const t = Date.UTC(+m[1], +m[2] - 1, +m[3]); if (new Date(t).getUTCDate() === +m[3]) return { t, source: n === t ? 'nom' : 'xml' }; }
  return { t: n, source: 'nom' };
}
const entiteDe = (fiche) => String((fiche && fiche.bien) || '').split(':')[0] || null;
const utilisable = (fiche) => !!fiche && !fiche.erreur && Number.isInteger(fiche.montant_centimes) && fiche.montant_centimes !== 0 && !!normFournisseur(fiche.fournisseur) && !!entiteDe(fiche);
const MOIS = /^\d{4}-\d\d$/;

// Les deux fiches désignent-elles la même pièce ? → 'jour' | 'periode' | null
export function memePiece(a, b) {
  if (!utilisable(a) || !utilisable(b) || a.id === b.id) return null;
  if (entiteDe(a) !== entiteDe(b) || a.montant_centimes !== b.montant_centimes || normFournisseur(a.fournisseur) !== normFournisseur(b.fournisseur)) return null;
  if (a.periode && b.periode && a.periode !== b.periode) return null; // factures Free d'octobre et de novembre : jamais
  const sa = jourSource(a), sb = jourSource(b), ja = sa.t, jb = sb.t;
  // 07/12 (relecture) : jours venus de sources différentes (date du XML d'un côté, jour du nom de l'autre : date d'envoi du mail) :
  // comparés au mois (PDF reçu le 05/11 et Factur-X daté du 01/11 = même pièce)
  if (ja != null && jb != null && sa.source !== sb.source) return new Date(ja).toISOString().slice(0, 7) === new Date(jb).toISOString().slice(0, 7) ? 'periode' : null;
  if (ja != null && jb != null) return Math.abs(ja - jb) <= JOUR_MS ? 'jour' : null;
  if (!a.periode || a.periode !== b.periode || !MOIS.test(a.periode)) return null;
  const j = ja != null ? ja : jb;
  return j == null || new Date(j).toISOString().startsWith(a.periode) ? 'periode' : null;
}

// Signes d'origine commune (fichier vu dans la lecture : nom, dossier, empreinte du contenu)
export const NOM_RANGE = /^(?:19|20)\d\d(?:-\d\d){0,2} - /;
const deMail = (f) => /pi[eè]ces jointes re[çc]ues/i.test(String(f.dossier || '')); // marqueur réel : dossier des robots de mail
const dateCompacte = (x) => /^(19|20)\d\d(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(x);
// n° de facture écrit dans le nom : seulement après « facture », « fact », « n° », « no », « invoice », « inv », « FA », « réf facture »
export const numeros = (nom) => new Set([...String(nom || '').replace(/\.[a-z0-9]{2,5}$/i, '')
  .matchAll(/(?:^|[^a-z])(?:r[ée]f(?:[ée]rence)?[\s_.-]*facture|facture|fact|invoice|inv|n°|no|fa)[\s_.:#°-]*([a-z]{0,4}\d[a-z0-9/-]*)/gi)]
  .map((m) => m[1].replace(/[-/]+$/, '').toUpperCase()).filter((x) => (x.match(/\d/g) || []).length >= 4 && !dateCompacte(x)));
// fa, fb : fiche + fichier ; communs : n° vus sur plus de 2 pièces du même fournisseur (n° client, compte, réservation)
/** @param {any} fa @param {any} fb @param {string | null} [par] @param {Set<string>} [communs] */
export function origineCommune(fa, fb, par = null, communs = new Set()) {
  if (fa.empreinte && fa.empreinte === fb.empreinte) return 'meme contenu';
  const nb = numeros(fb.nom);
  if ([...numeros(fa.nom)].some((x) => nb.has(x) && !communs.has(x))) return 'meme numero';
  if (par === 'jour' && deMail(fa) !== deMail(fb)) return 'mail et main';
  return null;
}

// fiches : Map id → fiche ; fichiers : Map id → fichier lu (dossier, empreinte), sinon la fiche sert de fichier.
// → Map id du doublon → { de: id gardé, par, retire, signe }
export function doublonsParFiche(fiches, decisions = {}, fichiers = new Map()) {
  const out = new Map();
  if (!fiches || !fiches.size) return out;
  const t = (f) => { const x = Date.parse(String(f.modifie || '')); return isFinite(x) ? x : Infinity; };
  // celle qui remplit une case passe devant : classée par Franck, nom rangé, fiche sûre ; l'âge en dernier
  // 09/12 (relecture /compta, G1) : un fichier que Franck a dit « doublon » n'est jamais celui qu'on garde (sinon l'autre papier
  // devenait à son tour « doublon possible » de lui : la question revenait sur l'autre fichier)
  const estDoublon = (f) => decisions[`fic|${f.id}`] === 'doublon';
  const rang = (f) => (decisions[`fic|${f.id}`] && !estDoublon(f) ? 4 : 0) + (NOM_RANGE.test(String(f.nom || '')) ? 2 : 0) + (f.type_doc && Number(f.confiance) >= SEUIL_CONFIANCE ? 1 : 0);
  const liste = [...fiches.values()].filter(utilisable).sort((a, b) => rang(b) - rang(a) || t(a) - t(b) || String(a.id).localeCompare(String(b.id)));
  // n° présent sur plus de 2 pièces du même fournisseur : n° client, de compte ou de réservation, jamais un signe
  const vus = new Map();
  for (const f of liste) for (const n of numeros(f.nom)) { const k = normFournisseur(f.fournisseur) + '|' + n; vus.set(k, (vus.get(k) || 0) + 1); }
  const gardes = [];
  for (const f of liste) {
    // D216 : « pas un doublon » répondu à l'écran pour CETTE paire (clé dbl|<id>|<id>, dans un sens ou l'autre) : plus jamais rapprochés
    const pas = (x) => decisions[`dbl|${f.id}|${x.id}`] === 'pasdoublon' || decisions[`dbl|${x.id}|${f.id}`] === 'pasdoublon';
    const o = decisions[`fic|${f.id}`] ? null : gardes.find((x) => memePiece(x, f) && !pas(x));
    if (!o) { if (!estDoublon(f)) gardes.push(f); continue; }
    const par = memePiece(o, f), communs = new Set([...numeros(f.nom)].filter((n) => (vus.get(normFournisseur(f.fournisseur) + '|' + n) || 0) > 2));
    const signe = origineCommune({ ...o, ...(fichiers.get(o.id) || {}) }, { ...f, ...(fichiers.get(f.id) || {}) }, par, communs);
    // D216 (Franck 15/12/2026 : doublons « sûrs » réglés seuls) : même fournisseur, même montant au centime, même jour ET même n° de
    // facture = même facture (un n° de facture est unique chez un fournisseur : numérotation continue obligatoire, CGI art. 242 nonies A,
    // annexe II) : retirée comme le même contenu. Même n° à des jours différents, ou même jour sans n° : reste « doublon possible ».
    out.set(f.id, { de: o.id, par, retire: signe === 'meme contenu' || (signe === 'meme numero' && par === 'jour'), signe });
  }
  return out;
}

// Retire les doublons sûrs des fichiers lus (lus : Map chemin → { fichiers }), SUR PLACE, et rend la liste à signaler
// (sûrs et possibles). → [{ id, cle, fichier, dossier, doublon_de: { nom, dossier }, fournisseur, montant, par, statut, signe }]
export function retirerDoublons(lus, fiches, decisions = {}) {
  if (!lus || !fiches || !fiches.size) return [];
  const parId = new Map();
  for (const v of lus.values()) for (const f of (v && v.fichiers) || []) if (f && f.id && !parId.has(f.id)) parId.set(f.id, f);
  const dbl = [...doublonsParFiche(fiches, decisions, parId)].filter(([id]) => parId.has(id));
  const sortir = new Set(dbl.filter(([, d]) => d.retire).map(([id]) => id));
  for (const [k, v] of lus) if (v && Array.isArray(v.fichiers) && v.fichiers.some((f) => f && sortir.has(f.id))) lus.set(k, { ...v, fichiers: v.fichiers.filter((f) => !(f && sortir.has(f.id))) });
  return dbl.map(([id, d]) => {
    const f = parId.get(id), o = parId.get(d.de) || fiches.get(d.de) || {}, fi = fiches.get(id);
    return { id, cle: `fic|${id}`, fichier: f.nom, dossier: f.dossier || null, doublon_de: { id: d.de, nom: o.nom, dossier: o.dossier || null }, fournisseur: fi.fournisseur, montant: (fi.montant_centimes / 100).toFixed(2).replace('.', ',') + ' €', par: d.par, statut: d.retire ? 'doublon' : 'doublon possible', ...(d.signe ? { signe: d.signe } : {}) };
  });
}
