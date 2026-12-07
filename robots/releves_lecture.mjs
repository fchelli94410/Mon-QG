// V3 (5e relecture du 07/12) : lecture d'un relevé bancaire par le robot du pointage, règles pures (testées sur le RÉSULTAT,
// tests/fausses-donnees.test.js « V3 r5 ») :
// - periodeDuReleve : période écrite près de « relevé », « période », « arrêté » (ou « statement », « extrait ») EN HAUT du texte ;
//   une plage sans mot-clé ne compte pas (« COTISATION OFFRE du 01/01/2026 au 31/12/2026 »). Refusée si elle ne contient pas le
//   mois du nom du fichier, ou si elle dépasse 95 jours (sauf export cumulé : bunq, N26, Trade Republic). Formats : « du 28/04/2026
//   au 27/05/2026 », « du 28/04 au 27/05 » (année du nom), « du 1 au 31 mai 2026 », « du 1er janvier 2026 au 30 juin 2026 »,
//   « May 1, 2026 - May 31, 2026 », « 2026-01-01 - 2026-06-30 » ; une date impossible (américaine) est sautée, la recherche continue.
//   Export cumulé : la période peut aussi être dans le nom (« bunq Arles 2026-01-01_2026-06-30.pdf »).
// - règle unique du « lu » (6e relecture) : un relevé est lu si au moins une opération est lue (mais « non lu (lecture partielle) »
//   si les lignes date + montant vues sont plus du double des opérations lues, et au moins 2 de plus : 7e relecture). Sinon il n'est lu que si AUCUNE
//   ligne ne ressemble à une opération (une date et un montant sur la même ligne, hors lignes de solde) ET si l'ancien solde égale
//   le nouveau ou si « aucune opération / aucun mouvement » figure en haut, sur une ligne courte (zeroOperationAccepte).
//   Une période lue près d'un mot-clé qui ne contient pas le mois du nom = « non lu (période contraire au nom) » ; seul le refus
//   « plus de 95 jours » retombe sur le mois du nom. Un export cumulé couvre au plus jusqu'au mois de sa dernière opération lue
//   (aucun mois sans opération) ; toute fin de période est bornée à aujourd'hui.
// - sousCompteBunq : un fichier bunq sans sous-compte dans le nom se range d'après l'EN-TÊTE (avant la 1re opération) ou l'IBAN du
//   sous-compte (config/pointage.json › bunqIbans), jamais d'après un nom trouvé dans le corps (« virement vers Arles »).
// - jugerReleve : décision complète pour un relevé lu (couverture, ou raison du « non lu »).

