// Étape 3 du plan de reconstruction (docs/PLAN-RECONSTRUCTION.md, règle 6 « lu, jamais calculé ») : lecteurs des pièces des
// intermédiaires (factures de conciergerie, comptes rendus de gérant, relevés de plateforme), à partir du texte
// « pdftotext -layout » d'un PDF ou du texte d'un CSV. Aucune donnée ici (dépôt public, règle 11) : seulement les règles de
// lecture, prouvées le 20/12/2026 sur les pièces 2025. Montants en centimes. Une valeur introuvable n'est jamais devinée :
// la pièce sort avec « aProuver » (raison sans montant) et le juge la compte en écart.
//
// Sortie commune d'un lecteur : liste de pièces { piece, periode (AAAA-MM), date (AAAA-MM-JJ, date de la pièce),
//   mouvement (centimes attendus en banque, > 0, ou null si la pièce ne fait pas bouger d'argent), montants { clé: centimes },
//   aProuver? }.

export const VERSION_PIECES = 'pieces-1';

/** milliers par espace ou point, décimales par virgule ou point → centimes ; null si illisible */
export function montant(/** @type {string|undefined|null} */ s) {
  if (s == null) return null;
  let t = String(s).replace(/[\s\u00a0\u202f€]/g, '');
  if (!t) return null;
  const neg = /^[-−]/.test(t); t = t.replace(/^[-−+]/, '');
  if (/^\d{1,3}(\.\d{3})*,\d{1,2}$/.test(t) || /^\d+,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})*\.\d{1,2}$/.test(t)) t = t.replace(/,/g, '');
  else if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const v = Math.round(Number(t) * 100);
  return Number.isFinite(v) ? (neg ? -v : v) : null;
}

