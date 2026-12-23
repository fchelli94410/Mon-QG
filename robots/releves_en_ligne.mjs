// D385 (17/12/2026) : page « Mes opérations » d'une banque lue en ligne par le robot du PC (D372, lecture seule), rangée en PDF texte
// « AAAA-MM-JJ - Operations <banque> compte <n> (AAAA-MM-JJ au AAAA-MM-JJ).pdf ». Lue comme un relevé PARTIEL : ses opérations sont
// pointées (un crédit ou un débit après le dernier relevé est prouvé sans attendre le relevé suivant), mais elle ne couvre jamais un
// mois entier d'office ; une opération déjà lue sur un relevé du même compte (même jour, montant, sens) est gardée une fois. Pur.

const iso = (/** @type {string} */ d) => /^20\d\d-\d\d-\d\d$/.test(d);
/** Période du nom, ou null si ce n'est pas une page d'opérations en ligne. @param {string} nom @returns {{ du: string, au: string }|null} */
export function estOperationsEnLigne(nom) {
  const m = /^20\d\d-\d\d-\d\d - operations\b[^()]*\((20\d\d-\d\d-\d\d) au (20\d\d-\d\d-\d\d)\)[^/]*\.pdf$/i.exec(String(nom || ''));
  return m && iso(m[1]) && iso(m[2]) && m[1] <= m[2] ? { du: m[1], au: m[2] } : null;
}

/** Texte de pdftotext -layout : « JJ/MM/AAAA » seul sur sa ligne, libellé sur la ligne suivante, montant signé « -[montant] € » sur la
 * troisième (lignes vides ignorées). Sens lu sur la page : débit écrit « - », crédit sans signe. Toute autre forme est comptée dans
 * rejetees (la page est alors jugée non lue, jamais devinée). @param {string} texte */
export function lireOperationsEnLigne(texte) {
  const L = String(texte || '').split('\n').map((s) => s.trim()).filter(Boolean), ops = [];
  let rejetees = 0; // relecture D385 : une date sans libellé + montant lisibles = page « non lue » (jamais une opération perdue en silence)
  for (let i = 0; i + 2 < L.length; i++) {
    const d = /^(\d{2})\/(\d{2})\/(20\d\d)$/.exec(L[i]); if (!d) continue;
    const m = /^([-+]?)(\d{1,3}(?:[  ]\d{3})*,\d{2}) ?€(?:\s+\S)?$/.exec(L[i + 2]);
    if (!m || /^[-+]?\d[\d  ]*,\d{2} ?€/.test(L[i + 1]) || /^\d{2}\/\d{2}\/20\d\d$/.test(L[i + 1])) { rejetees++; continue; }
    ops.push({ date: `${d[3]}-${d[2]}-${d[1]}`, libelle: L[i + 1], montant: Number(m[2].replace(/[  ]/g, '').replace(',', '.')), sens: m[1] === '-' ? 'debit' : 'credit' });
  }
  return Object.assign(ops, { rejetees });
}

/** Jugement (même forme que jugerReleve) : lu du … au … du nom, enLigne ; non lu si aucune opération, une opération hors période ou une
 * fin après aujourd'hui. @param {{ rel: { nom: string, compte: string }, lues: any[], aujourdhui?: string }} o */
export function jugerEnLigne({ rel, lues, aujourdhui = new Date().toISOString().slice(0, 10) }) {
  const p = estOperationsEnLigne(rel.nom), ops = (lues || []).filter(Boolean), non = (/** @type {string} */ raison) => ({ nonLu: { compte: rel.compte, nom: rel.nom, raison } });
  if (!p) return non('période du nom illisible (« (AAAA-MM-JJ au AAAA-MM-JJ) »)');
  if (p.au > aujourdhui) return non(`fin de période (${p.au}) après aujourd'hui`);
  const rej = Number((/** @type {any} */ (lues) || {}).rejetees) || 0;
  if (rej) return non(`${rej} date(s) sans libellé et montant lisibles sur la page des opérations en ligne : lecture partielle`);
  if (!ops.length) return non('aucune opération lue sur la page des opérations en ligne (mise en page changée ?)');
  const dates = ops.map((o) => String(o.date)).sort(), hors = dates.filter((d) => d < p.du || d > p.au);
  if (hors.length) return non(`${hors.length} opération(s) hors de la période du nom (${p.du} au ${p.au}), dont le ${hors[0]}`);
  return { lu: { compte: rel.compte, nom: rel.nom, du: p.du, au: p.au, enLigne: true, operations: ops.length, premiere: dates[0], derniere: dates[dates.length - 1] } };
}

/** dedoublonner (robots/pointage.mjs) sur les relevés d'abord, puis les opérations en ligne : chacune déjà gardée d'un relevé du même
 * compte (jour, montant, sens ; libellé libre, la page en ligne l'écrit autrement) est appariée une fois et retirée.
 * D426 : retires (facultatif) reçoit chaque mouvement écarté, avec sa raison (jamais retiré en silence).
 * @param {any[]} ops @param {(o: any[], r?: any[]) => any[]} dedoublonner @param {any[]} [retires] */
export function dedoublonnerEnLigne(ops, dedoublonner, retires) {
  const reg = dedoublonner((ops || []).filter((o) => !o.enLigne), retires), cle = (/** @type {any} */ o) => `${o.compte}|${o.date}|${o.montant}|${o.sens || ''}`;
  const dispo = new Map(); for (const o of reg) dispo.set(cle(o), (dispo.get(cle(o)) || 0) + 1);
  const lig = dedoublonner((ops || []).filter((o) => o.enLigne), retires).filter((o) => { const k = cle(o), n = dispo.get(k) || 0; if (n) { dispo.set(k, n - 1); if (Array.isArray(retires)) retires.push({ compte: o.compte, date: o.date, montant: o.montant, sens: o.sens || '', libelle: String(o.libelle || '').slice(0, 120), releve: 'opérations en ligne', garde: 'relevé', raison: 'opération en ligne déjà lue sur un relevé' }); return false; } return true; });
  return [...reg, ...lig.map(({ enLigne, ...x }) => x)];
}
