// 8e relecture V1/V2 (07/12/2026) : après un code de case, un autre libellé connu refuse (1) ; un conflit entre pièces
// prouvées ne se lève que par un clic de Franck dans l'appli, route à session connectée hors de portée des outils MCP ;
// decision_franck ne fait que proposer (2-3) ; une seule année permise entre le libellé et le montant (5).
// Un test par scénario (TZ=Europe/Paris, npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { montantsDuTexte, contextesDuTexte, montantDansPiece, clePiece, libelleDeCle, chiffresAFaireVoir } from '../api/_verite.js';
import { noterChiffre, marquerConnuEtDemande, avecNotes, SOCIETES } from '../api/_gestion.js';
import { aTrancher, trancher, opTrancher } from '../api/_trancher.js';

const AVIS = 'Avis impot 2025 sur revenus 2024.pdf', RECTIF = 'Avis rectificatif 2025.pdf', SHA = 'b'.repeat(64), AUTRE = 'c'.repeat(64);
const fiche = (texte, noms = [AVIS]) => ({ noms, le: '2026-12-07T09:00:00.000Z', texte: true, montants: montantsDuTexte(texte), contextes: contextesDuTexte(texte) });
const dans = (texte, montant, q) => montantDansPiece(fiche(texte), montant, q);
const q = (cle) => ({ cle, libelle: libelleDeCle(cle) });
const AVANCE = q('avis.avance'), SAL = { libelle: 'Salaires (case 1AJ)' };

test('8e relecture 1 : après un code de case, un autre libellé connu avant le montant refuse', () => {
  assert.equal(dans('Case 1AJ Prélèvements sociaux 4 000', 4000, SAL), 'hors contexte');
  assert.equal(dans('1AJ Reste à payer 4 000', 4000, SAL), 'hors contexte');
  assert.equal(dans('1AJ revenus fonciers 4 000', 4000, SAL), 'hors contexte');
  assert.equal(dans('1AJ Impôt net 4 000', 4000, SAL), 'hors contexte', '« impôt net » est connu pour ce contrôle');
  // la désignation propre de la case reste permise
  assert.equal(dans('Case 1AJ salaires 4 000', 4000, SAL), 'oui');
  assert.equal(dans('1AJ : 4 000', 4000, SAL), 'oui');
  // « impôt net » ne prouve jamais seul
  assert.equal(dans('Impôt net : 3 500', 3500, q('avis.impot')), 'hors contexte');
  assert.equal(dans('Impôt sur le revenu net : 3 500', 3500, q('avis.impot')), 'oui');
});

function depot() {
  const etat = new Map([[clePiece(SHA), fiche('Montant de votre avance 2 604 €')], [clePiece(AUTRE), fiche('Montant de votre avance 2 700 €', [RECTIF])]]);
  return { m: { etatLire: async (k) => structuredClone(etat.get(k) || {}), etatEcrire: async (k, v) => { etat.set(k, structuredClone(v)); } }, chiffres: () => etat.get('chiffres_connus') || {} };
}
const avance = () => SOCIETES.perso.groupes.flatMap((g) => g.docs).find((d) => d.id === 'avance');
const manque = () => ({ periode: '2026', libelle: '2026', etat: 'manque' });
async function conflit(d) {
  await noterChiffre({ an: 2025, ...AVANCE, montant: 2604, montant_relu: 2604, source: AVIS, empreinte: SHA }, d.m);
  assert.equal((await noterChiffre({ an: 2025, ...AVANCE, montant: 2700, montant_relu: 2700, source: RECTIF, empreinte: AUTRE }, d.m)).a_reverifier, true);
}

test('8e relecture 2 : noter_chiffre avec decision_franck ne fait que proposer : rangé « à faire voir à Franck », rien de tranché', async () => {
  const d = depot();
  await conflit(d);
  const r = await noterChiffre({ an: 2025, ...AVANCE, montant: 2700, source: RECTIF, decision_franck: 'mail de Franck du 07/12 : garde le rectificatif' }, d.m);
  assert.equal(r.propose, true); assert.equal(r.prouve, false); assert.match(r.consigne, /rien n’est tranché.*clic dans l’appli/);
  const n = d.chiffres().annee2025[0];
  assert.ok(n.conflit && n.conflit.prouve, 'le conflit reste'); assert.equal(n.decision, undefined);
  assert.deepEqual([n.proposition.montant, n.proposition.par], [2700, 'Claude']);
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d.chiffres())).etat, 'a_reverifier');
  assert.match(chiffresAFaireVoir(d.chiffres())[0].decision, /clic dans l’appli.*proposé : 2700 €/);
  // l'écran montre les valeurs, leurs pièces, et la proposition
  const l = aTrancher(d.chiffres());
  assert.deepEqual(l[0].valeurs.map((v) => [v.montant, v.piece, v.empreinte]), [[2604, AVIS, SHA], [2700, RECTIF, AUTRE]]);
  assert.equal(l[0].proposition.montant, 2700);
});

test('8e relecture 3 : le clic de Franck tranche ; l’historique garde qui, quand et la valeur choisie', async () => {
  const d = depot();
  await conflit(d);
  const r = await trancher({ an: 2025, ...AVANCE, montant: 2700 }, d.m, '2026-12-07T10:00:00.000Z');
  assert.equal(r.ok, true);
  let n = d.chiffres().annee2025[0];
  assert.equal(n.montant, 2700); assert.equal(n.conflit, undefined); assert.equal(n.preuve.empreinte, AUTRE);
  assert.deepEqual([n.decision.par, n.decision.quand, n.decision.montant, n.decision.ecarte], ['Franck', '2026-12-07T10:00:00.000Z', 2700, [2604]]);
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d.chiffres())).etat, 'ok');
  await trancher({ an: 2025, ...AVANCE, montant: 2604 }, d.m, '2026-12-07T11:00:00.000Z');
  n = d.chiffres().annee2025[0];
  assert.deepEqual([n.montant, n.historique_decisions.map((x) => [x.par, x.quand, x.montant])], [2604, [['Franck', '2026-12-07T10:00:00.000Z', 2700]]]);
  assert.match((await trancher({ an: 2025, ...AVANCE, montant: 9999 }, d.m)).erreur, /hors du choix/);
});

