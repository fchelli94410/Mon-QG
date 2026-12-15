// Contrôles automatiques de l'outil LMNP (03/12/2026). Fonctions PURES, tout en centimes entiers, tolérance zéro.
// Chaque contrôle renvoie des constats { code, bien, document, periode, montant, detail } compatibles avec le registre des points réglés.
import { traitementDe, dateRegistre, isoRegistre, dureeAmortissement, dotationAchat } from './_lmnp_calculs.js';
import { LMNP, CABINET } from './_config.js';
// 04/12 (audit 2, M2) : date du registre ramenée à « AAAA-MM-JJ » / « AAAA-MM » (les cellules date Excel arrivent en nombre de série)
const dateIso = (v) => { const d = dateRegistre(v); return d && !d.vide ? isoRegistre(d) : String(v ?? ''); };
// 04/12 (audit 2, M1) : même lecture que le moteur : traitement sans majuscules ni accents, Déductible vide = TTC
const estCharge = (c) => traitementDe(c.Traitement) === 'Charge';
const deductible = (c) => (c['Déductible'] === '' || c['Déductible'] == null ? versCentimes(c['Montant TTC']) : versCentimes(c['Déductible']));
// 04/12 (audit 2, G3) : colonne « Montant AAAA » de l'année, ou « Montant » sans année ; jamais celle d'une autre année
const colonneAn = (a, an) => Object.keys(a).find((x) => an && norm(x) === `montant ${an}`) || Object.keys(a).find((x) => norm(x) === 'montant');
const norm = (v) => String(v == null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Conversion indépendante de celle du moteur (second regard) : « 1 234,56 », « 1234.56 », nombre, « 12 € ».
export function versCentimes(v) {
  if (v === null || v === undefined || v === '') return null;
  // 04/12 (audit B7) : un nombre passe par le même chemin que le texte (1.005 et « 1.005 » donnent tous deux 101 c ;
  // Math.round(1.005 * 100) donnait 100 à cause de la virgule flottante). Écriture « 1e-7 » : ramenée à 3 décimales.
  // Texte « 1.234,56 » (points des milliers + virgule) : points retirés avant lecture.
  if (typeof v === 'number') { if (!Number.isFinite(v)) return null; const t = String(v); v = /e/i.test(t) ? v.toFixed(3) : t; }
  if (/^-?\d{1,3}(\.\d{3})+,\d+$/.test(String(v).trim())) v = String(v).replace(/\./g, '');
  const s = String(v).replace(/[\s €]/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const neg = s.startsWith('-'); const [e, d = ''] = s.replace('-', '').split('.');
  const c = Number(e) * 100 + Number((d + '00').slice(0, 2)) + (Number((d + '000')[2] || 0) >= 5 ? 1 : 0);
  return neg ? -c : c;
}

// Second moteur : recalcule recettes et charges directement sur les lignes du registre et compare au moteur principal.
// 04/12 (audit LMNP-M6/H6/B1) : compte les lignes par traitement (une valeur hors liste est signalée, jamais écartée en silence),
// « Compté » et « Traitement » comparés sans majuscules ni accents, Déductible vide = TTC ; recalcule aussi la somme de l'onglet Amortissements.
const TRAITEMENTS_CONNUS = new Set(['charge', 'a amortir', 'perso', 'exclu', 'a venir', 'manquant']);
export function deuxiemeMoteur({ charges = [], recettes = [], amortissements = [], an = null }, principal) {
  let R = 0, C = 0, Aonglet = 0; const illisibles = []; const parTraitement = {};
  recettes.forEach((r, i) => {
    const m = versCentimes(r.Montant); if (m === null) { illisibles.push(`Recettes ligne ${i + 2}`); return; }
    const k = norm(r['Compté']); if (k !== 'oui' && k !== 'non') { illisibles.push(`Recettes ligne ${i + 2} : « Compté » inconnu « ${r['Compté'] ?? ''} »`); return; }
    if (k === 'oui') R += m;
  });
  charges.forEach((c, i) => {
    const vide = c['Déductible'] === '' || c['Déductible'] == null;
    const d = vide ? versCentimes(c['Montant TTC']) : versCentimes(c['Déductible']); if (d === null) { illisibles.push(`Charges ligne ${i + 2}`); return; }
    const t = norm(c.Traitement).replace(/^a amortir\s*\(.*\)$/, 'a amortir');
    parTraitement[t || '(vide)'] = (parTraitement[t || '(vide)'] || 0) + 1;
    if (!TRAITEMENTS_CONNUS.has(t)) { illisibles.push(`Charges ligne ${i + 2} : traitement inconnu « ${c.Traitement ?? ''} »`); return; }
    if (t === 'charge') C += d;
  });
  amortissements.forEach((a) => { const k = colonneAn(a, an); const m = k ? versCentimes(a[k]) : null; if (m !== null) Aonglet += m; });
  const constats = illisibles.map((x) => ({ code: 'ligne_registre_illisible', detail: x }));
  const t = (principal && principal.total) || {};
  const ef = (principal && principal.cloture && principal.cloture.effet) || { recettes: 0, charges: 0 }; // D235 : écritures de fin d'année (api/_lmnp_cloture.js) en plus des lignes du registre
  R += ef.recettes; C += ef.charges;
  if (t.recettes !== R) constats.push({ code: 'ecart_second_moteur', detail: `recettes : moteur ${t.recettes} c, second moteur ${R} c (écart ${t.recettes - R} c)` });
  if (t.charges !== C) constats.push({ code: 'ecart_second_moteur', detail: `charges : moteur ${t.charges} c, second moteur ${C} c (écart ${t.charges - C} c)` });
  // amortissements : total du moteur = onglet Amortissements + dotations des achats de l'année
  const dotAchats = ((principal && principal.acquisitions) || []).reduce((s, x) => s + (x.dotation || 0), 0);
  if (principal && principal.acquisitions && Number.isInteger(t.amort) && t.amort !== Aonglet + dotAchats) constats.push({ code: 'ecart_second_moteur', detail: `amortissements : moteur ${t.amort} c, onglet + achats ${Aonglet + dotAchats} c (écart ${t.amort - Aonglet - dotAchats} c)` });
  return { recettes: R, charges: C, amortissements: Aonglet + dotAchats, parTraitement, constats };
}

// Doublons possibles : même bien + fournisseur + montant TTC, à moins de 5 jours ; ignoré si la remarque dit déjà « compté / doublon écarté ».
// 04/12 (audit LMNP-M5) : une date au mois seulement (« 2026-10 ») : même mois = doublon possible
export function doublonsCharges(charges = []) {
  const jours = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(d)) || /^(\d\d)\/(\d\d)\/(\d{4})/.exec(String(d)); if (!m) return null; return m[1].length === 4 ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : Date.UTC(+m[3], +m[2] - 1, +m[1]) / 864e5; };
  const moisDe = (d) => { const m = /^(\d{4})-(\d\d)(?!\d)/.exec(String(d)) || /^\d\d\/(\d\d)\/(\d{4})/.exec(String(d)); return m ? (m[1].length === 4 ? `${m[1]}-${m[2]}` : `${m[2]}-${m[1]}`) : null; };
  const lignes = charges.map((c, i) => ({ i, bien: norm(c.Bien), f: norm(c.Fournisseur), m: versCentimes(c['Montant TTC']), j: jours(dateIso(c.Date)), mo: moisDe(dateIso(c.Date)), c })).filter((x) => x.m !== null && x.m !== 0 && x.f);
  const constats = [];
  for (let a = 0; a < lignes.length; a++) for (let b = a + 1; b < lignes.length; b++) {
    const x = lignes[a], y = lignes[b];
    if (x.bien !== y.bien || x.f !== y.f || x.m !== y.m) continue;
    if (x.j !== null && y.j !== null ? Math.abs(x.j - y.j) > 5 : (!x.mo || x.mo !== y.mo)) continue;
    if (/d[ée]j[àa] compt|doublon [ée]cart|non compt|pas un doublon|2 paiements|deux paiements/i.test(`${x.c.Remarque || ''} ${y.c.Remarque || ''}`)) continue;
    constats.push({ code: 'doublon_possible', bien: x.c.Bien, document: x.c.Fournisseur, periode: dateIso(x.c.Date).slice(0, 7), montant: /** @type {number} */ (x.m) / 100, detail: `lignes ${x.i + 2} et ${y.i + 2} : même fournisseur, même montant, à moins de 5 jours` });
  }
  return constats;
}

