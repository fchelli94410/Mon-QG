// Contrôles automatiques de l'outil LMNP (03/12/2026). Fonctions PURES, tout en centimes entiers, tolérance zéro.
// Chaque contrôle renvoie des constats { code, bien, document, periode, montant, detail } compatibles avec le registre des points réglés.
const norm = (v) => String(v == null ? '' : v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Conversion indépendante de celle du moteur (second regard) : « 1 234,56 », « 1234.56 », nombre, « 12 € ».
export function versCentimes(v) {
  if (v === null || v === undefined || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null;
  const s = String(v).replace(/[\s €]/g, '').replace(',', '.');
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const neg = s.startsWith('-'); const [e, d = ''] = s.replace('-', '').split('.');
  const c = Number(e) * 100 + Number((d + '00').slice(0, 2)) + (Number((d + '000')[2] || 0) >= 5 ? 1 : 0);
  return neg ? -c : c;
}

// Second moteur : recalcule recettes et charges directement sur les lignes du registre et compare au moteur principal.
export function deuxiemeMoteur({ charges = [], recettes = [] }, principal) {
  let R = 0, C = 0; const illisibles = [];
  recettes.forEach((r, i) => { const m = versCentimes(r.Montant); if (m === null) { illisibles.push(`Recettes ligne ${i + 2}`); return; } if (String(r['Compté'] || '').trim().toLowerCase() === 'oui') R += m; });
  charges.forEach((c, i) => { const d = versCentimes(c['Déductible']); if (d === null) { illisibles.push(`Charges ligne ${i + 2}`); return; } if (String(c.Traitement || '').trim() === 'Charge') C += d; });
  const constats = illisibles.map((x) => ({ code: 'ligne_registre_illisible', detail: x }));
  const t = (principal && principal.total) || {};
  if (t.recettes !== R) constats.push({ code: 'ecart_second_moteur', detail: `recettes : moteur ${t.recettes} c, second moteur ${R} c (écart ${t.recettes - R} c)` });
  if (t.charges !== C) constats.push({ code: 'ecart_second_moteur', detail: `charges : moteur ${t.charges} c, second moteur ${C} c (écart ${t.charges - C} c)` });
  return { recettes: R, charges: C, constats };
}

// Doublons possibles : même bien + fournisseur + montant TTC, à moins de 5 jours ; ignoré si la remarque dit déjà « compté / doublon écarté ».
export function doublonsCharges(charges = []) {
  const jours = (d) => { const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(d)) || /^(\d\d)\/(\d\d)\/(\d{4})/.exec(String(d)); if (!m) return null; return m[1].length === 4 ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 864e5 : Date.UTC(+m[3], +m[2] - 1, +m[1]) / 864e5; };
  const lignes = charges.map((c, i) => ({ i, bien: norm(c.Bien), f: norm(c.Fournisseur), m: versCentimes(c['Montant TTC']), j: jours(c.Date), c })).filter((x) => x.m !== null && x.m !== 0 && x.f);
  const constats = [];
  for (let a = 0; a < lignes.length; a++) for (let b = a + 1; b < lignes.length; b++) {
    const x = lignes[a], y = lignes[b];
    if (x.bien !== y.bien || x.f !== y.f || x.m !== y.m) continue;
    if (x.j === null || y.j === null || Math.abs(x.j - y.j) > 5) continue;
    if (/d[ée]j[àa] compt|doublon [ée]cart|non compt|pas un doublon|2 paiements|deux paiements/i.test(`${x.c.Remarque || ''} ${y.c.Remarque || ''}`)) continue;
    constats.push({ code: 'doublon_possible', bien: x.c.Bien, document: x.c.Fournisseur, periode: String(x.c.Date).slice(0, 7), montant: /** @type {number} */ (x.m) / 100, detail: `lignes ${x.i + 2} et ${y.i + 2} : même fournisseur, même montant, à moins de 5 jours` });
  }
  return constats;
}

// Facture non parvenue / provision de l'année N-1 : ne jamais la déduire une seconde fois l'année N.
// provisions : [{ fournisseur, montant, compte }] lues dans les comptes 408 / 4081 du grand livre N-1.
export function provisionsRededuites(provisions = [], charges = []) {
  const constats = [];
  for (const p of provisions) {
    const pm = versCentimes(p.montant); if (!pm) continue;
    const f = norm(p.fournisseur);
    const memes = charges.filter((c) => String(c.Traitement || '').trim() === 'Charge' && (norm(c.Fournisseur).includes(f) || f.includes(norm(c.Fournisseur)) && norm(c.Fournisseur)));
    // 04/12 : une extourne (ligne négative du même montant, comme Fideliance au 01/01) annule la provision : rien n'est redéduit
    if (memes.some((c) => versCentimes(c['Déductible']) === -pm)) continue;
    const somme = memes.reduce((s, c) => s + (versCentimes(c['Déductible']) || 0), 0);
    const unique = memes.find((c) => versCentimes(c['Déductible']) === pm);
    if (unique || (memes.length && somme === pm) || (memes.length && somme > pm)) {
      constats.push({ code: 'provision_rededuite', bien: memes[0].Bien, document: p.fournisseur, periode: String(memes[0].Date).slice(0, 4), montant: pm / 100, detail: `provision N-1 de ${pm / 100} € (compte ${p.compte || '408'}) : ${memes.length} ligne(s) de charges de l'année pour ${somme / 100} € déductibles. À confirmer contre le grand livre avant toute déduction.` });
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
  const lignes = recettes.map((r, i) => ({ i, bien: norm(r.Bien), s: norm(r.Source), p: String(r.Date || '').slice(0, 7), m: versCentimes(r.Montant), r }))
    .filter((x) => x.m && x.s && String(x.r['Compté'] || '').trim().toLowerCase() === 'oui');
  const constats = [];
  for (let a = 0; a < lignes.length; a++) for (let b = a + 1; b < lignes.length; b++) {
    const x = lignes[a], y = lignes[b];
    if (x.bien === y.bien || x.s !== y.s || x.p !== y.p || x.m !== y.m) continue;
    if (/pas un doublon|deux biens distincts|2 s[ée]jours/i.test(`${x.r.Remarque || ''} ${y.r.Remarque || ''}`)) continue;
    constats.push({ code: 'recette_deux_biens', bien: x.r.Bien, document: x.r.Source, periode: x.p, montant: /** @type {number} */ (x.m) / 100, detail: `lignes ${x.i + 2} et ${y.i + 2} : même recette (${/** @type {number} */ (x.m) / 100} €, ${x.r.Source}, ${x.p}) comptée pour ${x.r.Bien} et ${y.r.Bien}` });
  }
  return constats;
}

// Même objet amorti deux fois : même bien + même composant + même montant sur plusieurs lignes.
export function doubleAmortissement(amortissements = []) {
  const vus = new Map(); const constats = [];
  amortissements.forEach((a, i) => {
    const m = versCentimes(a['Montant 2026']); if (!m) return;
    const k = `${norm(a.Bien)}|${norm(a.Composant)}|${m}`;
    if (vus.has(k) && !/pas un doublon|distincts/i.test(String(a.Remarque || ''))) constats.push({ code: 'double_amortissement', bien: a.Bien, document: a.Composant, montant: m / 100, detail: `lignes ${vus.get(k) + 2} et ${i + 2} : ${a.Composant} (${a.Bien}) amorti deux fois pour ${m / 100} €` });
    else vus.set(k, i);
  });
  return constats;
}
