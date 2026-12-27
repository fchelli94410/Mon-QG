// Lot achats-fci-dossiers-1 : une entrée de documents lit plusieurs dossiers (achats, et factures rangées avec les frais). Noms et montants inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { dossierParAn, dossiersEntree, entreeDe, listerDocuments, rangerDocuments } from '../api/_compta_faits_documents.js';
import { compteSuivi, sousDossiers, telechargerReleve } from '../api/_compta_journal.js';
import { jeuxAttendus } from '../api/_compta_societe_base.js';
import { reglesDe } from '../compta/faits/banque-entite.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const E = entreeDe('FCI', 'achats'), C = compteSuivi(E.compte), sha = (s) => createHash('sha256').update(s).digest('hex');
const A = `${C.racine}/214 - Factures fournisseurs et frais/ACHATS 2026`, F = `${C.racine}/214 - Factures fournisseurs et frais/FRAIS 2026`;
const NOM = '2026-01-15 - Facture 00100001 - FCI.pdf';
/** fausse OneDrive : dossier → fichiers et sous-dossiers ; tout autre chemin = 404 @param {Record<string, any[]>} arbre */
const onedrive = (arbre) => async (/** @type {any} */ u) => {
  const m = /root:\/(.+):\/children/.exec(decodeURIComponent(String(u)));
  const l = m && arbre[m[1]];
  return l ? new Response(JSON.stringify({ value: l.map((x) => (x.sous ? { name: x.sous, folder: {} } : { name: x.nom, id: x.id, file: {} })) }), { status: 200 }) : new Response('{}', { status: 404 });
};
const avec = async (/** @type {any} */ f, /** @type {() => Promise<any>} */ faire) => { const avant = globalThis.fetch; globalThis.fetch = f; try { return await faire(); } finally { globalThis.fetch = avant; } };
const lister = (/** @type {any} */ arbre, an = 2026) => avec(onedrive(arbre), () => listerDocuments('at', an, 'FCI', 'achats'));

test('dossiers-1 : factures des achats et des frais, sous-dossiers mensuels compris ; autres papiers des frais ignorés, noms douteux comptés', async () => {
  const l = await lister({ [A]: [{ nom: NOM, id: 'a1' }, { nom: 'Facture sans numero.pdf', id: 'a2' }, { sous: 'divers' }], [`${A}/divers`]: [{ nom: 'Facture 00100007.pdf', id: 'a3' }],
    [F]: [{ sous: '0126' }, { sous: '0226' }, { nom: 'Ticket.pdf', id: 'f1' }], [`${F}/0126`]: [{ nom: 'Facture 00100002.pdf', id: 'f2' }, { nom: 'relance.pdf', id: 'f3' }, { nom: 'FACTURE 00100003.PDF', id: 'f4' }],
    [`${F}/0226`]: [{ nom: 'Avoir 00100004.pdf', id: 'f5' }, { nom: 'Note de frais Facture 00100005.pdf', id: 'f6' }] });
  assert.deepEqual(l.fichiers.map((/** @type {any} */ x) => x.id).sort(), ['a1', 'f2', 'f5', 'f6']); // sous-dossier des achats : jamais ouvert
  assert.deepEqual(l.horsMotif.map((/** @type {any} */ x) => x.id), ['a2']);
  assert.deepEqual([l.introuvables, l.nomsAVoir], [[], 1]);
});

test('dossiers-7 : deux dossiers qui se recouvrent : chaque fichier une seule fois', async () => {
  const vrai = reglesDe('FCI').documents.find((/** @type {any} */ x) => x.id === 'achats'), bons = vrai.dossiers;
  try {
    vrai.dossiers = [bons[1], { dossier: `${bons[1].dossier}/0126` }];
    const l = await lister({ [F]: [{ sous: '0126' }], [`${F}/0126`]: [{ nom: NOM, id: 'f1' }] });
    assert.deepEqual(l.fichiers.map((/** @type {any} */ x) => x.id), ['f1']);
  } finally { vrai.dossiers = bons; }
});

