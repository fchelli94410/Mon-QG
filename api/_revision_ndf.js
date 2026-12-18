// D475 (18/12/2026, lot 3 de l'audit « outil pro », écart A17) : note de frais contrôlée des deux côtés.
// La société rembourse au gérant ses dépenses pro payées de sa poche par un virement passé au compte « note de frais » (règle du
// relevé dont le libellé dit « note de frais », config › releves.regles). Le robot du pointage (robots/depenses.mjs › noteDeFrais)
// fait la note du mois et trouve son remboursement (date, montant). Ici :
//  - chaque virement de ce compte doit être le remboursement d'une note lue (même date, même montant au centime) ; sinon
//    « virement au gérant sans note de frais lue » (révision : résultat à vérifier) ;
//  - une note de plus de 60 jours (fin du mois + 60 j) ni remboursée ni faite à la main = dette de la société envers le gérant, dite ;
//  - relecture : note sans remboursement trouvé par le robot (décembre remboursé en janvier) = virement du même total au centime
//    dans les 3 mois ; virements des mois des notes faites à la main (tableur) = une ligne « à rapprocher du tableur ».
//    Limite : la note de décembre N payée en janvier N+1 reste « due » dans la photo de N après 60 jours.
// Rien n'est deviné : sans note lue, aucun chiffre n'est déduit.

/** Compte « note de frais » de la société, lu dans ses règles de relevé (libellé « note de frais »), sinon null. @param {any} cfg */
export function compteNoteDeFrais(cfg) {
  const r = (((cfg && cfg.releves) || {}).regles || []).find((/** @type {any} */ x) => x && /note de frais/i.test(String(x.lib || '')));
  return r ? String(r.compte) : null;
}

const eur = (/** @type {number} */ c) => (c / 100).toFixed(2).replace('.', ',');
const jma = (/** @type {string} */ d) => { const s = String(d).replace(/-/g, ''); return `${s.slice(6, 8)}/${s.slice(4, 6)}/${s.slice(0, 4)}`; };
const iso = (/** @type {string} */ d) => { const s = String(d).replace(/-/g, ''); return `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`; };

/**
 * @param {{ an: number, lignes: any[], ndf: any[], compte: string, societe: string, aujourdhui: string }} a lignes du FEC (centimes)
 * @returns {Array<{ code: string, compte?: string, texte: string, detail: string }>}
 */
export function controleNotesDeFrais({ an, lignes, ndf, compte, societe, aujourdhui }) {
  const miennes = (ndf || []).filter((n) => n && String(n.societe || '').toLowerCase().startsWith(String(societe).toLowerCase()));
  const remb = miennes.filter((n) => n.rembourse).map((n) => ({ n, date: String(n.rembourse.date), c: Math.round(Number(n.rembourse.montant) * 100) }));
  const pris = new Set();
  const payees = new Set(); // relecture D475 (G2) : note sans remboursement trouvé par le robot (décembre payé en janvier) payée ici
  const out = [];
  const main = miennes.filter((n) => /main/.test(String(n.etat || ''))).map((n) => String(n.mois)).sort().pop() || null;
  const finMain = main ? Date.parse(`${main}-01T12:00:00Z`) + 92 * 864e5 : 0; // remboursement d'une note faite à la main : jusqu'à 2 mois après
  const tableur = [];
  for (const l of lignes || []) {
    if (!l || String(l.compte) !== compte || !(Number(l.debit) > 0) || l.journal === 'EST' || !String(l.date).startsWith(String(an))) continue;
    const r = remb.find((x) => !pris.has(x) && x.date === iso(l.date) && x.c === Number(l.debit));
    if (r) { pris.add(r); continue; }
    const t = Date.parse(`${iso(l.date)}T12:00:00Z`);
    const n = miennes.find((x) => !x.rembourse && !payees.has(x) && Math.round(Number(x.total) * 100) === Number(l.debit) && `${x.mois}-31` < iso(l.date) && t <= Date.parse(`${x.mois}-01T12:00:00Z`) + 92 * 864e5);
    if (n) { payees.add(n); continue; }
    if (main && t <= finMain) { tableur.push(l); continue; }
    out.push({ code: 'ndf-sans-note', compte, texte: `Virement au gérant de ${eur(Number(l.debit))} € le ${jma(l.date)} sans note de frais lue`, detail: `compte ${compte} (« ${String(l.lib || '').slice(0, 60)} ») : aucune note de frais du robot n’a ce remboursement (même date, même montant au centime).` });
  }
  // relecture D475 (G1) : notes faites à la main (tableur) : leurs remboursements ne sont pas rapprochés ici, dit en une ligne
  if (tableur.length) out.push({ code: 'ndf-tableur', compte, texte: `${tableur.length} virement(s) au gérant à rapprocher des notes de frais faites à la main (jusqu’à ${main})`, detail: `notes du tableur pas lues par l’appli : remboursements non contrôlés au centime (${tableur.map((l) => jma(l.date)).join(', ')}).` });
  const limite = Date.parse(`${aujourdhui}T12:00:00Z`) - 60 * 864e5;
  for (const n of miennes) {
    if (n.rembourse && Number(n.rembourse.ecart)) out.push({ code: 'ndf-ecart', texte: `${n.numero} remboursée avec un écart de ${eur(Math.round(Number(n.rembourse.ecart) * 100))} €`, detail: `remboursement du ${jma(n.rembourse.date)} ≠ total de la note au centime.` });
    if (n.rembourse || payees.has(n) || !(Number(n.total) > 0) || /rien|main/.test(String(n.etat || ''))) continue;
    const [y, m] = String(n.mois).split('-').map(Number);
    const fin = Date.UTC(y, m, 0, 12); // dernier jour du mois de la note
    if (fin < limite) out.push({ code: 'ndf-due', texte: `${n.numero} (${eur(Math.round(Number(n.total) * 100))} €) jamais remboursée`, detail: `note de frais du mois ${n.mois} : dette de la société envers le gérant, ni remboursée ni faite à la main.` });
  }
  return out;
}