// Facture non parvenue / provision de l'année N-1 : ne jamais la déduire une seconde fois l'année N.
// provisions : [{ fournisseur, montant, compte }] lues dans les comptes 408 / 4081 du grand livre N-1.
const LIBELLE_GENERIQUE = /^$|factures? non parvenues?|^fnp\b|charges? a payer|fournisseurs?$|provisions?|divers/;
export function provisionsRededuites(provisions = [], charges = []) {
  const constats = [];
  for (const p of provisions) {
    const pm = versCentimes(p.montant); if (!pm) continue;
    const f = norm(p.fournisseur);
    const memes = !f ? [] : charges.filter((c) => estCharge(c) && (norm(c.Fournisseur).includes(f) || f.includes(norm(c.Fournisseur)) && norm(c.Fournisseur)));
    // 04/12 : une extourne (ligne négative du même montant, comme Fideliance au 01/01) annule la provision : rien n'est redéduit
    if (memes.some((c) => deductible(c) === -pm)) continue;
    // 04/12 (audit B6) : plus de « somme des lignes > provision » (12 factures mensuelles dépassent toujours une provision :
    // fausse alerte). Retenu : (1) une ligne du montant exact de la provision, datée de janvier, ou seule ligne à ce montant
    // dans l'année (pas une facture mensuelle qui revient) ; (2) plusieurs lignes du fournisseur dont la somme est exactement
    // la provision (cas Fideliance 5 × 206,40 = 1 032 €). Provision au libellé générique (« Factures non parvenues »,
    // aucun fournisseur reconnu) : comparée par montant exact et date de janvier, sur toutes les charges.
    const generique = !memes.length && LIBELLE_GENERIQUE.test(f);
    const lignes = generique ? charges.filter(estCharge) : memes;
    if (generique && lignes.some((c) => deductible(c) === -pm)) continue;
    const egales = lignes.filter((c) => deductible(c) === pm);
    const enJanvier = egales.find((c) => /^\d{4}-01/.test(dateIso(c.Date)));
    const vise = enJanvier || (!generique && egales.length === 1 ? egales[0] : null);
    const somme = memes.reduce((s, c) => s + (deductible(c) || 0), 0);
    if (vise) {
      constats.push({ code: 'provision_rededuite', bien: vise.Bien, document: p.fournisseur, periode: dateIso(vise.Date).slice(0, 4), montant: pm / 100, detail: `provision N-1 de ${pm / 100} € (compte ${p.compte || '408'}) : charge du même montant le ${dateIso(vise.Date)} (${vise.Fournisseur || 'fournisseur ?'}). À confirmer contre le grand livre avant toute déduction.` });
    } else if (memes.length > 1 && somme === pm) {
      constats.push({ code: 'provision_rededuite', bien: memes[0].Bien, document: p.fournisseur, periode: dateIso(memes[0].Date).slice(0, 4), montant: pm / 100, detail: `provision N-1 de ${pm / 100} € (compte ${p.compte || '408'}) : ${memes.length} ligne(s) de charges de l'année pour ${somme / 100} € déductibles, soit exactement la provision. À confirmer contre le grand livre avant toute déduction.` });
    }
  }
  return constats;
}