test('dossiers-2 : dossier absent : dit, jamais une erreur ; aucun des deux : liste vide ; même fichier listé une seule fois', async () => {
  const dir = '214 - Factures fournisseurs et frais';
  let l = await lister({ [F]: [{ nom: NOM, id: 'f1' }, { nom: NOM, id: 'f1' }] });
  assert.deepEqual([l.fichiers.map((/** @type {any} */ x) => x.id), l.introuvables], [['f1'], [`${dir}/ACHATS 2026`]]);
  l = await lister({ [A]: [{ nom: NOM, id: 'a1' }] });
  assert.deepEqual([l.fichiers.length, l.introuvables], [1, [`${dir}/FRAIS 2026`]]);
  l = await lister({}); assert.deepEqual([l.ok, l.fichiers, l.introuvables.length], [true, [], 2]);
  l = await lister({ [A]: [{ nom: NOM, id: 'a1' }] }, 2027); assert.equal(l.fichiers.length, 0); // dossiers de l'exercice demandé
});

test('dossiers-3 : liste des sous-dossiers illisible ou coupée : erreur, jamais une liste incomplète', async () => {
  const rep = (/** @type {any[]} */ r) => { let i = 0; return async () => r[i++]; };
  const json = (/** @type {any} */ x, status = 200) => new Response(typeof x === 'string' ? x : JSON.stringify(x), { status });
  await assert.rejects(avec(rep([json({ error: 'x' })]), () => sousDossiers('at', 'x')), /réponse illisible/);
  await assert.rejects(avec(rep([json('pas du JSON')]), () => sousDossiers('at', 'x')), /réponse illisible/);
  await assert.rejects(avec(rep([json({ value: [{ name: '0126', folder: {} }], '@odata.nextLink': 'https://suite' }), json({}, 404)]), () => sousDossiers('at', 'x')), /OneDrive 404/);
  assert.deepEqual(await avec(rep([json({}, 404)]), () => sousDossiers('at', 'x')), []); // dossier absent
  assert.deepEqual(await avec(rep([json({ value: [{ name: 'b', folder: {} }], '@odata.nextLink': 'https://suite' }), json({ value: [{ name: 'a', folder: {} }, { name: 'f.pdf', file: {} }] })]), () => sousDossiers('at', 'x')), ['a', 'b']);
});

test('dossiers-4 : téléchargement : seulement dans les dossiers permis, un niveau de sous-dossiers si le dossier le dit', async () => {
  const essai = (/** @type {string} */ parent, nom = NOM) => avec(async (/** @type {any} */ u) => (/name,parentReference/.test(String(u)) ? new Response(JSON.stringify({ name: nom, parentReference: { path: `/drive/root:/${parent}` } }), { status: 200 }) : new Response(Buffer.from('pdf'), { status: 200 })),
    () => telechargerReleve('at', E.compte, 'id1', false, E.motif, dossiersEntree(E, 2026) || null));
  for (const p of [A, F, `${F}/0126`]) assert.equal((await essai(p)).nom, NOM, p);
  for (const p of [`${A}/divers`, `${F}/0126/x`, F.replace('2026', '2025'), `${F}bis`, `${C.racine}/${C.dossier}/2026`]) await assert.rejects(essai(p), /hors des relevés/, p);
  await assert.rejects(essai(`${F}/0126`, 'Ticket.pdf'), /hors des relevés/);
  for (const d of [[], [{ chemin: '../x' }], [{ chemin: '/x' }], [{ chemin: 'x' }, { chemin: '' }], [null]]) await assert.rejects(telechargerReleve('at', E.compte, 'id1', false, E.motif, /** @type {any} */ (d)), /dossier de documents invalide/);
});