const MOIS_FR = ['janv', 'fev', 'mars', 'avr', 'mai', 'juin', 'juil', 'aout', 'sept', 'oct', 'nov', 'dec'];
const MOIS_EN = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const plat = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const moisMot = (w) => { const x = plat(w).replace(/\.$/, ''); if (x.length < 3) return 0; const i = MOIS_FR.findIndex((p) => x.startsWith(p)); return i >= 0 ? i + 1 : MOIS_EN.findIndex((p) => x.startsWith(p)) + 1; };
const an4 = (a) => (String(a).length === 2 ? `20${a}` : String(a));
const valide = (a, m, j) => { const d = new Date(Date.UTC(Number(a), Number(m) - 1, Number(j))); return d.getUTCFullYear() === Number(a) && d.getUTCMonth() === Number(m) - 1 && d.getUTCDate() === Number(j); };
const iso = (a, m, j) => (valide(an4(a), m, j) ? `${an4(a)}-${String(m).padStart(2, '0')}-${String(j).padStart(2, '0')}` : null);
const jours = (du, au) => Math.round((Date.parse(`${au}T12:00:00Z`) - Date.parse(`${du}T12:00:00Z`)) / 86400000) + 1;
const MOT_CLE = /relev[eé]|p[eé]riode|arr[eê]t[eé]|statement|extrait|period/i;
const MOIS = '([a-zéûA-ZÉÛ]{3,9}\\.?)';
// motifs de plage : chacun rend [du, au] (ou null si une date est impossible), anDuNom sert aux dates sans année
const MOTIFS = [
  [/(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})\s*(?:au|à|a|to|-|–|—)\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})/g, (m) => [iso(m[3], m[2], m[1]), iso(m[6], m[5], m[4])]],
  [/(20\d\d)-(\d\d)-(\d\d)\s*(?:au|à|to|-|–|—|_)\s*(20\d\d)-(\d\d)-(\d\d)/g, (m) => [iso(m[1], m[2], m[3]), iso(m[4], m[5], m[6])]],
  // 07/12 : noms des exports de Franck : « (2026-07-06 au 26-10) » (fin = jour-mois, année du début, ou la suivante si plus tôt)
  // et « (2026-01 au 2026-12-05) » (début = 1er du mois)
  [/(20\d\d)-(\d\d)-(\d\d)\s*au\s*(\d{1,2})-(\d{1,2})(?![-\d])/g, (m) => { const du = iso(m[1], m[2], m[3]); let au = iso(m[1], m[5], m[4]); if (du && au && au < du) au = iso(Number(m[1]) + 1, m[5], m[4]); return [du, au]; }],
  [/(?<![\d-])(20\d\d)-(\d\d)\s*au\s*(20\d\d)-(\d\d)-(\d\d)/g, (m) => [iso(m[1], m[2], 1), iso(m[3], m[4], m[5])]],
  [new RegExp(`(\\d{1,2})(?:er)?\\s+${MOIS}\\s+(20\\d\\d)\\s*(?:au|à|to|-|–|—)\\s*(\\d{1,2})(?:er)?\\s+${MOIS}\\s+(20\\d\\d)`, 'gi'), (m) => (moisMot(m[2]) && moisMot(m[5]) ? [iso(m[3], moisMot(m[2]), m[1]), iso(m[6], moisMot(m[5]), m[4])] : null)],
  [new RegExp(`${MOIS}\\s+(\\d{1,2}),?\\s+(20\\d\\d)\\s*(?:-|–|—|to|au)\\s*${MOIS}\\s+(\\d{1,2}),?\\s+(20\\d\\d)`, 'gi'), (m) => (moisMot(m[1]) && moisMot(m[4]) ? [iso(m[3], moisMot(m[1]), m[2]), iso(m[6], moisMot(m[4]), m[5])] : null)],
  [new RegExp(`\\bdu\\s+(\\d{1,2})(?:er)?\\s+au\\s+(\\d{1,2})\\s+${MOIS}\\s+(20\\d\\d)`, 'gi'), (m) => (moisMot(m[3]) ? [iso(m[4], moisMot(m[3]), m[1]), iso(m[4], moisMot(m[3]), m[2])] : null)],
  // sans année : celle du nom, reculée d'un an si la fin tombe après le mois du nom (« du 28/11 au 27/12 » sous « 2027-01 » = 2026)
  [/\bdu\s+(\d{1,2})[/.](\d{1,2})\s+au\s+(\d{1,2})[/.](\d{1,2})(?![/.]\d)/gi, (m, an, moisNom) => { if (!an) return null; const aAu = Number(m[4]) > moisNom ? an - 1 : an; return [iso(Number(m[2]) > Number(m[4]) ? aAu - 1 : aAu, m[2], m[1]), iso(aAu, m[4], m[3])]; }]
];

/** Plages candidates d'un morceau de texte, dans l'ordre. @param {string} t @param {number} [an] année du nom (dates sans année) */
function plages(t, an, moisNom = 12) {
  const out = [];
  for (const [re, f] of MOTIFS) for (const m of t.matchAll(re)) { const r = f(m, an, moisNom); if (r && r[0] && r[1] && r[0] <= r[1]) out.push({ du: r[0], au: r[1], i: Number(m.index) }); }
  return out.sort((a, b) => a.i - b.i).map(({ du, au }) => ({ du, au }));
}

/**
 * Période d'un relevé : { periode } (lue), { contraire } (lue près d'un mot-clé mais sans le mois du nom : non lu) ou {} (aucune).
 * @param {string} nom @param {string} [texte] @param {{ cumule?: boolean }} [o] cumule : export cumulé reconnu (bunq, N26, Trade Republic)
 * @returns {{ periode?: { du: string, au: string }, contraire?: { du: string, au: string } }}
 */