// Le relevé bancaire fait foi (décision de Franck du 03/12). Écart toujours tracé.
export function retenirMontant({ releve, facture }) {
  const r = versCentimes(releve), f = versCentimes(facture);
  if (r === null) return { montant: f, source: 'facture', ecart: null, trace: 'pas de relevé : facture retenue, à confirmer au prochain relevé' };
  if (f === null) return { montant: r, source: 'releve', ecart: null, trace: 'relevé retenu (pas de facture)' };
  return { montant: r, source: 'releve', ecart: r - f, trace: r === f ? 'relevé = facture' : `relevé retenu : ${r} c, facture ${f} c (écart ${r - f} c)` };
}

// Quote-part avec arrondi tracé : taux en centièmes de pour cent (2794 = 27,94 %). Arrondi à l'unité la plus proche, le reste est gardé.
export function quotePart(montantCentimes, tauxCentiemes) {
  const exact = montantCentimes * tauxCentiemes;               // en 1/10 000 de centime
  const part = Math.round(exact / 10000);
  return { part, arrondi: exact - part * 10000 };               // arrondi > 0 : arrondi vers le bas
}
export function quotePartLignes(lignesCentimes, tauxCentiemes) {
  const details = lignesCentimes.map((m) => ({ montant: m, ...quotePart(m, tauxCentiemes) }));
  const somme = details.reduce((s, x) => s + x.part, 0);
  const global = quotePart(lignesCentimes.reduce((s, m) => s + m, 0), tauxCentiemes).part;
  return { details, somme, global, ecartArrondi: somme - global };
}