test('dossiers-5 : réglage mal écrit : illisible, jamais les dossiers des relevés ; entrées à un dossier et sans dossier inchangées', async () => {
  const vrai = reglesDe('FCI').documents.find((/** @type {any} */ x) => x.id === 'achats'), bons = vrai.dossiers;
  try {
    vrai.dossiers = [];
    let lus = 0; const l = await avec(async () => { lus += 1; return new Response('{}', { status: 404 }); }, () => listerDocuments('at', 2026, 'FCI', 'achats'));
    assert.deepEqual([l.ok, lus], [false, 0]); assert.match(l.erreur, /^réglage illisible : dossiers/);
    assert.match(/** @type {any} */ (await rangerDocuments('at', 2026, { documents: [] }, { faits: creerFaits(stockageMemoire()), societe: () => ({ siren: '100000009' }), sansClassement: true }, 'FCI', 'achats')).erreur, /^réglage illisible : dossiers/);
  } finally { vrai.dossiers = bons; }
  for (const c of [{ dossiers: [] }, { dossiers: 'x' }, { dossiers: [{ dossier: '../x' }] }, { dossiers: [{ dossier: '/x' }] }, { dossiers: [{}] }, { dossiers: [null] }, { dossier: 'x', dossiers: [{ dossier: 'x' }] }, { sousDossiers: true, dossiers: [{ dossier: 'x' }] }, { dossier: '' }]) assert.equal(dossiersEntree(c, 2026), false, JSON.stringify(c));
  assert.equal(dossiersEntree({}, 2026), null); assert.equal(dossiersEntree(null, 2026), null);
  assert.deepEqual(dossiersEntree({ dossier: 'x/{an}', sousDossiers: true }, 2026), [{ chemin: 'x/2026', sousDossiers: true, motifSeul: false }]);
  assert.deepEqual([dossierParAn(E), dossierParAn({ dossier: 'x/{an}' }), dossierParAn({ dossier: 'x' }), dossierParAn({})], [true, true, false, false]);
  const src = fs.readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8');
  assert.ok(src.includes('md.dossierParAn(dc) && !(Number.isInteger(anPdf)') && src.includes("if (propres === false) return send(res, 400,"));
});

test('dossiers-6 : le jeu garde les dossiers, l\'introuvable et le nombre de noms à voir ; ces noms ne le rendent pas incomplet', async () => {
  const faits = creerFaits(stockageMemoire()), doc = 'texte inconnu';
  const passer = (/** @type {any} */ liste, /** @type {any[]} */ documents, minute = 0) => rangerDocuments('at', 2026, { documents }, { faits, societe: () => ({ siren: '100000009' }), sansClassement: true, maintenant: new Date(Date.UTC(2026, 11, 24, 0, minute)),
    lister: async () => ({ ok: true, ...liste }), telecharger: async () => ({ empreinte: sha(doc) }) }, 'FCI', 'achats');
  const jeu = async () => (await faits.jeuActif('documents-fci-achats', 2026)).valeur;
  let r = await passer({ fichiers: [], introuvables: ['x/ACHATS 2026', 'x/FRAIS 2026'], nomsAVoir: 0 }, []);
  assert.deepEqual([r.complet, r.introuvables, (await jeu()).introuvables.length], [false, 2, 2]);
  assert.match((await jeu()).incomplet[0], /dossier vide ou absent/);
  // même PDF rangé dans les deux dossiers (deux id) : un document, un doublon ; modèle inconnu : à prouver, jeu incomplet
  const deux = [{ id: 'a', empreinte: sha(doc), texte: doc }, { id: 'f', empreinte: sha(doc), texte: doc }];
  r = await passer({ fichiers: [{ id: 'a', nom: NOM }, { id: 'f', nom: 'Facture 00100001.pdf' }], introuvables: [], nomsAVoir: 2 }, deux, 1);
  const j = await jeu();
  assert.deepEqual([r.documents, r.doublons, r.aProuver, r.complet, r.nomsAVoir, j.noms_a_voir, 'incomplet' in j], [1, 1, 1, false, 2, 2, false]);
  // dit par le robot en nombres seulement
  const robot = fs.readFileSync(new URL('../compta/preuves/charger.mjs', import.meta.url), 'utf8');
  assert.ok(robot.includes('${r.introuvables} dossier(s) introuvable(s)') && robot.includes('${r.nomsAVoir} nom(s) à voir'));
  assert.deepEqual(j.dossiers, E.dossiers);
  // le passage « depuis la base » compare ces dossiers ; les entrées à un seul dossier n'ont pas ce champ
  assert.deepEqual(jeuxAttendus('FCI', 2026).filter((x) => x.dossiers).map((x) => [x.entree, x.dossiers]), [['achats', E.dossiers]]);
});