const reponse = () => { const r = { statusCode: 0, corps: '', headers: {}, setHeader(k, v) { r.headers[k] = v; }, end(x) { r.corps = String(x || ''); r.writableEnded = true; } }; return r; };
const send = (r, status, body) => { r.statusCode = status; r.end(JSON.stringify(body)); };
test('8e relecture 3 : la route de l’écran exige la session connectée de Franck (cookie) ; sans elle, rien n’est tranché', async () => {
  process.env.APP_PASSWORD = process.env.APP_PASSWORD || 'mot-de-passe-de-test'; process.env.NOTION_TOKEN = process.env.NOTION_TOKEN || 'x';
  const home = (await import('../api/home.js')).default;
  for (const [method, cookie] of [['POST', ''], ['POST', 'qg_session=faux'], ['POST', 'qg_lecture=faux'], ['GET', '']]) {
    const res = reponse();
    await home({ url: '/api/home?op=trancher', method, headers: { cookie }, query: { op: 'trancher' }, body: { an: 2025, ...AVANCE, montant: 2700 } }, res);
    assert.equal(res.statusCode, 401, `${method} ${cookie || 'sans cookie'}`);
  }
  // avec la session (isLoggedIn vrai) : le choix est fait et gardé
  const d = depot();
  await conflit(d);
  const res = reponse();
  await opTrancher({ method: 'POST', headers: {}, body: { an: 2025, ...AVANCE, montant: 2700 } }, res, { send, guard: () => true, isLoggedIn: () => true, depot: d.m });
  assert.equal(res.statusCode, 200); assert.equal(JSON.parse(res.corps).decision.par, 'Franck');
  const robot = reponse();
  await opTrancher({ method: 'POST', headers: {}, body: { an: 2025, ...AVANCE, montant: 2604 } }, robot, { send, guard: () => true, isLoggedIn: () => false, depot: d.m });
  assert.equal(robot.statusCode, 401, 'garde de l’écran passée (robot en lecture seule) mais pas de session : refusé');
});

// Graphe des imports (statiques et dynamiques) depuis le serveur MCP : ni api/_trancher.js ni api/home.js n'y sont.
const RACINE = path.resolve(new URL('..', import.meta.url).pathname);
function atteints(depart) {
  const vus = new Set(), pile = [depart];
  while (pile.length) {
    const f = pile.pop();
    if (vus.has(f) || !existsSync(f)) continue;
    vus.add(f);
    const src = readFileSync(f, 'utf8');
    for (const m of src.matchAll(/(?:from\s+|import\s*\(\s*)['"](\.{1,2}\/[^'"]+)['"]/g)) pile.push(path.resolve(path.dirname(f), m[1]));
  }
  return vus;
}
test('8e relecture 3 : aucun outil MCP (repondre_question, decider_gestion, noter_chiffre…) ne peut atteindre le choix de Franck', async () => {
  const graphe = atteints(path.join(RACINE, 'api/mcp.js'));
  assert.ok(graphe.has(path.join(RACINE, 'api/_gestion.js')) && graphe.size > 20, 'graphe lu');
  assert.equal(graphe.has(path.join(RACINE, 'api/_trancher.js')), false, '_trancher.js hors de portée du serveur MCP');
  assert.equal(graphe.has(path.join(RACINE, 'api/home.js')), false, 'la route de l’écran hors de portée du serveur MCP');
  for (const f of graphe) assert.doesNotMatch(readFileSync(f, 'utf8'), /op=trancher|via: 'écran'(?!\s*Mon QG)/, `${path.relative(RACINE, f)} n’appelle pas la route ni ne fabrique une décision d’écran`);
  const { TOOLS } = await import('../api/mcp.js');
  const noms = TOOLS.map((t) => t.name);
  assert.ok(noms.includes('repondre_question') && noms.includes('decider_gestion') && noms.includes('noter_chiffre'));
  assert.ok(!noms.some((n) => /trancher/.test(n)));
  // seule la route de l'écran importe _trancher.js
  const imp = [...atteints(path.join(RACINE, 'api/home.js'))].filter((f) => f.endsWith('_trancher.js'));
  assert.equal(imp.length, 1);
});

test('8e relecture 5 : une seule année, juste après le libellé, et seulement suivie de « : »', () => {
  assert.equal(dans('Montant de votre avance   2025   2 604', 2604, AVANCE), 'hors contexte', 'tableau');
  assert.equal(dans('Montant de votre avance 2024 2025 : 2 604', 2604, AVANCE), 'hors contexte', 'deux années');
  assert.equal(dans('Montant de votre avance du foyer 2025 : 2 604', 2604, AVANCE), 'hors contexte', 'pas juste après le libellé');
  assert.equal(dans('Avance de janvier 2026 : 2 604', 2604, AVANCE), 'oui');
  assert.equal(dans('Montant de votre avance 2025   2 604 €', 2604, AVANCE), 'hors contexte', '9e relecture : « € » après le montant ne suffit plus');
  assert.equal(dans('Montant de votre avance   2 604', 2604, AVANCE), 'oui', 'sans année');
});