const MOIS_ABR = { janv: 1, jan: 1, fév: 2, fev: 2, févr: 2, mars: 3, mar: 3, avr: 4, avril: 4, mai: 5, juin: 6, juil: 7, juillet: 7, août: 8, aout: 8, sept: 9, sep: 9, oct: 10, nov: 11, déc: 12, dec: 12 };
/** « 04 fév. 2025 », « 1 sept. 2025 » → AAAA-MM-JJ ; null si illisible */
export function dateFr(/** @type {string} */ s) {
  const m = /(\d{1,2})\s+([a-zéû]+)\.?\s+(\d{4})/i.exec(String(s));
  if (!m) return null;
  const mo = /** @type {Record<string, number>} */ (MOIS_ABR)[m[2].toLowerCase()];
  return mo ? `${m[3]}-${String(mo).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
}

/** période AAAA-MM lue dans le nom de la pièce (rangement de Franck : « AAAA-MM - … ») */
export const periodeDuNom = (/** @type {string} */ nom) => { const m = /^(\d{4})-(\d\d)\b/.exec(String(nom)); return m ? `${m[1]}-${m[2]}` : null; };

const MT = String.raw`(\d{1,3}(?:[ \u00a0.]\d{3})+[.,]\d{2}|\d+[.,]\d{2})\s*€`;

/**
 * Facture mensuelle de conciergerie Cleerz (deux mises en page en 2025). Lu : date d'émission, total TTC (= virement payé),
 * commission de conciergerie TTC, « chiffre d'affaires » ou « total encaissé sur les plateformes » du mois.
 * @param {string} texte @param {string} nom
 */
export function lireFactureCleerz(texte, nom) {
  const t = String(texte);
  const periode = periodeDuNom(nom);
  const emission = /Date d.émission[^\n]*?(\d{1,2}\s+[a-zéû]+\.?\s+\d{4})|Date d.émission\s*\n(?:[^\n]*\n){0,2}?\s{20,}(\d{1,2}\s+[a-zéû]+\.?\s+\d{4})/i.exec(t);
  const ttc = [...t.matchAll(new RegExp(String.raw`Total TTC\s+` + MT, 'g'))].map((m) => montant(m[1]));
  const comm = /Prestations de conciergerie[^\n]*?(\d{1,3}(?:[ \u00a0.]\d{3})+,\d{2}|\d+,\d{2})\s*€\s*$/m.exec(t);
  const ca = new RegExp(String.raw`(?:Chiffre d'affaire|Total encaissé sur les plateformes\s*:)\s*` + MT, 'i').exec(t);
  const doc = {
    piece: nom, periode: periode || '', date: emission ? dateFr(emission[1] || emission[2]) || '' : '',
    mouvement: ttc.length === 1 ? ttc[0] : null,
    montants: { ttc: ttc.length === 1 ? /** @type {number} */ (ttc[0]) : 0, commission: comm ? montant(comm[1]) || 0 : 0, encaisse: ca ? montant(ca[1]) || 0 : 0 }
  };
  const manque = [!periode && 'période', !doc.date && 'date d\'émission', ttc.length !== 1 && 'total TTC', !comm && 'commission', !ca && 'chiffre d\'affaires'].filter(Boolean);
  return [manque.length ? { ...doc, aProuver: `lecture incomplète (${manque.join(', ')})` } : doc];
}

/** dernier montant « 1 234.56 € » d'une ligne */
const dernierMontant = (/** @type {string} */ l) => { const m = [...l.matchAll(/(\d{1,3}(?:[ \u00a0.]\d{3})+[.,]\d{2}|\d+[.,]\d{2})\s*€/g)]; return m.length ? montant(m[m.length - 1][1]) : null; };
const iso = (/** @type {string} */ jjmmaaaa) => { const [j, m, a] = jjmmaaaa.split('/'); return `${a}-${m}-${j}`; };

/**
 * Compte rendu de gérance Immo Baltard, détail d'UN lot (« Référence : 001 - <lot> »). Lu : loyers encaissés (sous-total des
 * recettes), dépenses par rubrique (99 ADMINISTRATION = honoraires, TVA, assurance loyers impayés, honoraires revenus fonciers ;
 * les autres rubriques = charges payées par le gérant : appels de fonds, dépenses diverses), solde de la période. Contrôle :
 * recettes − dépenses = solde imprimé, sinon la pièce est « à prouver ». Ne fait pas bouger d'argent (le virement est sur le
 * récapitulatif de tous les lots).
 * @param {string} texte @param {string} nom
 */
export function lireCrgBaltardLot(texte, nom) {
  const lignes = String(texte).split('\n');
  const periode = periodeDuNom(nom) || '';
  let zone = '', code = '', encaisse = null, honoraires = 0, charges = 0, net = null;
  for (const l of lignes) {
    if (/^\s*Recettes\s*$/.test(l)) { zone = 'recettes'; continue; }
    if (/^\s*Dépenses\s*$/.test(l)) { zone = 'depenses'; continue; }
    if (/Total sur la période/.test(l)) { zone = ''; continue; }
    const solde = /Soit à votre (crédit|débit) la somme de\s+(\d{1,3}(?:[ \u00a0.]\d{3})+[.,]\d{2}|\d+[.,]\d{2})\s*€/.exec(l);
    if (solde) { const v = montant(solde[2]); net = v == null ? null : (solde[1] === 'débit' ? -v : v); continue; }
    if (zone === 'recettes') { const st = /Sous-total sur la période\s+(\d{1,3}(?:[ \u00a0.]\d{3})+[.,]\d{2}|\d+[.,]\d{2})\s*€/.exec(l); if (st) encaisse = montant(st[1]); continue; }
    if (zone === 'depenses') {
      const c = /^(\d\d)\s+\S/.exec(l); if (c) { code = c[1]; continue; }
      const v = dernierMontant(l); if (v == null) continue;
      if (code === '99') honoraires += v; else charges += v;
    }
  }
  const doc = { piece: nom, periode, date: periode ? `${periode}-01` : '', mouvement: null, montants: { encaisse: encaisse || 0, honoraires, charges, net: net || 0 } };
  if (!periode || encaisse == null || net == null) return [{ ...doc, aProuver: 'lecture incomplète (période, recettes ou solde)' }];
  if (encaisse - honoraires - charges !== net) return [{ ...doc, aProuver: 'contrôle du compte rendu faux (recettes − dépenses ≠ solde imprimé)' }];
  return [doc];
}

/**
 * Récapitulatif mensuel Immo Baltard (tous les lots) : la somme due au propriétaire = le virement attendu en banque.
 * @param {string} texte @param {string} nom
 */
export function lireCrgBaltardRecap(texte, nom) {
  const t = String(texte);
  const periode = periodeDuNom(nom) || '';
  const fait = /Fait le\s*:\s*(\d\d\/\d\d\/\d{4})/.exec(t);
  const du = /Soit à vous devoir la somme de\s+(\d{1,3}(?:[ \u00a0.]\d{3})+[.,]\d{2}|\d+[.,]\d{2})\s*€/.exec(t);
  const doc = { piece: nom, periode, date: fait ? iso(fait[1]) : '', mouvement: du ? montant(du[1]) : null, montants: {} };
  if (!periode || !fait || !du) return [{ ...doc, aProuver: 'lecture incomplète (date ou somme due)' }];
  return [doc];
}

/**
 * Relevé de gérance mensuel Cabinet Poulet (un immeuble). Mise en page en colonnes « Détail | Recettes | Dépenses » : la
 * colonne d'un montant est celle dont la fin est la plus proche de la fin du montant (texte « pdftotext -layout »).
 * Lu : loyers (lignes « Total période »), charges payées par le gérant (dépenses de l'immeuble, hors taxes « payées par vos
 * soins » que le gérant écrit des deux côtés ; un « Total période » en colonne dépenses = loyer remboursé, en moins des loyers), acompte versé par le propriétaire (argent sorti de sa banque), versements du
 * gérant au propriétaire (argent entré), solde précédent et solde du compte. Contrôles au centime, sinon « à prouver » :
 * Σ recettes et Σ dépenses = « Total immeuble », recettes − dépenses = solde de l'immeuble, taxes « par vos soins » égales des
 * deux côtés, solde précédent + solde de l'immeuble − versements = solde du compte. Une ligne de recette d'un autre type
 * n'est jamais devinée : « à prouver ».
 * @param {string} texte @param {string} nom
 */
export function lireReleveGerancePoulet(texte, nom) {
  const lignes = String(texte).replace(/\r/g, '').split('\n');
  const periode = periodeDuNom(nom) || '';
  const RE = /(?<![\d,])\d{1,3}(?: \d{3})*,\d{2}(?!\d)/g;
  /** @type {number[]} */ let fins = [];
  let zone = '', loyers = 0, rembourse = 0, charges = 0, acompte = 0, soinsR = 0, soinsD = 0, autres = 0, nbLignes = 0;
  /** @type {number|null} */ let totR = null, totD = null, soldeImm = null, prec = null, immRecap = null, soldeFin = null;
  /** @type {any[]} */ const mouvements = [];
  /** @type {string[]} */ const fautes = [];
  const datePiece = /^\s*Le (\d\d\/\d\d\/\d{4})\s*$/m.exec(String(texte));
  const per = /Période du \d\d\/(\d\d)\/(\d{4}) au/.exec(String(texte));
  /** montants de la ligne : { v, col } (col 0 détail, 1 recettes, 2 dépenses) */
  const lus = (/** @type {string} */ l) => [...l.matchAll(RE)].filter((m) => fins.length && /** @type {number} */ (m.index) + m[0].length > fins[0] - 14)
    .map((m) => { const fin = /** @type {number} */ (m.index) + m[0].length; const d = fins.map((f) => Math.abs(f - fin)); return { v: /** @type {number} */ (montant(m[0])), col: d.indexOf(Math.min(...d)) }; });
  const signe = (/** @type {{ v: number, col: number }|undefined} */ x) => (x ? (x.col === 2 ? -x.v : x.v) : null);
  for (const l of lignes) {
    const h = /Détail\s+Recettes\s+Dépenses\s*$/.exec(l);
    if (h) { fins = ['Détail', 'Recettes', 'Dépenses'].map((w) => l.lastIndexOf(w) + w.length); zone = /RECAPITULATIF DU COMPTE/.test(l) ? 'recap' : /IMMEUBLE/.test(l) ? 'immeuble' : zone; continue; }
    if (/Solde (débiteur|créditeur)\s*:/.test(l)) continue; // en-tête du locataire, hors compte
    const m = lus(l);
    if (zone === 'immeuble' && /Total\s+immeuble/.test(l)) {
      totR = m.find((x) => x.col === 1)?.v ?? 0; totD = m.find((x) => x.col === 2)?.v ?? 0;
      if (!m.length) { soldeImm = 0; zone = 'apres'; } // mois sans mouvement : total vide, pas de ligne « Solde »
      continue;
    }
    if (!m.length || !zone) continue;
    const date = /^\s*(\d\d\/\d\d\/\d{4})\s/.exec(l);
    if (zone === 'immeuble') {
      if (/^\s*Solde\s+\d/.test(l)) { soldeImm = signe(m[m.length - 1]); zone = 'apres'; continue; }
      const x = m[m.length - 1]; nbLignes++;
      if (x.col === 0) continue; // détail d'un total de période
      if (/Total période/.test(l)) { if (x.col === 1) loyers += x.v; else { loyers -= x.v; rembourse += x.v; } continue; } // en dépenses = loyer remboursé
      if (/par vos soins/i.test(l)) { if (x.col === 1) soinsR += x.v; else soinsD += x.v; continue; }
      if (x.col === 2) { charges += x.v; continue; }
      if (date && /acompte/i.test(l)) { acompte += x.v; mouvements.push({ date: iso(date[1]), v: x.v, sens: 'debit' }); continue; }
      autres += x.v; fautes.push('recette non classée');
      continue;
    }
    if (zone === 'recap') {
      if (/Solde précédent/.test(l)) { prec = signe(m[m.length - 1]); continue; }
      if (/IMMEUBLE/.test(l)) { immRecap = signe(m[m.length - 1]); continue; }
      if (/Total du compte/.test(l)) continue;
      if (/^\s*Solde\b/.test(l)) { soldeFin = signe(m[m.length - 1]); continue; }
      if (date) { const x = m[m.length - 1]; if (x.col === 2) mouvements.push({ date: iso(date[1]), v: x.v, sens: 'credit' }); else fautes.push('mouvement du récapitulatif hors colonne dépenses'); continue; }
      fautes.push('ligne du récapitulatif non classée');
    }
  }
  const versements = mouvements.filter((x) => x.sens === 'credit').reduce((s, x) => s + x.v, 0);
  if (!periode || !per || `${per[2]}-${per[1]}` !== periode) fautes.push('période');
  if (!datePiece) fautes.push('date du relevé');
  if (totR == null || soldeImm == null || prec == null || soldeFin == null) fautes.push('lecture incomplète (total, solde de l\'immeuble ou solde du compte)');
  else {
    if (loyers + rembourse + acompte + soinsR + autres !== totR || charges + rembourse + soinsD !== totD) fautes.push('Σ lignes ≠ total immeuble');
    if (totR - /** @type {number} */ (totD) !== soldeImm || (immRecap != null && immRecap !== soldeImm)) fautes.push('recettes − dépenses ≠ solde de l\'immeuble');
    if (soinsR !== soinsD) fautes.push('taxes « par vos soins » inégales');
    if (prec + soldeImm - versements !== soldeFin) fautes.push('solde précédent + immeuble − versements ≠ solde du compte');
  }
  const date = datePiece ? iso(datePiece[1]) : '';
  const base = { piece: nom, periode, date, mouvement: null, montants: { loyers, charges, net: loyers - charges }, soldePrecedent: prec, solde: soldeFin };
  if (fautes.length) return [{ ...base, aProuver: [...new Set(fautes)].join(', ') }];
  return [base, ...mouvements.map((x) => ({ piece: nom, periode, date: x.date, mouvement: x.v, sens: x.sens, montants: {} }))];
}

/**
 * Facture mensuelle de commission Booking.com (une par hébergement). Lu : période (dates de DÉPART des séjours, imprimée sur
 * la facture ; le nom du fichier porte le mois d'émission), date, « Ventes de nuitées », « Montant total dû » (commission +
 * coûts de transaction). La facture est retenue sur les versements : elle ne fait pas bouger d'argent seule.
 * @param {string} texte @param {string} nom
 */
export function lireFactureBooking(texte, nom) {
  const t = String(texte);
  const per = /Période\s*:\s*\d\d\/(\d\d)\/(\d{4})\s*-\s*\d\d\/\d\d\/\d{4}/.exec(t);
  const date = /^\s*Date\s*:\s*(\d\d\/\d\d\/\d{4})\s*$/m.exec(t);
  const ventes = /Réservations\s+EUR\s+(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})\s+EUR/.exec(t);
  const du = /Montant total dû\s+EUR\s+(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})/.exec(t);
  const doc = { piece: nom, periode: per ? `${per[2]}-${per[1]}` : '', date: date ? iso(date[1]) : '', mouvement: null,
    montants: { ventes: ventes ? montant(ventes[1]) || 0 : 0, commission: du ? montant(du[1]) || 0 : 0 } };
  const manque = [!per && 'période', !date && 'date', !ventes && 'ventes de nuitées', !du && 'montant total dû'].filter(Boolean);
  return [manque.length ? { ...doc, aProuver: `lecture incomplète (${manque.join(', ')})` } : doc];
}

