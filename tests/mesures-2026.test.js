// Lot e65-mesures (22/12/2026, feuille de route action 65) : mesures 2026 figées en config AVANT tout code du bloc E.
// Écrit avant config/mesures-2026.json. Le test bloque si :
//  - une déclaration exigée par l'action 65 manque pour une entité, ou un formulaire du calendrier (action 75) n'est ni repris ni écarté ;
//  - un canal sort de la liste fermée, n'a pas sa source officielle https, ou un EDI n'a pas de partenaire nommé ;
//  - une échéance n'est pas celle du calendrier (même formulaire, même entité) ou l'application diffère du calendrier ;
//  - un nombre de cases diffère du fichier de cases recompté (2031 du LMNP : modèle de config/liasse-2031.json, nombre et empreinte) ;
//  - un compte suivi manque, est inconnu, son rythme diffère de son motif (numéroté jamais compté 12), un compte hors suivi est oublié ;
//  - une valeur ressemble à un numéro de compte, un montant ou une fin de numéro (dépôt public).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const lire = (/** @type {string} */ f) => JSON.parse(readFileSync(new URL(`../${f}`, import.meta.url), 'utf8'));
const M = lire('config/mesures-2026.json');
const CAL = lire('config/calendrier.json');
const SUIVIS = lire('config/comptes-suivis.json');

const ENTITES = ['LMNP', 'FCI', 'CHELSY', 'perso'];
const CANAUX = ['EFI', 'EDI-TDFC', 'saisie en ligne', 'guichet unique'];
const APPLICATIONS = ["s'applique", 'à confirmer', 'sans objet'];
const EXIGEES = {
  LMNP: ['2031', '2033', 'CA3', 'DAS2'],
  FCI: ['2065', '2033', '2572', 'CA3', 'DAS2', '2561', '2777', 'greffe'],
  CHELSY: ['2065', '2033', '2572', 'CA3', 'DAS2', '2561', '2777', 'greffe'],
  perso: ['2042'],
};
// lot e65-oublis : seules déclarations admises sans ligne au calendrier, tant que l'étape 82 ne les a pas tranchées (obligation du calendrier)
/** @type {Record<string, string>} */ const SANS_LIGNE = { 'LMNP|CA3': 'tva', 'LMNP|DAS2': 'das2' };
/** lignes du calendrier de cette entité pour cette obligation, inscrites ou non dans la liste des déclarations */
const lignesDe = (/** @type {any[]} */ echeances, /** @type {string} */ entite, /** @type {string} */ obligation) => echeances.filter((e) => String(e.obligation).toLowerCase() === obligation && entitesEcheance(e).includes(entite)).map((e) => e.id);
/** refus d'une déclaration sans échéance ni ligne du calendrier (null = admise) */
function refusSansLigne(/** @type {any} */ d, /** @type {any[]} */ echeances = CAL.echeances) {
  const n = `${d.entite}|${d.formulaire}`, o = Object.hasOwn(SANS_LIGNE, n) ? SANS_LIGNE[n] : null;
  if (!o) return `${n} : application sans ligne du calendrier`;
  const l = lignesDe(echeances, d.entite, o);
  if (l.length) return `${n} : ligne du calendrier à citer (${l.join(', ')})`;
  if (d.application !== 'à confirmer') return `${n} : « ${d.application} » sans ligne du calendrier`;
  if (d.etape !== '82' || !/étape 82/.test(d.sansEcheance)) return `${n} : étape 82 non nommée`;
  if (!texte(d.raison)) return `${n} : raison absente`;
  if (d.formulaire === 'CA3' && !/2026.*en retard.*régulariser.*étape 82/.test(d.periode2026 || '')) return `${n} : périodes 2026 non dites`;
  return null;
}
const NUMEROTE = "tous les numéros de l'année, sans trou";
const texte = (/** @type {unknown} */ v) => typeof v === 'string' && v.trim().length >= 15;

