// Lot C2-AFF (22/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c2-aff-v3.md relu « pro ») : écriture d'affectation du
// résultat de N-1, construite depuis le PV d'AG lu par programme (jeu « jur-<e> » › pv_affectation) et contrôlée contre les
// à-nouveaux de l'appli. Sources : C. civ. art. 1856 (reddition annuelle des comptes des gérants, rapport écrit) et art. 1852-1853
// (décisions collectives des associés) ; règlement ANC 2024-07 (PCG 2025) art. 1211-10 (compte 106 crédité lors de l'affectation
// des bénéfices décidée par les organes compétents) et art. 1141-1 (report à nouveau débiteur / créditeur). Aucun flux de banque :
// la preuve est le PV signé seul. Fonction pure ; comptes lus dans la config (od.affectation) ; aucune donnée réelle ici.

/**
 * @param {{ an: number, cfg: { benefice: string, perte: string, report: { crediteur: string, debiteur: string }, comptes: { libelle: string, compte: string }[] },
 *   jur: { pv_affectation: any, a_prouver?: string[] } | null, ouverture: Record<string, number> }} p
 *   ouverture = solde d'à-nouveau par compte (débit − crédit, centimes, toutes lignes sommées)
 * @returns {{ od: any[], statut: { quoi: string, statut: string, raison: string, comptes: string[] } }}
 */
export function affectationN1({ an, cfg, jur, ouverture }) {
  const comptes = [...new Set([cfg.benefice, cfg.perte, cfg.report.crediteur, cfg.report.debiteur, ...cfg.comptes.map((x) => x.compte)].map(String))];
  const quoi = 'affectation du résultat de N-1';
  const nonProuve = (/** @type {string} */ raison) => ({ od: [], statut: { quoi, statut: 'a-prouver', raison, comptes } });
  const pv = jur && jur.pv_affectation;
  if (!pv) {
    // lot chelsy-c2-compteur (M-b) : la pièce au nom qui passe le motif pv et un autre (ignorée) est dite dans la parenthèse
    const r = ((jur && jur.a_prouver) || []).filter((x) => /^PV/.test(x) || /^pièce dont le nom passe deux motifs \([^)]*\bpv\b[^)]*\) : ignorée$/.test(x));
    return nonProuve(`PV non lu${r.length ? ` (${r.join(' ; ')})` : ''}`);
  }
  if (pv.clos !== an - 1) return nonProuve('PV d\'un autre exercice que N-1');
  if (!Number.isInteger(pv.resultat) || pv.resultat <= 0) return nonProuve('résultat lu nul ou illisible');
  if (new Set(pv.affectations.map((/** @type {any} */ a) => a.libelle)).size !== pv.affectations.length) return nonProuve('libellé d\'affectation en double');
  const sol = (/** @type {string} */ c) => ouverture[String(c)] || 0;
  // lot C2-AFF2 : PV en euros entiers (arrondi « euro ») : résultat d'ouverture arrondi à l'euro le plus proche (valeur absolue,
  // demi-euro vers le haut) = résultat lu ; seule une ligne « en totalité » reçoit le résultat d'ouverture au centime ; plusieurs
  // lignes ou une ligne sans « en totalité » = à prouver (répartition des centimes non imprimée). Choix déclaré : le PV imprime
  // l'euro, la comptabilité le centime (PCG art. 1211-10 pour l'affectation).
  const ouvRes = pv.sens === 'benefice' ? -sol(cfg.benefice) : sol(cfg.perte), autre = pv.sens === 'benefice' ? sol(cfg.perte) : sol(cfg.benefice);
  const euro = pv.arrondi === 'euro';
  if (autre !== 0 || ouvRes <= 0 || (euro ? Math.round(ouvRes / 100) * 100 !== pv.resultat : ouvRes !== pv.resultat))
    return nonProuve('résultat lu sur le PV différent du résultat d\'ouverture (à-nouveaux)');
  if (euro && !(pv.affectations.length === 1 && pv.affectations[0].integrale === true))
    return nonProuve('montants du PV en euros entiers : répartition des centimes non imprimée (seule une ligne « en totalité » est affectée)');
  const T = ouvRes;
  const montant = (/** @type {any} */ a) => (a.integrale === true && pv.affectations.length === 1 ? T : a.montant);
  /** @type {{ compte: string, debit: number, credit: number }[]} */ const lignes = [];
  // jambe dans le sens qui « affecte » : crédit pour un bénéfice, débit pour une perte ; jamais de jambe à zéro
  const jambe = (/** @type {string} */ c, /** @type {number} */ m) => { if (m) lignes.push(pv.sens === 'benefice' ? { compte: String(c), debit: 0, credit: m } : { compte: String(c), debit: m, credit: 0 }); };
  lignes.push(pv.sens === 'benefice' ? { compte: String(cfg.benefice), debit: T, credit: 0 } : { compte: String(cfg.perte), debit: 0, credit: T });
  for (const a of pv.affectations) {
    if (a.libelle === 'report a nouveau') {
      // bénéfice : apure d'abord le report débiteur d'ouverture, reste au report créditeur ; perte : l'inverse
      const [premier, second] = pv.sens === 'benefice' ? [cfg.report.debiteur, cfg.report.crediteur] : [cfg.report.crediteur, cfg.report.debiteur];
      const dispo = pv.sens === 'benefice' ? Math.max(sol(premier), 0) : Math.max(-sol(premier), 0);
      const ma = montant(a); jambe(premier, Math.min(ma, dispo)); jambe(second, ma - Math.min(ma, dispo));
      continue;
    }
    const cs = cfg.comptes.filter((x) => new RegExp(x.libelle).test(a.libelle));
    if (cs.length !== 1) return nonProuve(`libellé d'affectation « ${a.libelle} » sans compte unique en config (od.affectation.comptes)`);
    jambe(cs[0].compte, montant(a));
  }
  const d = lignes.reduce((t, x) => t + x.debit, 0), k = lignes.reduce((t, x) => t + x.credit, 0);
  if (d !== k) return nonProuve('écriture d\'affectation déséquilibrée');
  const jj = `${pv.date_ag.slice(8, 10)}/${pv.date_ag.slice(5, 7)}/${pv.date_ag.slice(0, 4)}`;
  return {
    od: [{ journal: 'OD', date: pv.date_ag, piece: `AFF-${an - 1}`, lib: `Affectation du résultat ${an - 1} (PV du ${jj})`, source: 'affectation-n1', statut: 'prouve', lignes: lignes.map((x) => ({ ...x, statut: 'prouve', preuve: `${pv.doc} ${pv.fait}` })) }],
    statut: { quoi, statut: 'prouve', raison: `PV du ${jj} lu par programme`, comptes }
  };
}