/**
 * Facture annuelle de la Conciergerie arlésienne. Lu : date (« ARLES LE jj/mm/aaaa »), total TTC (facture payable par le
 * propriétaire), « montant total perçu sur l'année » (loyers encaissés selon la conciergerie, sans détail).
 * @param {string} texte @param {string} nom
 */
export function lireFactureConciergerieArles(texte, nom) {
  const t = String(texte);
  const date = /^\s*[A-ZÉÈ' -]+ LE (\d\d\/\d\d\/\d{4})\s*$/m.exec(t); // ligne « VILLE LE jj/mm/aaaa » (pas une échéance)
  const ttc = /TOTAL TTC\s+(\d{1,3}(?:[ \u00a0]\d{3})*,\d{2})/.exec(t);
  const percu = /montant total perçu sur l.année\s*:\s*(\d{1,3}(?:[ \u00a0.]\d{3})*,\d{2}|\d+,\d{2})\s*€/i.exec(t);
  const d = date ? iso(date[1]) : '';
  const doc = { piece: nom, periode: d.slice(0, 7), date: d, mouvement: ttc ? montant(ttc[1]) : null, montants: { ttc: ttc ? montant(ttc[1]) || 0 : 0, percu: percu ? montant(percu[1]) || 0 : 0 } };
  const manque = [!date && 'date', !ttc && 'total TTC', !percu && 'montant perçu'].filter(Boolean);
  return [manque.length ? { ...doc, aProuver: `lecture incomplète (${manque.join(', ')})` } : doc];
}

/** lignes d'un CSV (séparateur donné, guillemets doubles) → objets par en-tête */
export function lireCsv(/** @type {string} */ texte, sep = ',') {
  const t = String(texte).replace(/^\uFEFF/, '').replace(/\r/g, '');
  /** @type {string[][]} */ const lignes = []; let cel = '', ligne = /** @type {string[]} */ ([]), q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"' && t[i + 1] === '"') { cel += '"'; i++; } else if (c === '"') q = false; else cel += c; continue; }
    if (c === '"') q = true; else if (c === sep) { ligne.push(cel); cel = ''; } else if (c === '\n') { ligne.push(cel); lignes.push(ligne); ligne = []; cel = ''; } else cel += c;
  }
  if (cel || ligne.length) { ligne.push(cel); lignes.push(ligne); }
  const [h = [], ...corps] = lignes.filter((l) => l.some((x) => x.trim()));
  return corps.map((l) => Object.fromEntries(h.map((k, i) => [k.trim(), (l[i] ?? '').trim()])));
}

