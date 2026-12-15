// Point 3 (07/12/2026) : chaque débit a son papier ou une mention « sans facture » DÉCIDÉE par la personne, jamais devinée.
// Module partagé par le robot du pointage (robots/pointage.mjs), le serveur (op lmnp-marchands) et l'écran (public/marchands.js).
// Rien de propre à une personne ici : les marchands viennent des libellés des relevés, les règles des fichiers de réglages
// (config/pointage.json › sansFacture), les décisions du fichier de décisions de l'année (« Pointage décisions.json »).
// - ligneMalLue : un débit sans libellé lisible est une erreur de lecture du relevé (ex. un montant en bahts lu comme des euros) :
//   jamais classé, toujours une question.
// - cleMarchand : marchand d'un débit (même clé pour tous ses débits), pour décider une fois par marchand.
// - Décision par marchand : clé « marchand|<marchand> » = « perso|AAAA-MM-JJ » ; ne vaut que pour les débits que le robot ne sait
//   pas rattacher (comptes mixtes sans piste du bien, achats en ligne sans facture rangée), jamais contre un papier trouvé.
// - Règle « sans facture » des réglages : validée une fois par la personne (clé « regle|<raison>|<empreinte des motifs> »
//   = « valide|AAAA-MM-JJ ») ; une règle changée dans les réglages a une autre empreinte et redemande sa validation.
// Les décisions « marchand| » et « regle| » de l'année précédente valent aussi (fusionnerReglesAnterieures) : rien n'est redemandé
// chaque année, et une nouvelle personne part de zéro.
import { fournisseurDuLibelle } from './_papiers_demandes.js';

/** Débit dont le libellé n'a aucune lettre avant le premier séparateur « / » des relevés (libellé vide, « / N° ADEME … »,
 * « / *** SOLDE AU … ») : ligne mal lue. Relecture du 07/12 : une date « 12/03 » n'est pas un séparateur (« CB 12/03 AMAZON »
 * est lisible), et un libellé court mais écrit (« M.S », « N26 / ATM Withdrawal Fee ») non plus. @param {any} libelle */
export function ligneMalLue(libelle) {
  const avant = String(libelle || '').split(/^\s*\/|\s\/\s/)[0];
  return !/\p{L}/u.test(avant);
}

/** Marchand d'un débit (minuscules, sans accents), ou null si aucun nom lisible. @param {any} libelle */
export function cleMarchand(libelle) {
  const s = String(libelle || '');
  if (ligneMalLue(s)) return null;
  if (/retrait dab|distributeur automatique|atm withdrawal(?! fee)|\bret(rait)? dab\b/i.test(s)) return 'retrait d’espèces';
  const de = /\bDE ?: ?([^/]+)/i.exec(s); // prélèvement SEPA : « … / DE: NOM DU CRÉANCIER / ID: … »
  const m = fournisseurDuLibelle(de ? de[1] : s);
  return m ? String(m).trim().slice(0, 60) || null : null;
}

export const cleDecisionMarchand = (/** @type {string} */ m) => `marchand|${m}`;

// empreinte courte et stable (djb2) des motifs d'une règle : une règle modifiée redemande sa validation
const empreinte = (/** @type {string} */ s) => { let h = 5381; for (const c of s) h = ((h * 33) ^ (c.codePointAt(0) || 0)) >>> 0; return h.toString(36); };
/** Clé de validation d'une règle « sans facture » (toutes les lignes de réglage de même raison ensemble). @param {string} raison @param {(RegExp|string)[]} motifs */
export const cleDecisionRegle = (raison, motifs) => `regle|${raison}|${empreinte(motifs.map((m) => (m instanceof RegExp ? m.source : String(m))).sort().join('\n'))}`;

/** Règles « sans facture » des réglages groupées par raison : [{ raison, cle }]. @param {[RegExp, string][]} sansFacture */
export function reglesParRaison(sansFacture) {
  const g = new Map();
  for (const [re, raison] of sansFacture || []) g.set(raison, [...(g.get(raison) || []), re]);
  return [...g].map(([raison, motifs]) => ({ raison, cle: cleDecisionRegle(raison, motifs) }));
}
/** 08/12 (décision de Franck : « beaucoup trop de choses, je peux cocher à peine 10 cases ») : réglage sansFactureMixte = raison
 * d'une dépense sans papier d'un compte mixte ou d'un achat en ligne, perso PAR DÉFAUT tant qu'aucune facture
 * n'est rangée (LMNP ou société). C'est une règle comme les autres : la personne la valide une fois (sa clé change si les comptes visés changent).
 * Absent du réglage = pas de défaut : chaque marchand reste à décider. @param {any} P réglages du pointage */
export function regleMixte(P) {
  const raison = P && typeof P.sansFactureMixte === 'string' ? P.sansFactureMixte.trim() : '';
  return raison ? { raison, cle: cleDecisionRegle(raison, [P.comptesMixtes, P.pisteLmnp, P.achatsEnLigne, P.comptesAchatsPerso].filter(Boolean)) } : null;
}
/** D310 (15/12, MAR3) : source écrite (règle d'expert-comptable) d'une règle « sans facture », lue dans les réglages
 * (config/pointage.json › reglesSourcees, clé = raison exacte) ; null = pas de source : la règle reste à valider une fois.
 * @param {any} P réglages du pointage @param {string} raison @returns {string|null} */