// Recette comptée sur deux biens : même source + même mois + même montant, lignes « Compté = Oui » sur des biens différents (cas T1 Paix, 23 787 €).
export function recetteDeuxBiens(recettes = []) {
  const lignes = recettes.map((r, i) => ({ i, bien: norm(r.Bien), s: norm(r.Source), p: dateIso(r.Date).slice(0, 7), m: versCentimes(r.Montant), r }))
    .filter((x) => x.m && x.s && String(x.r['Compté'] || '').trim().toLowerCase() === 'oui');
  const constats = [];
  for (let a = 0; a < lignes.length; a++) for (let b = a + 1; b < lignes.length; b++) {
    const x = lignes[a], y = lignes[b];
    if (x.bien === y.bien || x.s !== y.s || x.p !== y.p || Math.abs(/** @type {number} */ (x.m) - /** @type {number} */ (y.m)) > 1) continue; // 06/12 (L10, RL21 ; relecture) : montant au centime près
    if (/pas un doublon|deux biens distincts|2 s[ée]jours/i.test(`${x.r.Remarque || ''} ${y.r.Remarque || ''}`)) continue;
    constats.push({ code: 'recette_deux_biens', bien: x.r.Bien, document: x.r.Source, periode: x.p, montant: /** @type {number} */ (x.m) / 100, detail: `lignes ${x.i + 2} et ${y.i + 2} : même recette (${/** @type {number} */ (x.m) / 100} €, ${x.r.Source}, ${x.p}) comptée pour ${x.r.Bien} et ${y.r.Bien}` });
  }
  return constats;
}

