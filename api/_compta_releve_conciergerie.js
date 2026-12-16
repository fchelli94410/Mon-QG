// Preuve des loyers en conciergerie (LMNP) : page 1 du « Rapport de gestion mensuel » de la conciergerie (texte du PDF).
// Lu sur les vrais rapports de l'année (janvier à octobre, fiche1 et fiche2) : « Total encaissé sur les plateformes X € »,
// puis « FRAIS DÉDUITS » avec une ligne signée par frais (ménage, blanchisserie, commission, consommables, « Factures
// fournisseur refacturées » certains mois, « Remise +X € »), puis « MONTANT DÛ AU CLIENT X € ».
// Rien n'est deviné : chaque montant est lu ; retenues = somme des lignes signées lues (une remise « + » vient en moins) ;
// le contrôle encaissé − retenues = dû se fait au centime, sinon erreur. Toutes les sommes sont en centimes entiers.
// Nom du fournisseur (source) lu dans le rapport, jamais écrit ici (tests T13 et IND1).
// Deux annonces pour un même logement = deux rapports pour le même mois : ils s'additionnent (sommeConciergerie).
import { sejoursConciergerie } from './_lmnp_nuits.js';

/** « 1 800,15 » ou « 1800.15 » → 180015 ; null si illisible. */
export function centimes(s) {
  const m = /^(\d{1,3}(?:[  ]?\d{3})*|\d+)[.,](\d{2})$/.exec(String(s || '').trim());
  return m ? Number(m[1].replace(/[  ]/g, '')) * 100 + Number(m[2]) : null;
}
const MONTANT = String.raw`(\d[\d  ]*[.,]\d{2})\s*€`;

/**
 * @param {string|string[]} texte texte extrait du PDF (au moins la page 1)
 * @param {string} [fichier]
 */
export function lireRapportConciergerie(texte, fichier = '') {
  const t = String(Array.isArray(texte) ? texte.join('\n') : texte || '').replace(/\s+/g, ' ');
  const lu = sejoursConciergerie(t, fichier);
  const erreurs = lu.erreurs.filter((e) => /p[ée]riode|propri[ée]t[ée]/i.test(e)); // la page 1 seule n'a ni réservations ni détail
  const enc = new RegExp(String.raw`Total encaiss[ée] sur les plateformes\s*` + MONTANT, 'i').exec(t);
  const du = new RegExp(String.raw`MONTANT D[ÛU] AU CLIENT\s*` + MONTANT, 'i').exec(t);
  const encaisse = enc ? centimes(enc[1]) : null, montantDu = du ? centimes(du[1]) : null;
  if (encaisse === null) erreurs.push(`${fichier} : « Total encaissé sur les plateformes » illisible`);
  if (montantDu === null) erreurs.push(`${fichier} : « MONTANT DÛ AU CLIENT » illisible`);
  // Frais : bloc entre « FRAIS DÉDUITS » et « MONTANT DÛ » ; chaque frais est un montant SIGNÉ (« -60.00 € », « +0.00 € ») ;
  // « (22% sur 1440.15 €) » n'est pas signé et n'est pas compté.
  const bloc = /FRAIS D[ÉE]DUITS(.*?)MONTANT D[ÛU] AU CLIENT/i.exec(t);
  /** @type {{ libelle: string, montant: number }[]} */
  const lignes = [];
  let retenues = null;
  if (!bloc) erreurs.push(`${fichier} : bloc « FRAIS DÉDUITS » illisible`);
  else {
    const re = new RegExp(String.raw`(.*?)([+-])\s*` + MONTANT + String.raw`(?:\s*\([^)]*\))?`, 'g');
    for (let m; (m = re.exec(bloc[1]));) {
      const c = centimes(m[3]);
      if (c === null) { erreurs.push(`${fichier} : montant illisible (${m[3]})`); continue; }
      lignes.push({ libelle: m[1].trim(), montant: m[2] === '-' && c ? -c : c });
    }
    if (!lignes.some((l) => /m[ée]nage/i.test(l.libelle)) || !lignes.some((l) => /commission/i.test(l.libelle))) erreurs.push(`${fichier} : lignes « ménage » ou « commission » introuvables`);
    retenues = 0 - lignes.reduce((s, l) => s + l.montant, 0);
  }
  if (encaisse !== null && montantDu !== null && retenues !== null && encaisse - retenues !== montantDu) {
    erreurs.push(`${fichier} : encaissé ${encaisse / 100} − retenues ${retenues / 100} ≠ dû ${montantDu / 100}`);
  }
  // Nom de la conciergerie lu au pied de page du rapport (« <Nom> - Conciergerie immobilière »), jamais écrit dans le code (T13)
  const pied = /(\S+)\s+-\s+Conciergerie\b/i.exec(t), source = pied ? pied[1].toLowerCase() : null;
  if (!source) erreurs.push(`${fichier} : nom de la conciergerie (pied de page) illisible`);
  return { source, fichier, propriete: lu.propriete, mois: lu.periode, encaisse, retenues, du: montantDu, lignes, erreurs };
}

/**
 * Additionne les rapports d'un même mois (plusieurs annonces = un logement). Un rapport en erreur rend le mois en erreur.
 * @param {ReturnType<typeof lireRapportConciergerie>[]} releves
 */
export function sommeConciergerie(releves) {
  /** @type {Map<string, { mois: string, encaisse: number, retenues: number, du: number, proprietes: string[], erreurs: string[] }>} */
  const parMois = new Map();
  for (const r of releves) {
    const k = r.mois || '?';
    const m = parMois.get(k) || { mois: k, encaisse: 0, retenues: 0, du: 0, proprietes: [], erreurs: [] };
    if (r.propriete && m.proprietes.includes(r.propriete)) m.erreurs.push(`${r.fichier} : ${r.propriete} déjà lu pour ${k} (doublon)`);
    else {
      if (r.propriete) m.proprietes.push(r.propriete);
      m.encaisse += r.encaisse || 0; m.retenues += r.retenues || 0; m.du += r.du || 0;
    }
    m.erreurs.push(...r.erreurs);
    parMois.set(k, m);
  }
  return [...parMois.values()].sort((a, b) => a.mois.localeCompare(b.mois));
}