const MOIS_LONGS = { janvier: 1, février: 2, fevrier: 2, mars: 3, avril: 4, mai: 5, juin: 6, juillet: 7, août: 8, aout: 8, septembre: 9, octobre: 10, novembre: 11, décembre: 12, decembre: 12 };
/** « 2 août 2025 » → AAAA-MM-JJ ; null si illisible */
export const dateLongue = (/** @type {string} */ s) => { const m = /^(\d{1,2})\s+([a-zéû]+)\s+(\d{4})$/i.exec(String(s).trim()); const mo = m && /** @type {Record<string, number>} */ (MOIS_LONGS)[m[2].toLowerCase()]; return m && mo ? `${m[3]}-${String(mo).padStart(2, '0')}-${m[1].padStart(2, '0')}` : null; };
/** « 12/03/2026 » au format américain de l'export Airbnb (mois/jour/année) → AAAA-MM-JJ */
export const dateUs = (/** @type {string} */ s) => {
  const m = /^(\d\d)\/(\d\d)\/(\d{4})$/.exec(String(s).trim());
  if (!m || +m[1] < 1 || +m[1] > 12 || +m[2] < 1 || +m[2] > 31) return null; // mois > 12 = export en jour/mois : illisible, jamais inversé
  return `${m[3]}-${m[1]}-${m[2]}`;
};