export function lirePeriode(nom, texte = '', { cumule = false } = {}) {
  const mn = /^(20\d\d)-(\d\d)/.exec(String(nom || '')), moisNom = mn ? `${mn[1]}-${mn[2]}` : null, an = mn ? Number(mn[1]) : 0;
  const longueurOk = (p) => cumule || jours(p.du, p.au) <= 95;
  const duNom = (p) => !moisNom || (p.du.slice(0, 7) <= moisNom && p.au.slice(0, 7) >= moisNom);
  // en haut du texte (40 lignes au plus), sur une ligne qui porte le mot-clé, ou la suivante ; la 1re plage de 95 jours au plus décide
  const lignes = String(texte || '').split('\n').slice(0, 40);
  for (let i = 0; i < lignes.length; i++) {
    if (!MOT_CLE.test(lignes[i])) continue;
    const p = plages(`${lignes[i]} ${lignes[i + 1] || ''}`, an, mn ? Number(mn[2]) : 12).find(longueurOk);
    if (p) return duNom(p) ? { periode: p } : { contraire: p };
  }
  if (cumule) { const p = plages(String(nom || '').replace(/_/g, ' - '), an).find(longueurOk); if (p) return duNom(p) ? { periode: p } : { contraire: p }; }
  return {};
}
/** Période lue (ou null : aucune, ou contraire au nom). @param {string} nom @param {string} [texte] @param {{ cumule?: boolean }} [o] */
export const periodeDuReleve = (nom, texte = '', o = {}) => lirePeriode(nom, texte, o).periode || null;

/** Montant « 1 234,56 » (ou « 1,234.56 ») d'une ligne, signé si « - » ou « débiteur ». @param {string} l */
function montantDe(l) {
  const m = /(-?\s?\d{1,3}(?:[ . ]\d{3})*,\d{2}|-?\s?\d{1,3}(?:,\d{3})*\.\d{2})/.exec(l);
  if (!m) return null;
  const s = m[1].replace(/\s| /g, '');
  const v = /,\d{2}$/.test(s) ? Number(s.replace(/\./g, '').replace(',', '.')) : Number(s.replace(/,/g, ''));
  return /d[eé]biteur|\bDB\b/i.test(l) ? -Math.abs(v) : v;
}
const RE_DATE_OP = /(?<!\d)(?:\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?|20\d\d-\d\d-\d\d|\d{1,2}\s+(?:janv|fev|f[ée]v|mars|avr|mai|juin|juil|ao[uû]t|sept|oct|nov|d[ée]c|jan|feb|mar|apr|may|jun|jul|aug|sep|dec)[a-zéû]*\.?)(?!\d)/i;
const RE_MONTANT = /\d,\d{2}(?!\d)|\d\.\d{2}(?!\d)/;
/** Lignes qui ressemblent à une opération : une date et un montant sur la même ligne (hors lignes de solde ou de total). @param {string} texte */
export const lignesOperations = (texte) => String(texte || '').split('\n').filter((l) => RE_DATE_OP.test(l) && RE_MONTANT.test(l) && !/solde|balance|total|report/i.test(l));
/** 0 opération acceptée : aucune ligne d'opération ET (ancien solde = nouveau, ou « aucune opération » en haut sur une ligne courte).
 * @param {string} texte */