// Même objet amorti deux fois (L9, RL21 ; incident chauffe-eau du Havre, 26/11) : trois cas, chacun « à vérifier ».
// (1) onglet Amortissements : même bien + composant proche + même montant à 1 € près sur deux lignes ;
// (2) achat « À amortir » de l'année (pas « déjà compté ») dont l'objet nomme un composant précis déjà amorti dans l'onglet
//     pour le même bien (cas réel : chauffe-eau du Havre dans la plaquette Fideliance ET dans les achats du registre) ;
// (3) même bien, objet proche, même montant à 1 € près : une ligne « Charge » et une ligne « À amortir » (déduit ET amorti),
//     ou deux lignes « À amortir ».
// Une remarque « pas un doublon » / « distincts » écarte le cas. 04/12 (audit 2, F2/G3) : onglet null (illisible) = rien à
// comparer ; colonne de l'année (an) ou « Montant » sans année seulement.
// Relecture du 06/12 : noms des biens (villes) et du cabinet ignorés ; « déjà compté » éteint aussi le cas 3 ; cas 2 seulement si
// la dotation annuelle de l'achat (montant ÷ durée) est proche de celle du composant (à 10 % ou 1 € près) : une pièce remplacée
// d'un composant (petit montant) n'est pas le composant.
const MOTS_GENERIQUES = new Set([...((/** @type {any} */ (LMNP).biens || []).flatMap((b) => [b.nom, b.nomCourt]).join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/)), ...CABINET.nom.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/), 'plaquette', 'devis', 'facture', 'bati', 'batiment', 'appartement', 'maison', 'studio', 'construction', 'constructions', 'agencement', 'agencements', 'mobilier', 'meubles', 'equipement', 'equipements', 'total', 'estimation', 'travaux', 'divers', 'achat', 'achats', 'part', 'louee', 'avec', 'pour', 'dont', 'entretien', 'petits', 'amortir']);
const motsForts = (t) => norm(t).replace(/[^a-z0-9 ]/g, ' ').split(' ').filter((w) => w.length >= 4 && !MOTS_GENERIQUES.has(w) && !/^\d+$/.test(w));
const proches = (a, b) => { const x = motsForts(a), y = new Set(motsForts(b)); return x.some((w) => y.has(w)); };
const ecarte = (...r) => /pas un doublon|distincts/i.test(r.map((x) => String(x || '')).join(' '));
export function doubleAmortissement(amortissements = [], an = null, charges = []) {
  const constats = [];
  const lignesA = [];
  (amortissements || []).forEach((a, i) => {
    const cle = an ? colonneAn(a, an) : Object.keys(a).find((k) => /^montant\b/i.test(String(k).trim()) && !/brut|origine|acquisition|valeur|cumul|total/i.test(k)); const m = cle ? versCentimes(a[cle]) : null; if (!m) return;
    lignesA.push({ i, bien: norm(a.Bien), comp: String(a.Composant || ''), m, a });
  });
  for (let p = 0; p < lignesA.length; p++) for (let q = p + 1; q < lignesA.length; q++) {
    const x = lignesA[p], y = lignesA[q];
    if (x.bien !== y.bien || Math.abs(x.m - y.m) > 100) continue;
    if (norm(x.comp) !== norm(y.comp) && !proches(x.comp, y.comp)) continue;
    if (ecarte(x.a.Remarque, y.a.Remarque)) continue;
    constats.push({ code: 'double_amortissement', bien: y.a.Bien, document: y.a.Composant, montant: y.m / 100, detail: `lignes ${x.i + 2} et ${y.i + 2} : ${y.a.Composant} (${y.a.Bien}) amorti deux fois pour ${y.m / 100} €` });
  }
  const lignesC = (charges || []).map((c, i) => ({ i, c, t: traitementDe(c.Traitement), bien: norm(c.Bien), m: versCentimes(c['Montant TTC']), objet: String(c.Objet || '') }))
    .filter((x) => (x.t === 'À amortir' || x.t === 'Charge') && x.m && x.m > 0 && !ecarte(x.c.Remarque) && !/d[ée]j[àa] compt/i.test(String(x.c.Remarque || '')));
  // 2e relecture (06/12) : le composant de l'année peut être au prorata (achat en cours d'année, même calcul que le moteur) ou
  // sur une autre durée : proche si, pour une durée de 3 à 50 ans (ou celle de l'achat), il est entre la dotation au prorata et
  // l'année pleine (à 1 € près). Une pièce remplacée (petit montant) reste sous l'année pleine sur 3 ans : pas d'alerte.
  const dotProche = (x, a) => {
    const d0 = dureeAmortissement(x.c.Remarque, x.c['Durée'], x.c.Traitement), dt = dateRegistre(x.c.Date), anAchat = an || (dt && !dt.vide ? dt.an : null);
    return [d0, ...Array.from({ length: 48 }, (_, k) => k + 3)].some((d) => {
      const plein = /** @type {number} */ (x.m) / d, p = anAchat ? dotationAchat(x.m, x.c.Date, '', anAchat, d) : { dotation: 0, erreur: 'an' };
      return a.m <= plein + 100 && a.m >= (p.erreur ? 0 : p.dotation) - 100;
    });
  };
  for (const x of lignesC) {
    if (x.t !== 'À amortir') continue;
    const a = lignesA.find((l) => l.bien === x.bien && motsForts(l.comp).length && proches(l.comp, x.objet) && !ecarte(l.a.Remarque) && dotProche(x, l));
    if (a) constats.push({ code: 'double_amortissement', bien: x.c.Bien, document: a.a.Composant, montant: /** @type {number} */ (x.m) / 100, detail: `Charges ligne ${x.i + 2} (« ${x.objet} », à amortir) et Amortissements ligne ${a.i + 2} (« ${a.comp} ») : le même objet est déjà amorti dans l'onglet ; marquer la ligne « déjà compté » s'il s'agit du même achat` });
  }
  for (let p = 0; p < lignesC.length; p++) for (let q = p + 1; q < lignesC.length; q++) {
    const x = lignesC[p], y = lignesC[q];
    if (x.t === 'Charge' && y.t === 'Charge') continue; // deux charges : contrôle des doublons de charges
    if (x.bien !== y.bien || Math.abs(/** @type {number} */ (x.m) - /** @type {number} */ (y.m)) > 100 || !proches(x.objet, y.objet)) continue;
    constats.push({ code: 'double_amortissement', bien: y.c.Bien, document: y.objet, montant: /** @type {number} */ (y.m) / 100, detail: `Charges lignes ${x.i + 2} et ${y.i + 2} : « ${y.objet} » (${y.c.Bien}) ${x.t === y.t ? 'à amortir deux fois' : 'déduit en charge ET amorti'} pour ${/** @type {number} */ (y.m) / 100} €` });
  }
  return constats;
}