/**
 * Export « Revenus » Abritel (CSV « ; », une ligne par réservation, plusieurs propriétés). Chaque date de paiement d'une
 * propriété = UN virement attendu (somme des « Montant du paiement ») : vu sur 2025 (paiement du 02/08/2025 de 3 lignes
 * = un seul crédit en banque) ; si Abritel versait séparément, le virement ne se relierait pas et sortirait en écart. Montants par bien (source.proprietes : n° → bien) :
 * « brut:<bien> » et « frais:<bien> » (déductions), rattachés au mois du paiement (régularisation d'un séjour ancien comptée
 * l'année où elle est payée, comme le cabinet en 2025). Propriété inconnue : « à prouver ».
 * @param {string} texte @param {string} nom @param {{ proprietes?: Record<string, string> }} [source]
 */
export function lireRevenusAbritel(texte, nom, source = {}) {
  const lignes = lireCsv(texte, ';');
  /** @type {Map<string, any>} */ const parPaiement = new Map();
  /** @type {any[]} */ const docs = [];
  for (const l of lignes) {
    const bien = source.proprietes?.[l['N° de propriété']];
    const date = dateLongue(l['Date de paiement']);
    const brut = montant(l['Montant brut de la réservation']), ded = montant(l['Déductions']), paye = montant(l['Montant du paiement']);
    if (!bien || !date || brut == null || ded == null || paye == null || brut - ded !== paye) {
      docs.push({ piece: nom, periode: date ? date.slice(0, 7) : '', date: date || '', mouvement: null, montants: {}, aProuver: !bien ? 'propriété inconnue' : 'ligne illisible ou brut − déductions ≠ paiement' });
      continue;
    }
    const cle = `${bien}|${date}`;
    const d = parPaiement.get(cle) || { piece: nom, periode: date.slice(0, 7), date, mouvement: 0, montants: { [`brut:${bien}`]: 0, [`frais:${bien}`]: 0 } };
    d.mouvement += paye; d.montants[`brut:${bien}`] += brut; d.montants[`frais:${bien}`] += ded;
    parPaiement.set(cle, d);
  }
  return [...docs, ...parPaiement.values()];
}