export function zeroOperationAccepte(texte) {
  const t = String(texte || '');
  if (lignesOperations(t).length) return false;
  const lignes = t.split('\n');
  if (lignes.slice(0, 40).some((l) => l.trim().length <= 60 && /aucune?\s+(?:op[ée]ration|mouvement|transaction)|pas\s+d['’]op[ée]ration|no\s+transactions?/i.test(l))) return true;
  const ancien = lignes.find((l) => /(?:ancien|pr[ée]c[ée]dent|initial|d['’]ouverture|opening|solde\s+de\s+d[ée]but)/i.test(l) && /solde|balance/i.test(l) && montantDe(l) !== null);
  const nouveau = lignes.find((l) => /(?:nouveau|final|de\s+cl[oô]ture|closing|solde\s+de\s+fin)/i.test(l) && /solde|balance/i.test(l) && montantDe(l) !== null);
  return !!(ancien && nouveau && ancien !== nouveau && Math.abs(/** @type {number} */ (montantDe(ancien)) - /** @type {number} */ (montantDe(nouveau))) < 0.005);
}

/** Sous-compte bunq d'un fichier sans sous-compte dans le nom : en-tête (avant la 1re opération) ou IBAN ; null sinon.
 * @param {string} texte @param {string[]} sousComptes (« bunq Arles », « bunq LeHavre »…) @param {Record<string, string>} [ibans] */
export function sousCompteBunq(texte, sousComptes, ibans = {}) {
  const lignes = String(texte || '').split('\n');
  const premiere = lignes.findIndex((l) => /^\s*20\d\d-\d\d-\d\d\s+20\d\d-\d\d-\d\d/.test(l));
  const tete = lignes.slice(0, Math.min(premiere >= 0 ? premiere : 25, 25)).join(' ');
  const serre = (s) => plat(s).replace(/[^a-z0-9]/g, '');
  const parIban = sousComptes.filter((c) => ibans[c] && serre(tete).includes(serre(ibans[c]))); // l'IBAN : dans l'en-tête seulement
  if (parIban.length === 1) return parIban[0];
  const parTete = sousComptes.filter((c) => serre(tete).includes(serre(c.slice(5)))); // « Le Havre » = « LeHavre »
  return parTete.length === 1 ? parTete[0] : null;
}

const finMois = (m) => { const [a, n] = m.split('-').map(Number); return new Date(Date.UTC(a, n, 0)).toISOString().slice(0, 10); };
/**
 * Décision pour un relevé téléchargé et passé dans pdftotext : { lu: { compte, nom, du, au | mois, operations } } ou
 * { nonLu: { compte, nom, raison } }. rel : { compte, nom, bunq? } ; lues : opérations trouvées par le lecteur ; aujourdhui : AAAA-MM-JJ.
 * @param {{ rel: { compte: string, nom: string, bunq?: boolean }, texte: string, lues: any[], sousComptes?: string[], ibans?: Record<string, string>, aujourdhui?: string }} o
 */
export function jugerReleve({ rel, texte, lues, sousComptes = [], ibans = {}, aujourdhui = new Date().toISOString().slice(0, 10) }) {
  let compte = rel.compte;
  if (rel.bunq && compte === 'bunq') {
    const c = sousCompteBunq(texte, sousComptes, ibans);
    if (!c) return { nonLu: { compte: 'bunq', nom: rel.nom, raison: 'fichier bunq sans sous-compte (ni dans le nom, ni dans l’en-tête, ni par l’IBAN) : à renommer « … bunq Arles … » (ou Courbevoie, LeHavre, Montevrain)' } };
    compte = c;
  }
  const non = (raison) => ({ nonLu: { compte, nom: rel.nom, raison } });
  if (!String(texte || '').trim()) return non('PDF illisible (scanné, texte vide)');
  const ops = (lues || []).filter(Boolean);
  // lecture partielle (7e relecture) : nettement plus de lignes date + montant vues que d'opérations lues
  const vues = lignesOperations(texte).length;
  if (ops.length && vues > 2 * ops.length && vues - ops.length >= 2) return non(`lecture partielle : ${vues} vues, ${ops.length} lues`);
  if (!ops.length && !zeroOperationAccepte(texte)) return non('aucune opération lue alors que le relevé en montre, ou sans « aucune opération » ni soldes égaux (mise en page changée ?)');
  const cumule = !!rel.bunq || /^(?:N26|Trade Republic)$/.test(compte);
  const lp = lirePeriode(rel.nom, texte, { cumule });
  if (lp.contraire) return non(`période contraire au nom (${lp.contraire.du} au ${lp.contraire.au})`);
  const mn = /^(20\d\d)-(\d\d)/.exec(rel.nom);
  let p = lp.periode || (mn ? { du: `${mn[1]}-${mn[2]}-01`, au: finMois(`${mn[1]}-${mn[2]}`) } : null);
  if (!p) return non(`période introuvable (ni dans le haut du texte ni dans le nom), ${ops.length} opérations lues`);
  // export cumulé : jusqu'au mois de sa dernière opération lue au plus ; sans opération, aucun mois
  if (cumule) {
    const derniere = ops.map((o) => String(o.date || '')).filter((d) => /^20\d\d-\d\d-\d\d$/.test(d)).sort().pop();
    if (!derniere) return { lu: { compte, nom: rel.nom, operations: ops.length, couvre: 'aucun mois (export sans opération)' } };
    p = { du: p.du, au: [p.au, finMois(derniere.slice(0, 7))].sort()[0] };
  }
  p = { du: p.du, au: [p.au, aujourdhui].sort()[0] };
  if (p.au < p.du) return { lu: { compte, nom: rel.nom, operations: ops.length, couvre: 'aucun mois (période future)' } };
  return { lu: { compte, nom: rel.nom, ...(lp.periode || cumule ? p : { mois: `${/** @type {RegExpExecArray} */ (mn)[1]}-${/** @type {RegExpExecArray} */ (mn)[2]}` }), operations: ops.length } };
}