// Fonds de travaux de copropriété (L12, RL22) : jamais en charge (avance gardée par le syndic, déductible seulement quand les
// travaux sont faits). Signale une ligne « Charge » positive qui le contient, sauf si l'objet ou la remarque dit qu'il est retiré.
// Relecture du 06/12 : « fond de travaux », « ALUR », « art. 14-2 » reconnus ; « non inclus » compris ; « appel de fonds travaux »
// (travaux votés) a son propre message ; un appel d'un syndic qui contient le fonds fait signaler les autres appels du même
// syndic et du même bien (« fonds_travaux_probable »).
// 2e relecture : « art. 14-2 » seulement à côté de « copropriété », « fonds » ou « ALUR » ; exclusion collée à « fonds (de) travaux »
// (« hors fonds travaux », « fonds travaux non inclus », « fonds travaux 31,40 retiré »), jamais « hors taxes » ailleurs sur la ligne.
const FONDS_TRAVAUX = /fonds? (de |des |pour )?travaux|\balur\b|cotisation (au |du )?fonds/i;
const ART_14_2 = (t) => /art(icle|\.)?\s*14-2\b/i.test(t) && /copropri|\bfonds?\b|\balur\b/i.test(t);
const APPEL_TRAVAUX = /appels? de fonds (de |des |pour )?travaux/i;
const FONDS_RETIRE = /\b(hors|sans|exclu(?:ant)?|moins)\s+(le |du )?fonds? (de |des )?travaux|fonds? (de |des )?travaux( [\d\s.,]+ ?€?)? ?(d[ée]j[àa] )?(retir[ée]e?s?|d[ée]duits? du montant|exclue?s?|non inclus|non compris)(?![a-zà-ÿ])/i;
export function fondsTravauxEnCharge(charges = []) {
  const constats = [], vus = new Set(), sources = new Set();
  const lignes = (charges || []).map((c, i) => ({ c, i, d: deductible(c), texte: `${c.Objet || ''} ; ${c.Remarque || ''}` }))
    .filter((x) => traitementDe(x.c.Traitement) === 'Charge' && x.d && x.d > 0 && !FONDS_RETIRE.test(x.texte));
  const base = (x, code, detail) => { vus.add(x.i); constats.push({ code, bien: x.c.Bien, document: x.c.Fournisseur || x.c.Objet, periode: dateIso(x.c.Date).slice(0, 7), montant: /** @type {number} */ (x.d) / 100, detail: `Charges ligne ${x.i + 2} (« ${x.c.Objet || ''} », ${/** @type {number} */ (x.d) / 100} € déduits) : ${detail}` }); };
  for (const x of lignes) {
    if (APPEL_TRAVAUX.test(x.texte)) base(x, 'appel_fonds_travaux', 'appel de fonds pour des travaux votés : à vérifier (déductible l\'année où les travaux sont faits, pas à l\'appel)');
    else if (FONDS_TRAVAUX.test(x.texte) || ART_14_2(x.texte)) { base(x, 'fonds_travaux_en_charge', 'le fonds de travaux de copropriété n\'est jamais une charge ; retirer sa part (en attente jusqu\'aux travaux) ou écrire « fonds travaux retiré » dans la remarque'); if (norm(x.c.Fournisseur)) sources.add(`${norm(x.c.Bien)}|${norm(x.c.Fournisseur)}`); }
  }
  for (const x of lignes) {
    if (vus.has(x.i) || !/appel/i.test(String(x.c.Objet || '')) || !sources.has(`${norm(x.c.Bien)}|${norm(x.c.Fournisseur)}`)) continue;
    base(x, 'fonds_travaux_probable', 'un autre appel de ce syndic pour ce bien contient le fonds de travaux : celui-ci aussi, sans doute ; retirer sa part ou écrire « fonds travaux retiré » dans la remarque');
  }
  return constats;
}