/** Hôte d'une URL officielle admise pour un formulaire (domaine exact, jamais une sous-chaîne). */
function hoteAdmis(/** @type {string} */ url, /** @type {string} */ formulaire) {
  let h;
  try { h = new URL(url); } catch { return false; }
  if (h.protocol !== 'https:') return false;
  if (formulaire === 'greffe') return h.hostname === 'inpi.fr' || h.hostname === 'www.inpi.fr';
  return h.hostname === 'impots.gouv.fr' || h.hostname.endsWith('.impots.gouv.fr');
}

/** Entité d'une échéance du calendrier : LMNP, FCI, CHELSY ; une autre valeur seule = le foyer (perso), sans écrire de prénom. */
function entitesEcheance(/** @type {{ qui?: string[] }} */ e) {
  const connues = ['LMNP', 'FCI', 'CHELSY'];
  const qui = (e.qui || []).map((q) => String(q).toUpperCase());
  return qui.map((q) => (connues.includes(q) ? q : 'perso'));
}

const echeance = (/** @type {string} */ id) => CAL.echeances.find((/** @type {any} */ e) => e.id === id);
const listeCal = (/** @type {string} */ f) => CAL.declarations.liste.find((/** @type {any} */ d) => d.formulaire === f);

test('e65 : chaque déclaration exigée par l’action 65 est présente une fois par entité', () => {
  for (const d of M.declarations) assert.ok(ENTITES.includes(d.entite), `entité inconnue ${d.entite}`);
  const cles = M.declarations.map((/** @type {any} */ d) => `${d.entite}|${d.formulaire}`);
  assert.equal(new Set(cles).size, cles.length, 'déclaration en double');
  const manquent = Object.entries(EXIGEES).flatMap(([en, fs]) => fs.filter((f) => !cles.includes(`${en}|${f}`)).map((f) => `${en}|${f}`));
  assert.deepEqual(manquent, []);
});

test('e65 : chaque formulaire du calendrier (action 75) est repris ou écarté avec sa raison', () => {
  const repris = new Set(M.declarations.map((/** @type {any} */ d) => d.formulaire));
  const ecartes = new Map(M.ecartes.map((/** @type {any} */ e) => [e.formulaire, e.raison]));
  for (const { formulaire } of CAL.declarations.liste) {
    assert.ok(repris.has(formulaire) || texte(ecartes.get(formulaire)), `${formulaire} ni repris ni écarté avec raison`);
  }
  for (const f of ecartes.keys()) assert.ok(listeCal(f), `écarté inconnu du calendrier : ${f}`);
});

test('e65 : canal en liste fermée, source officielle https, EDI avec partenaire, rien pour « sans objet »', () => {
  for (const d of M.declarations) {
    const n = `${d.entite}|${d.formulaire}`;
    assert.ok(APPLICATIONS.includes(d.application), `${n} : application ${d.application}`);
    if (d.application === 'sans objet') {
      assert.equal(d.canal, null, `${n} : canal pour une déclaration sans objet`);
      assert.ok(texte(d.raison), `${n} : raison absente`);
      continue;
    }
    assert.ok(CANAUX.includes(d.canal), `${n} : canal ${d.canal}`);
    assert.equal(d.canal === 'guichet unique', d.formulaire === 'greffe', `${n} : guichet unique réservé aux comptes au greffe`);
    if (d.canal === 'EDI-TDFC') assert.ok(texte(d.partenaire), `${n} : EDI sans partenaire nommé`);
    assert.ok(hoteAdmis(d.source, d.formulaire), `${n} : source non officielle ${d.source}`);
    assert.ok(texte(d.sourceDit), `${n} : ce que dit la source manque`);
  }
});