export function sourceRegle(P, raison) {
  const s = P && P.reglesSourcees && typeof P.reglesSourcees === 'object' ? P.reglesSourcees[String(raison || '')] : null;
  return typeof s === 'string' && s.trim() ? s.trim() : null;
}
/** Toutes les règles à valider une fois : sansFacture, plus le défaut des comptes mixtes s'il est réglé. @param {any} P */
export const toutesLesRegles = (P) => [...reglesParRaison(P && P.sansFacture), ...[regleMixte(P)].filter((x) => !!x)];

/** Date d'une décision « perso|AAAA-MM-JJ » ou « valide|AAAA-MM-JJ » ; null si la valeur n'est pas de cette forme. @param {any} v @param {string} sorte */
export function dateDecision(v, sorte) {
  const m = new RegExp(`^${sorte}\\|(20\\d\\d-\\d\\d-\\d\\d)$`).exec(String(v || ''));
  return m ? m[1] : null;
}

/** Ajoute aux décisions de l'année les décisions « marchand| », « regle| » et « emetteur| » (point 6) de l'année précédente (celles de l'année gagnent). */
export function fusionnerReglesAnterieures(decisions, precedentes) {
  const out = { ...(decisions || {}) };
  for (const [k, v] of Object.entries(precedentes || {})) if (/^(marchand|regle|emetteur)\|/.test(k) && !(k in out)) out[k] = v;
  return out;
}

const fr = (/** @type {string} */ d) => d.split('-').reverse().join('/');
export const raisonMarchand = (/** @type {string} */ m, /** @type {string} */ date) => `perso (décidé pour « ${m} » le ${fr(date)})`;

/**
 * Ce que l'écran montre : débits à rattacher par marchand, règles à valider. Lu dans le dernier pointage, rien n'est recalculé.
 * @param {any} p pointage de l'année @returns {{ marchands: any[], malLues: any[], sansMarchand: any[], pro: string[], regles: any[] }}
 */
export function aDeciderDuPointage(p) {
  const lignes = (p && Array.isArray(p.lignes) ? p.lignes : []).filter((l) => l && l.sens !== 'credit');
  const ex = (l) => ({ cle: l.cle, compte: l.compte, date: l.date, montant: l.montant, libelle: String(l.libelle || '').slice(0, 90) });
  const parM = new Map(), parR = new Map();
  for (const l of lignes) {
    if (((l.statut === 'à justifier' && l.piste === 'à rattacher') || l.parDefautMixte) && l.marchand) {
      const x = parM.get(l.marchand) || { marchand: l.marchand, n: 0, centimes: 0, comptes: new Set(), exemples: [], parDefaut: !!l.parDefautMixte };
      x.n++; x.centimes += Math.round(Number(l.montant) * 100); x.comptes.add(l.compte); if (x.exemples.length < 3) x.exemples.push(ex(l));
      parM.set(l.marchand, x);
    }
    if (l.regleAValider) {
      const x = parR.get(l.regleAValider) || { cle: l.regleAValider, raison: l.raison, n: 0, centimes: 0, exemples: [] };
      x.n++; x.centimes += Math.round(Number(l.montant) * 100); if (x.exemples.length < 3) x.exemples.push(ex(l));
      parR.set(l.regleAValider, x);
    }
  }
  const fin = (/** @type {any} */ x) => ({ ...x, total: x.centimes / 100, ...(x.comptes ? { comptes: [...x.comptes].sort() } : {}), centimes: undefined });
  return {
    marchands: [...parM.values()].map(fin).sort((a, b) => b.n - a.n || b.total - a.total || a.marchand.localeCompare(b.marchand)),
    malLues: lignes.filter((l) => l.malLue && l.statut === 'à justifier').map(ex),
    // relecture du 07/12 (M8) : à rattacher sans marchand lisible : montré, à trancher débit par débit
    sansMarchand: lignes.filter((l) => ((l.statut === 'à justifier' && l.piste === 'à rattacher') || l.parDefautMixte) && !l.marchand).map(ex),
    // 08/12 : marchands que la personne a dits « pro » : papier attendu (rappel, jamais deviné)
    pro: [...new Set(lignes.filter((l) => l.piste === 'papier attendu' && l.marchand).map((l) => l.marchand))].sort(),
    regles: [...parR.values()].map(fin).sort((a, b) => b.n - a.n)
  };
}

/** 08/12 : une dépense « perso par défaut » dont la facture est rangée chez une société des réglages (robots/depenses.mjs ›
 * ventiler l'a justifiée) n'est plus perso : la ligne du pointage le dit, avec la facture lue. Lignes modifiées sur place.
 * @param {any[]} lignes pointage LMNP @param {any[]} depenses dépenses des sociétés @returns {number} lignes reclassées */
export function reclasserParSociete(lignes, depenses) {
  const parCle = new Map((depenses || []).filter((d) => d && d.statut === 'justifié' && d.societe && !/\?$/.test(String(d.societe)) && d.paye === 'perso').map((d) => [d.cle, d]));
  let n = 0;
  for (const l of lignes || []) {
    // relecture du 08/12 : aussi une ligne « pro » (papier attendu) ou décidée perso pour tout le marchand : la facture rangée chez
    // une société est une pièce lue, plus précise qu'une décision générale par marchand (jamais compté deux fois)
    const parMarchand = l.marchand && (l.parDefautMixte || l.piste === 'papier attendu' || (l.statut === 'décidé' && /^perso \(décidé pour/.test(String(l.raison || ''))));
    const d = parMarchand ? parCle.get(l.cle) : null;
    if (!d) continue;
    const { parDefautMixte: _p, regleAValider: _r, piste: _s, ...b } = l;
    lignes[lignes.indexOf(l)] = { ...b, statut: 'sans facture', raison: `facture rangée chez ${d.societe}`, justif: d.justif };
    n++;
  }
  return n;
}
