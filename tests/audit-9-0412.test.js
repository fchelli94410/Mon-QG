// Audit 9 du 05/12/2026 : échec silencieux d'une source (suite de l'audit 8). Famille corrigée :
//  G1. fecAnnee rendait null aussi quand OneDrive était en panne (recherche ou contenu en 503) → provisions N-1 du FEC
//      ignorées sans le dire (provision déduite deux fois, écran vert). Désormais : null = absent (404, rien trouvé) ;
//      { nonLu } = panne → sourcesNonLues « FEC N-1 non lu », fiable = false, bandeau orange.
//  m2. « Points réglés.json » en 503 lu comme vide → faux rouge sans dire que le fichier n'a pas été lu : sourcesNonLues.
//  m3. Gestion : chiffres_connus illisible (`.catch(() => ({}))`) mis en cache → un chiffre déjà connu redevenait
//      « à demander ». Désormais : case « à vérifier (notes non lues) », rien en cache.
//  Test générique : chaque adresse OneDrive lue par chiffresLMNP passe en 503 tour à tour ; jamais fiable = true sans
//  sourcesNonLues quand une lecture a échoué.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { testVraisLmnp } from './aide-reglages-prives.js';
import { registreEssai, essaiVraiRegistre } from './aide-registre.js';

const L = await import('../api/_lmnp.js');
const CPT = await import('../api/_compta.js');
const G = await import('../api/_gestion.js');
const REG0 = registreEssai();
const PLOMBIER = ['2026-01-20', 'Montévrain', 'Entretien', 'Plombier Zed', 'Réparation fuite', 480, 480, 'Charge', 'Rangé', ''];
const H = 'JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise';
const ligne = (n, c, lib, d, k) => ['OD', 'OD', n, '20251231', c, lib, '', '', 'P' + n, '20251231', 'FNP', d, k, '', '', '20251231', '', ''].join('\t');
const FEC = [H, ligne(1, '615000', 'Entretien', '480,00', '0,00'), ligne(1, '408100', 'FNP Plombier Zed', '0,00', '480,00')].join('\n') + '\n';
const REGLE = [{ sujet: 'Plombier Zed : provision extournée par Fideliance', mots: ['plombier zed', '480'], date: '2026-12-01', preuve: 'mail Fideliance', statut: 'regle' }];

// Faux OneDrive complet : registre, FEC 2025 (provision 408 du plombier), point réglé qui la couvre → tout est juste.
// enPanne : clé d'adresse servie en 503 ; servies : clés effectivement demandées.
function fauxOneDrive(enPanne = null) {
  const REG = JSON.parse(JSON.stringify(REG0));
  REG.Charges.push(PLOMBIER); // 05/12 (faille A13) : la copie à jour contient déjà les lignes LCL du studio
  const modifie = new Date(Date.now() + Math.random() * 1e6).toISOString(); // contourne le cache du texte des FEC
  const FECF = { name: 'FEC 2025 LMNP.txt', parentReference: { path: '/drive/root:/01 - Immobilier/11.LMNP/116-Comptabilité & Fiscalité LMNP' }, file: {}, webUrl: 'u', lastModifiedDateTime: modifie };
  const servies = new Set(), panneServie = { oui: false };
  globalThis.fetch = async (url) => {
    const u = decodeURIComponent(String(url));
    const cle = u.split('?')[0];
    servies.add(cle);
    const rep = (status, body, txt) => ({ status, ok: status < 300, json: async () => body, text: async () => txt ?? JSON.stringify(body), arrayBuffer: async () => Buffer.from(txt ?? JSON.stringify(body)), headers: { get: () => null } });
    if (!u.startsWith('https://graph.microsoft.com')) return rep(404, {});
    if (cle === enPanne) { panneServie.oui = true; return rep(503, {}); }
    const m = /worksheets\('([^']+)'\)\/usedRange/.exec(u);
    if (m && REG[m[1]]) return rep(200, { values: REG[m[1]] });
    if (u.includes('/search(q=')) return rep(200, { value: /FEC 2025/.test(u) ? [FECF] : [] });
    if (u.includes('FEC 2025 LMNP.txt')) return rep(200, null, FEC);
    if (u.includes('Points réglés.json')) return rep(200, REGLE);
    return rep(404, {});
  };
  return { servies, panneServie };
}
// Les relectures en 503 attendent (600 ms, 1,2 s…) : temps réduit à rien pendant ces tests
async function vite(f) {
  const st = globalThis.setTimeout, w = console.warn, f0 = globalThis.fetch;
  globalThis.setTimeout = /** @type {any} */ ((fn) => st(fn, 0)); console.warn = () => {};
  try { return await f(); } finally { globalThis.setTimeout = st; console.warn = w; globalThis.fetch = f0; }
}
const lire = async () => { const d = await L.chiffresLMNP('t', { an: 2026, frais: true }); return { d, p: L.projeter(d, { tmi: 30 }) }; };

essaiVraiRegistre(testVraisLmnp)('audit 9 : point de départ juste (FEC 2025 lu, provision couverte par un point réglé) → fiable', () => vite(async () => {
  fauxOneDrive();
  const { d, p } = await lire();
  assert.equal(d.sourcesNonLues, undefined);
  assert.equal(p.fiable, true, JSON.stringify(d.autocontrole.anomalies));
}));