test('e65 : échéances = celles du calendrier, même formulaire, même entité, même application', () => {
  for (const d of M.declarations) {
    const n = `${d.entite}|${d.formulaire}`;
    assert.ok(Array.isArray(d.echeances), `${n} : echeances absent`);
    if (d.echeances.length === 0) assert.ok(texte(d.sansEcheance), `${n} : sans échéance et sans raison`);
    const lc = listeCal(d.formulaire);
    for (const id of d.echeances) {
      const e = echeance(id);
      assert.ok(e, `${n} : échéance inconnue ${id}`);
      assert.ok(lc && lc.echeances.includes(id), `${n} : ${id} n'est pas une échéance du formulaire au calendrier`);
      assert.ok(entitesEcheance(e).includes(d.entite), `${n} : ${id} est d'une autre entité`);
      const app = e.applicabilite || "s'applique";
      assert.equal(d.application, app, `${n} : application différente du calendrier (${id})`);
    }
    if (d.periode2026) assert.ok(texte(d.periode2026), `${n} : période 2026 sans raison`);
    if (d.echeances.length === 0) {
      // application lue sur une ligne du calendrier du même formulaire et de la même entité, jamais choisie librement
      if (d.applicationLue === undefined) { assert.equal(refusSansLigne(d), null); continue; } // lot e65-oublis
      const e = echeance(d.applicationLue);
      const obligations = new Set((lc ? lc.echeances : []).map((/** @type {string} */ id) => echeance(id)?.obligation).filter(Boolean));
      assert.ok(e && lc && (lc.echeances.includes(d.applicationLue) || obligations.has(e.obligation)), `${n} : application sans ligne du calendrier pour ce formulaire (${d.applicationLue})`);
      assert.ok(entitesEcheance(e).includes(d.entite), `${n} : ${d.applicationLue} est d'une autre entité`);
      assert.equal(d.application, e.applicabilite || "s'applique", `${n} : application différente du calendrier (${d.applicationLue})`);
    }
  }
});

test('e65-oublis : CA3 et DAS2 de la LMNP à confirmer, sans ligne au calendrier seulement tant qu’aucune n’existe', () => {
  const ca3 = M.declarations.find((/** @type {any} */ d) => d.entite === 'LMNP' && d.formulaire === 'CA3'), das2 = M.declarations.find((/** @type {any} */ d) => d.entite === 'LMNP' && d.formulaire === 'DAS2');
  assert.equal(refusSansLigne(ca3), null); assert.equal(refusSansLigne(das2), null);
  const ligne = (/** @type {string} */ obligation, /** @type {string[]} */ qui) => [{ id: 'fictive', obligation, qui }];
  assert.match(String(refusSansLigne(ca3, ligne('tva', ['LMNP']))), /à citer \(fictive\)/);
  assert.match(String(refusSansLigne(das2, ligne('DAS2', ['lmnp', 'FCI']))), /à citer \(fictive\)/);
  assert.equal(refusSansLigne(ca3, ligne('tva', ['FCI'])), null);
  for (const application of ["s'applique", 'sans objet']) assert.match(String(refusSansLigne({ ...ca3, application })), /sans ligne du calendrier/);
  assert.match(String(refusSansLigne({ ...ca3, periode2026: undefined })), /périodes 2026/);
  assert.match(String(refusSansLigne({ ...das2, etape: undefined })), /étape 82/);
  assert.match(String(refusSansLigne({ ...ca3, entite: 'CHELSY' })), /sans ligne du calendrier/);
  assert.match(ca3.raison, /même en franchise/); assert.match(das2.raison, /étrangères comprises.*par bénéficiaire/);
  for (const o of Object.values(SANS_LIGNE)) assert.ok(CAL.echeances.some((/** @type {any} */ e) => e.obligation === o), `obligation ${o} inconnue du calendrier`);
});

