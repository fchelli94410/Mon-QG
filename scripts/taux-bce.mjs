#!/usr/bin/env node
// 07/12 (point 38, audit collecte F1 / COL21) : les moyennes annuelles BCE ne sont plus recopiées à la main.
// Lit la série officielle (ECB Data Portal, format CSV) et ajoute dans config/taux-bce.json chaque année FINIE qui manque.
// Garde-fous (rien n'est deviné) : les années déjà écrites doivent être relues à l'identique, sinon rien n'est écrit ;
// une devise absente de la réponse = année non ajoutée ; l'année en cours n'est jamais ajoutée.
// Usage : node scripts/taux-bce.mjs [--ecrire]   (sans --ecrire : affiche seulement ce qui serait ajouté)
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FICHIER = fileURLToPath(new URL('../config/taux-bce.json', import.meta.url));

/** Découpe une ligne CSV (champs entre guillemets possibles, "" = guillemet). @param {string} l */
export function ligneCsv(l) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur); return out;
}

/** Réponse CSV de la BCE → { "2025": { USD: 1.12…, … } }. Colonnes lues par leur nom (CURRENCY, TIME_PERIOD, OBS_VALUE).
 * @param {string} texte @returns {Record<string, Record<string, number>>} */
export function lireCsvBce(texte) {
  const lignes = String(texte || '').split(/\r?\n/).filter((l) => l.trim());
  if (!lignes.length) throw new Error('réponse BCE vide');
  const t = ligneCsv(lignes[0]).map((x) => x.trim());
  const iD = t.indexOf('CURRENCY'), iT = t.indexOf('TIME_PERIOD'), iV = t.indexOf('OBS_VALUE'), iF = t.indexOf('FREQ');
  // Colonnes de contrôle lues si présentes : série annuelle, contre l'euro, taux de référence moyen, valeur définitive (OBS_STATUS A).
  const filtres = [['FREQ', 'A'], ['CURRENCY_DENOM', 'EUR'], ['EXR_TYPE', 'SP00'], ['EXR_SUFFIX', 'A'], ['OBS_STATUS', 'A']].map(([n, v]) => [t.indexOf(n), v]).filter(([i]) => i >= 0);
  if (iD < 0 || iT < 0 || iV < 0) throw new Error('réponse BCE illisible : colonnes CURRENCY / TIME_PERIOD / OBS_VALUE absentes');
  /** @type {Record<string, Record<string, number>>} */ const r = {};
  for (const l of lignes.slice(1)) {
    const c = ligneCsv(l);
    if (filtres.some(([i, v]) => c[i] !== v)) continue;
    const an = c[iT], dev = c[iD], v = Number(c[iV]);
    if (!/^\d{4}$/.test(an) || !/^[A-Z]{3}$/.test(dev) || !(v > 0)) continue;
    (r[an] ||= {})[dev] = v;
  }
  return r;
}

/** Ajoute les années finies qui manquent. Refuse tout si une année déjà écrite diffère de la relecture.
 * @param {any} bce contenu de config/taux-bce.json @param {Record<string, Record<string, number>>} lu @param {string} aujourdhui AAAA-MM-JJ
 * @returns {{ ok: boolean, ajoutees: string[], erreur?: string, bce: any }} */
export function fusionnerBce(bce, lu, aujourdhui) {
  const annees = bce.annees || {};
  const ecrites = Object.keys(annees).sort();
  if (!ecrites.length) return { ok: false, ajoutees: [], erreur: 'aucune année de référence dans config/taux-bce.json', bce };
  const devises = Object.keys(annees[ecrites[ecrites.length - 1]]);
  for (const an of ecrites) for (const [dev, v] of Object.entries(annees[an])) {
    if (!lu[an] || lu[an][dev] === undefined) return { ok: false, ajoutees: [], erreur: `${an} ${dev} absent de la réponse BCE (la période demandée part de la 1re année écrite) ; rien n'est écrit`, bce };
    if (Math.abs(lu[an][dev] - v) > 1e-12) return { ok: false, ajoutees: [], erreur: `relecture différente pour ${an} ${dev} : écrit ${v}, lu ${lu[an][dev]} ; rien n'est écrit`, bce };
  }
  const anCourant = Number(String(aujourdhui).slice(0, 4));
  const ajoutees = [];
  const nouv = { ...annees };
  for (const an of Object.keys(lu).sort()) {
    if (nouv[an] || !(Number(an) < anCourant)) continue;
    if (!devises.every((d) => lu[an][d] > 0)) continue; // incomplet : pas ajoutée
    nouv[an] = Object.fromEntries(devises.map((d) => [d, lu[an][d]]));
    ajoutees.push(an);
  }
  if (!ajoutees.length) return { ok: true, ajoutees, bce };
  const fin = ajoutees[ajoutees.length - 1];
  const url = urlCsv(bce, `${Number(fin) + 1}-01-01`);
  const releves = { ...(bce.releves || {}), ...Object.fromEntries(ajoutees.map((an) => [an, aujourdhui])) };
  return { ok: true, ajoutees, bce: { ...bce, url, releves, annees: nouv } };
}

/** URL CSV de la BCE pour les devises du fichier, de la 1re année écrite à l'année écoulée. @param {any} bce @param {string} aujourdhui */
export function urlCsv(bce, aujourdhui) {
  const ecrites = Object.keys(bce.annees || {}).sort();
  const devises = Object.keys(bce.annees[ecrites[ecrites.length - 1]]);
  const fin = Number(String(aujourdhui).slice(0, 4)) - 1;
  return `https://data-api.ecb.europa.eu/service/data/EXR/A.${devises.join('+')}.EUR.SP00.A?format=csvdata&startPeriod=${ecrites[0]}&endPeriod=${fin}`;
}

/** Même présentation que le fichier écrit à la main : une année par ligne (relecture facile de la demande de fusion). @param {any} bce */
export function formater(bce) {
  const { annees, ...tete } = bce;
  const l = Object.entries(tete).map(([k, v]) => ` ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  const a = Object.keys(annees).sort().map((an) => `  ${JSON.stringify(an)}: { ${Object.entries(annees[an]).map(([d, v]) => `${JSON.stringify(d)}: ${v}`).join(', ')} }`);
  return `{\n${l.join(',\n')},\n "annees": {\n${a.join(',\n')}\n }\n}\n`;
}

async function main() {
  const bce = JSON.parse(readFileSync(FICHIER, 'utf8'));
  const auj = new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const url = urlCsv(bce, auj);
  const rep = await fetch(url, { headers: { Accept: 'text/csv' } });
  if (!rep.ok) throw new Error(`BCE ${rep.status} sur ${url}`);
  const r = fusionnerBce(bce, lireCsvBce(await rep.text()), auj);
  if (!r.ok) { console.error(r.erreur); process.exit(1); }
  if (!r.ajoutees.length) { console.log('rien à ajouter'); return; }
  console.log(`à ajouter : ${r.ajoutees.join(', ')}`);
  for (const an of r.ajoutees) console.log(an, JSON.stringify(r.bce.annees[an]));
  if (process.argv.includes('--ecrire')) {
    writeFileSync(FICHIER, formater(r.bce)); console.log('config/taux-bce.json mis à jour');
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `annees=${r.ajoutees.join('-')}\n`);
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.error(String(e && e.message || e)); process.exit(1); });