test('audit 9 (G1) : contenu du FEC N-1 en 503 → « FEC 2025 non lu », fiable false (avant : vert)', () => vite(async () => {
  const { servies } = fauxOneDrive(); await lire();
  const fec = [...servies].find((u) => u.includes('FEC 2025 LMNP.txt'));
  assert.ok(fec);
  fauxOneDrive(fec);
  const { d, p } = await lire();
  assert.equal(p.fiable, false);
  assert.ok((d.sourcesNonLues || []).some((s) => /FEC 2025 non lu/.test(s)), JSON.stringify(d.sourcesNonLues));
}));

test('audit 9 (G1) : recherche OneDrive en 503 → FEC « non lu », jamais « absent »', () => vite(async () => {
  const { servies } = fauxOneDrive(); await lire();
  const recherche = [...servies].find((u) => u.includes("search(q='FEC 2025"));
  assert.ok(recherche);
  fauxOneDrive(recherche);
  const { d, p } = await lire();
  assert.equal(p.fiable, false);
  assert.ok((d.sourcesNonLues || []).some((s) => /FEC 2025 non lu/.test(s)));
}));

test('audit 9 (G1) : fecAnnee distingue absent (null), panne ({ nonLu }) et FEC lu', () => vite(async () => {
  fauxOneDrive();
  assert.equal(await CPT.fecAnnee('t', 2024, { entite: 'LMNP' }), null); // rien trouvé = absent
  const lu = /** @type {any} */ (await CPT.fecAnnee('t', 2025, { entite: 'LMNP' }));
  assert.equal(lu.nom, 'FEC 2025 LMNP.txt');
  const { servies } = fauxOneDrive(); await CPT.fecAnnee('t', 2025, { entite: 'LMNP' });
  fauxOneDrive([...servies].find((u) => u.includes('FEC 2025 LMNP.txt')));
  const panne = /** @type {any} */ (await CPT.fecAnnee('t', 2025, { entite: 'LMNP' }));
  assert.equal(panne.nonLu, true);
  assert.match(panne.erreur, /503/);
}));

test('audit 9 (m2) : « Points réglés » en 503 → source non lue dite (pas un faux rouge muet)', () => vite(async () => {
  const { servies } = fauxOneDrive(); await lire();
  fauxOneDrive([...servies].find((u) => u.includes('Points réglés.json')));
  const { d, p } = await lire();
  assert.equal(p.fiable, false);
  assert.ok((d.sourcesNonLues || []).some((s) => /Points réglés/.test(s)), JSON.stringify(d.sourcesNonLues));
}));

test('audit 9 (générique) : chaque adresse OneDrive en 503 tour à tour → jamais fiable sans source non lue', () => vite(async () => {
  const { servies } = fauxOneDrive(); await lire();
  const adresses = [...servies].filter((u) => u.startsWith('https://graph.microsoft.com'));
  assert.ok(adresses.length >= 8, `adresses lues : ${adresses.length}`);
  for (const a of adresses) {
    const { panneServie } = fauxOneDrive(a);
    let d, p;
    try { ({ d, p } = await lire()); } catch (e) { continue; } // une erreur qui remonte n'est pas un écran vert
    if (!panneServie.oui) continue;
    const dit = (d.sourcesNonLues || []).length > 0 || (d.erreurs || []).length > 0 || !!d.liasseBloquee;
    assert.ok(!(p.fiable && !(d.sourcesNonLues || []).length), `${a} en 503 → fiable = true sans source non lue`);
    assert.ok(dit, `${a} en 503 → aucune alerte`);
  }
}));

test('audit 9 (m3) : notes « chiffres connus » illisibles → « à vérifier (notes non lues) », jamais « à demander »', () => {
  const soc = G.SOCIETES.perso;
  const doc = soc.groupes.flatMap((g) => g.docs).find((d) => d.id === 'avance');
  const c = { periode: '2026', libelle: '2026', etat: 'manque' };
  // 06/12 (V1) : note relue ET rattachée à une pièce avec empreinte = verte ; note libre = « à vérifier », jamais verte ni à demander
  const preuve = { type: 'piece', nom: 'avis 2025', empreinte: 'a'.repeat(64), texte: true, montant_trouve: true }; // montant trouvé dans le texte de la pièce
  const notes = { annee2025: [{ cle: doc.connu.cle, libelle: 'Avance de janvier', montant: 1234, source: 'avis 2025', date: '2026-12-06', relu: true, preuve, methode: 'double lecture' }] };
  assert.equal(G.marquerConnuEtDemande(doc, c, 2026, [], /perso/, G.avecNotes({}, notes)).etat, 'ok');
  const libre = { annee2025: [{ cle: doc.connu.cle, libelle: 'Avance de janvier', montant: 1234, source: 'avis 2025' }] };
  assert.equal(G.marquerConnuEtDemande(doc, c, 2026, [], /perso/, G.avecNotes({}, libre)).etat, 'a_verifier');
  const vide = G.marquerConnuEtDemande(doc, c, 2026, [], /perso/, G.avecNotes({}, {}));
  assert.equal(vide.etat, 'manque'); assert.equal(vide.aDemander, true); // notes lues, vraiment rien : à demander
  const panne = G.marquerConnuEtDemande(doc, c, 2026, [], /perso/, G.avecNotes({}, {}, 'Supabase 503'));
  assert.equal(panne.etat, 'a_verifier');
  assert.match(panne.motif, /notes non lues/);
  assert.equal(panne.aDemander, undefined);
});