test('e65-oublis : liste de cases partielle ou absente, échéance absente, accès et format : l’étape qui les reprend est nommée', () => {
  for (const f of ['2044', 'DRI', '3916']) assert.match(M.ecartes.find((/** @type {any} */ e) => e.formulaire === f).raison, /pas écrite : étape 81/, f);
  const st = (/** @type {string} */ f) => M.declarations.filter((/** @type {any} */ d) => d.formulaire === f);
  for (const d of st('2065')) assert.match(d.cases.statut, /2065-bis : listes à écrire à l'étape 81/);
  for (const d of st('2033')) assert.match(d.cases.statut, /2033-F et G hors liste : à écrire à l'étape 81/);
  for (const d of st('2042')) assert.match(d.cases.statut, /2044, 2086, 3916, 3916-bis et DRI : listes pas écrites, étape 81/);
  for (const d of st('2777')) assert.match(d.sansEcheance, /décembre 2026.*étape 82/);
  assert.match(M.horsLot.siren.raison, /étape 80/); assert.match(M.horsLot.format.raison, /étapes 44, 45a, 45b, 46 et 47/);
});

test('e65 : chaque échéance du calendrier d’un formulaire repris est citée (aucune nouvelle ligne oubliée)', () => {
  const repris = new Set(M.declarations.map((/** @type {any} */ d) => d.formulaire));
  for (const { formulaire, echeances } of CAL.declarations.liste) {
    if (!repris.has(formulaire)) continue;
    const cites = M.declarations.filter((/** @type {any} */ d) => d.formulaire === formulaire).flatMap((/** @type {any} */ d) => [...d.echeances, d.applicationLue].filter(Boolean));
    for (const id of echeances) assert.ok(cites.includes(id), `${formulaire} : échéance ${id} du calendrier non citée`);
  }
});

// Lot e65-lmnp : 2031 du LMNP = tableau « cases » du modèle de config/liasse-2031.json (liste que sort f2031.js), recompté, avec
// l'empreinte des codes triés (sha256 en lettres : 0-9 → g-p, jamais 5 chiffres de suite) ; modèle plus récent que celui cité = échec.
const lettres = (/** @type {string} */ h) => h.replace(/[0-9]/g, (x) => String.fromCharCode(103 + Number(x)));
/** @param {string} n @param {any} d @param {any} c */
function verifier2031(n, d, c) {
  assert.deepEqual([d.entite, d.formulaire], ['LMNP', '2031'], `${n} : la 2031 ne vaut que pour le LMNP`);
  const modeles = lire(c.fichier).modeles || {};
  const pages = modeles[c.modele];
  assert.ok(Array.isArray(pages) && pages.length, `${n} : modèle ${c.modele} absent de ${c.fichier}`);
  const plusRecent = Object.keys(modeles).filter((k) => Number(k) > Number(c.modele));
  assert.deepEqual(plusRecent, [], `${n} : modèle plus récent que celui cité (${plusRecent.join(', ')}) : liste à reprendre`);
  /** @type {string[]} */ const codes = [];
  for (const p of pages) {
    const ici = (p.cases || []).map((/** @type {any} */ x) => x.case);
    assert.ok(ici.length, `${n} : page ${p.formulaire} sans cases`);
    const dansLignes = new Set([...(p.lignes || []).join('\n').matchAll(/\{([^}]*)\}/g)].flatMap((m) => m[1].replace(/^\*/, '').split('@')[0].split('|')).filter((x) => x && !x.startsWith('=')));
    assert.deepEqual([...dansLignes].filter((x) => !ici.includes(x)), [], `${n} : page ${p.formulaire} : case des lignes absente de « cases »`);
    assert.deepEqual(ici.filter((/** @type {string} */ x) => !dansLignes.has(x)), [], `${n} : page ${p.formulaire} : case absente des lignes`);
    codes.push(...ici);
  }
  assert.equal(new Set(codes).size, codes.length, `${n} : code en double dans le modèle`);
  assert.deepEqual(c.formulaires, pages.map((/** @type {any} */ p) => p.formulaire), `${n} : formulaires du modèle`);
  assert.equal(c.nombre, codes.length, `${n} : ${c.nombre} cases écrites, ${codes.length} dans le modèle`);
  assert.equal(c.empreinte, lettres(createHash('sha256').update([...codes].sort().join('\n')).digest('hex')), `${n} : empreinte des codes (case renommée ou remplacée ?)`);
  assert.ok(texte(c.statut), `${n} : statut du millésime absent`);
}

/** lot e65-tva : liste de l'imprimé CA3 (config/ca3-cases.json), seulement pour une CA3 ; nombre, version et empreinte recomptés */
function verifierCa3(/** @type {string} */ n, /** @type {any} */ d, /** @type {any} */ c) {
  assert.equal(d.formulaire, 'CA3', `${n} : la liste des cases de la CA3 ne vaut que pour une CA3`);
  const liste = lire(c.fichier);
  assert.deepEqual(c.formulaires, [liste.imprime], `${n} : imprimé de la liste`);
  assert.equal(c.nombre, liste.cases.length, `${n} : ${c.nombre} cases écrites, ${liste.cases.length} dans ${c.fichier}`);
  assert.equal(c.version, liste.version, `${n} : version de la liste`);
  const ids = liste.cases.map((/** @type {any} */ x) => `${x.ligne}|${x.colonne}|${x.code ?? ''}`).sort();
  assert.equal(c.empreinte, lettres(createHash('sha256').update(ids.join('\n')).digest('hex')), `${n} : empreinte des cases (case renommée, code changé ?)`);
  assert.ok(texte(c.statut), `${n} : statut du millésime absent`);
}

// lot e65-imprimes : listes lues dans les imprimés 2572, DAS2, 2561, 2777 et 2042 de 2026
/** @type {Record<string, { fichier: string, imprimes: string[] }>} */ const IMPRIMES = {
  2572: { fichier: 'config/imprimes-2026.json', imprimes: ['2572-SD'] },
  DAS2: { fichier: 'config/imprimes-2026.json', imprimes: ['DAS2-T-SD', 'DAS2-I'] },
  2561: { fichier: 'config/imprimes-2026.json', imprimes: ['2561', '2561 bis', '2561 ter'] },
  2777: { fichier: 'config/imprimes-2026.json', imprimes: ['2777-SD'] },
  2042: { fichier: 'config/cases-2042.json', imprimes: ['2042', '2042 C', '2042 C PRO', '2042 RICI'] },
};
/** nombre, version et empreinte recomptés depuis la liste de l'imprimé ; plus de « à écrire » pour ces formulaires */
function verifierImprimes(/** @type {string} */ n, /** @type {any} */ d, /** @type {any} */ c) {
  const { fichier, imprimes } = IMPRIMES[d.formulaire];
  assert.equal(c.fichier, fichier, `${n} : liste des cases de ${fichier} attendue`);
  assert.deepEqual(c.formulaires, imprimes, `${n} : imprimés de la liste`);
  const liste = lire(fichier);
  const ids = imprimes.flatMap((f) => (d.formulaire === '2042'
    ? Object.entries(liste.imprimes[f].pages).flatMap(([p, l]) => l.map((/** @type {string} */ x) => `${f}|${p}|${x}`))
    : liste.imprimes[f].cases.map((/** @type {any} */ x) => `${f}|${x.ligne}|${x.colonne}|${x.code ?? ''}`)));
  assert.equal(c.nombre, ids.length, `${n} : ${c.nombre} cases écrites, ${ids.length} dans ${fichier}`);
  assert.equal(c.version, liste.version, `${n} : version de la liste`);
  assert.equal(c.empreinte, lettres(createHash('sha256').update(ids.sort().join('\n')).digest('hex')), `${n} : empreinte des cases (case renommée, code changé ?)`);
  assert.match(c.statut, d.formulaire === 'DAS2' ? /imprimé 01-2027 des sommes versées en 2026/ : /modèle 2026.*à revoir au millésime 2027/, `${n} : statut du millésime`);
}

test('e65 : nombre de cases recompté depuis le fichier cité, sinon « à écrire » avec raison', () => {
  for (const d of M.declarations) {
    const n = `${d.entite}|${d.formulaire}`;
    const c = d.cases;
    assert.ok(c && typeof c === 'object', `${n} : cases absent`);
    if (IMPRIMES[d.formulaire]) { verifierImprimes(n, d, c); continue; }
    if (c.fichier === undefined) {
      assert.notEqual(d.formulaire, 'CA3', `${n} : la liste des cases de la CA3 existe (config/ca3-cases.json)`);
      assert.ok(texte(c.aEcrire), `${n} : ni fichier ni raison`);
      assert.equal(c.nombre, undefined, `${n} : nombre sans fichier source`);
      continue;
    }
    if (c.fichier === 'config/liasse-2031.json') { verifier2031(n, d, c); continue; }
    if (c.fichier === 'config/ca3-cases.json') { verifierCa3(n, d, c); continue; }
    assert.notEqual(d.formulaire, 'CA3', `${n} : une CA3 cite config/ca3-cases.json`);
    assert.equal(c.fichier, 'config/liasse-cases.json', `${n} : fichier de cases inconnu`);
    assert.ok(['FCI', 'CHELSY'].includes(d.entite) || (d.entite === 'LMNP' && d.formulaire === '2033'), `${n} : la liste des cases IS ne vaut pas pour ${d.entite}`);
    const liste = lire(c.fichier);
    const attendus = d.formulaire === '2065' ? ['2065'] : [...new Set(liste.cases.map((/** @type {any} */ x) => x.formulaire))].filter((f) => f.startsWith(`${d.formulaire}-`));
    assert.deepEqual([...c.formulaires].sort(), attendus.sort(), `${n} : formulaires de la liste`);
    const compte = liste.cases.filter((/** @type {any} */ x) => c.formulaires.includes(x.formulaire)).length;
    assert.equal(c.nombre, compte, `${n} : ${c.nombre} cases écrites, ${compte} dans ${c.fichier}`);
    assert.equal(c.version, liste.version, `${n} : version de la liste`);
    assert.ok(texte(c.statut), `${n} : statut du millésime absent`);
  }
});

test('e65 : chaque compte suivi présent une fois, rythme juste, numérotés jamais comptés 12', () => {
  const ids = SUIVIS.comptes.map((/** @type {any} */ c) => c.id);
  const mes = M.comptes.map((/** @type {any} */ c) => c.id);
  assert.deepEqual([...mes].sort(), [...ids].sort());
  for (const c of M.comptes) {
    const s = SUIVIS.comptes.find((/** @type {any} */ x) => x.id === c.id);
    const lu = s.numeros === true || /n\\d\+|\\d\{3\}/.test(s.motif) ? 'numerote' : /\bDAT\b/.test(s.motif) ? 'annuel' : 'mensuel';
    assert.equal(c.rythme, lu, `${c.id} : rythme lu dans le motif de config/comptes-suivis.json`);
    assert.ok(texte(M.rythmes[c.rythme]), `${c.id} : source du rythme`);
    const attendu = { mensuel: 12, annuel: 1, numerote: NUMEROTE }[/** @type {'mensuel'|'annuel'|'numerote'} */ (c.rythme)];
    assert.notEqual(attendu, undefined, `${c.id} : rythme ${c.rythme}`);
    assert.equal(c.attendus, attendu, `${c.id} : attendus`);
  }
  const HORS = ['bunq', 'trade-republic', 'bred-autre-structure', 'epargne-perso-ca', 'bred-pea-pme', 'fci-ca-dat', 'binance', 'paypal'];
  assert.deepEqual(M.horsSuivi.map((/** @type {any} */ h) => h.id).sort(), [...HORS].sort(), 'comptes 2026 hors suivi');
  for (const h of M.horsSuivi) {
    assert.ok(!ids.includes(h.id), `${h.id} est déjà suivi`);
    assert.ok(texte(h.raison) && texte(h.attendu), `${h.id} : raison ou attendu`);
  }
});

test('e65 : « juste » défini, points hors lot dits avec leur raison', () => {
  for (const k of ['statuts', 'ecritures', 'cases', 'juge']) assert.ok(M.juste[k], `juste.${k}`);
  assert.deepEqual(M.juste.statuts, ['juste', 'écart', 'à prouver']);
  for (const k of ['siren', 'format']) assert.ok(M.horsLot[k] && M.horsLot[k].fait === false && texte(M.horsLot[k].raison), `horsLot.${k}`);
});

test('e65 : dépôt public, aucun numéro de compte, montant ni fin de numéro', () => {
  const brut = JSON.stringify(M).replace(/"https:\/\/[^"]+"/g, '""');
  assert.doesNotMatch(brut, /\d{5,}/, 'cinq chiffres de suite');
  assert.doesNotMatch(brut, /€/, 'montant en euros');
  assert.doesNotMatch(brut, /\d+,\d{2}\b/, 'nombre décimal');
  assert.doesNotMatch(brut, /…\s?\d{4}/, 'fin de numéro de compte');
  assert.doesNotMatch(brut, /\bFR\d{2}/, 'IBAN');
  assert.doesNotMatch(brut, /\d\s?euros?\b/i, 'montant en euros écrit en lettres');
  assert.doesNotMatch(brut, /\bcompte(\s+[A-Z][A-Za-z]*)?\s+\d{4}\b/, 'numéro de compte après « compte »');
});