/**
 * Export Airbnb « Montant payé » (CSV, une ligne « Payout » suivie de ses réservations, dates mois/jour/année). Chaque
 * Payout = UN virement attendu. Montants par bien (source.annonces : bien → motif du titre de l'annonce) : « brut:<bien> »
 * (revenus bruts) et « frais:<bien> » (frais de service), rattachés au mois de la date de fin du séjour. Ligne d'annonce
 * inconnue ou Payout sans ligne : « à prouver ».
 * @param {string} texte @param {string} nom @param {{ annonces?: Record<string, string> }} [source]
 */
export function lireMontantPayeAirbnb(texte, nom, source = {}) {
  const lignes = lireCsv(texte, ',');
  const bienDe = (/** @type {string} */ titre) => Object.entries(source.annonces || {}).find(([, re]) => new RegExp(re, 'i').test(titre))?.[0];
  /** @type {any[]} */ const docs = [];
  /** @type {any} */ let payout = null;
  const fermer = () => { if (payout && !payout.biens.size) docs.push({ ...payout.doc, aProuver: 'versement sans réservation' }); else if (payout) docs.push(payout.doc); payout = null; };
  for (const l of lignes) {
    if (l.Type === 'Payout') {
      fermer();
      const date = dateUs(l.Date), v = montant(l['Versé']);
      payout = { biens: new Set(), doc: { piece: nom, periode: date ? date.slice(0, 7) : '', date: date || '', mouvement: v, montants: {} } };
      if (!date || v == null) { docs.push({ ...payout.doc, aProuver: 'versement illisible' }); payout = null; }
      continue;
    }
    const bien = bienDe(l.Logement || '');
    const fin = dateUs(l['Date de fin']) || dateUs(l.Date);
    const brut = montant(l['Revenus bruts']), frais = l['Frais de service'] ? montant(l['Frais de service']) : 0;
    if (!bien || !fin || brut == null || frais == null) { docs.push({ piece: nom, periode: fin ? fin.slice(0, 7) : '', date: fin || '', mouvement: null, montants: {}, aProuver: !bien ? 'annonce inconnue' : 'ligne illisible' }); continue; }
    if (payout) payout.biens.add(bien);
    docs.push({ piece: nom, periode: fin.slice(0, 7), date: fin, mouvement: null, montants: { [`brut:${bien}`]: brut, [`frais:${bien}`]: frais } });
  }
  fermer();
  return docs;
}

/** lecteurs par identifiant (config/intermediaires.json › sources[].lecteur) */
export const LECTEURS = /** @type {Record<string, (texte: string, nom: string, source?: any) => any[]>} */ ({
  'cleerz-facture': lireFactureCleerz,
  'baltard-crg-lot': lireCrgBaltardLot,
  'baltard-crg-recap': lireCrgBaltardRecap,
  'poulet-releve-gerance': lireReleveGerancePoulet,
  'booking-facture': lireFactureBooking,
  'conciergerie-arles-facture': lireFactureConciergerieArles,
  'abritel-revenus': lireRevenusAbritel,
  'airbnb-montant-paye': lireMontantPayeAirbnb
});
