// Lot base 3b (21/12/2026) : comptes rendus de gérants en faits (compta/faits/gerant.js, api/_compta_faits_gerants.js). Textes
// inventés à la mise en page des vrais (pdftotext -layout) : montants sous les titres de colonnes imprimés, sections, mot de
// passe jamais gardé, 2e passage = 0 lecture, règles changées = jeu refait depuis les faits rangés sans relire les PDF.
import test from 'node:test';
import assert from 'node:assert/strict';
import { faitsGerant, jeuGerant } from '../compta/faits/gerant.js';
import { rangerGerant, lignesGerant } from '../api/_compta_faits_gerants.js';
import { creerFaits, stockageMemoire, valeurFait } from '../api/_faits.js';

const pad = (/** @type {string} */ g, /** @type {number} */ col, /** @type {string} */ v) => g.padEnd(col - v.length) + v;
const TEXTE = [
  '  Monsieur Exemple',
  'Mot de passe : SECRET123',
  '  1, rue Fictive', '  00000 VILLE', '  Relevé de gérance',
  pad(pad(pad(' IMMEUBLE - 1, rue Fictive', 98, 'Détail'), 117, 'Recettes'), 134, 'Dépenses'),
  '  Lot fictif/1 Appartement',
  pad('  Loyer', 106, '640,00'),
  pad('  Total période', 121, '640,00'),
  '  Dépenses de l\'immeuble',
  pad('              08/11/2025 avance du propriétaire', 121, '450,00'),
  pad('              17/11/2025 PLOMBIER - Remplacement joint', 140, '296,00'),
  pad(pad('              30/11/2025 Honoraires (640,00 x 4%)', 63, ''), 140, '25,60'),
  pad(pad('  Total      immeuble', 121, '1 090,00'), 139, '321,60'),
  pad('  Solde', 120, '768,40'),
  ''
].join('\n');
const SOURCE = { id: 'gerant-x', faits: { type: 'gerant', bien: 'bien-x', annee: 'periode', sections: { recette: '^Lot ', depense: "^Dépenses de l'immeuble$" }, cloture: '^Solde\\b', ignorer: '^Total\\s+immeuble\\b', colonnes: [['Détail', 'detail'], ['Recettes', 'credit'], ['Dépenses', 'debit']] } };
const SHA = 'b'.repeat(64);
const f1 = { id: 'G1', nom: '2025-11 - Gérant - Relevé.pdf', modifie: '2026-12-01T00:00:00Z' };

test('lot 3b : un montant sous un titre de colonne = un fait (position, libellé, date, colonne) ; mot de passe jamais gardé', () => {
  const { doc, faits } = faitsGerant({ texte: TEXTE, octetsSha: SHA, ...f1 });
  assert.ok(!JSON.stringify(faits).includes('SECRET123'));
  const serrure = faits.find(([, v]) => v.montant === 29600);
  assert.ok(serrure); assert.equal(serrure[1].date, '2025-11-17'); assert.equal(serrure[1].champs.colonne, 'Dépenses');
  assert.equal(TEXTE.slice(Number(/:o(\d+):/.exec(serrure[0])[1])).slice(0, 6), '296,00');
  assert.ok(!faits.some(([, v]) => v.montant === 64000 && v.champs.colonne === undefined), 'la base d\'un % n\'est pas un montant de colonne');
  assert.equal(doc[1].origine, 'texte');
  assert.throws(() => faitsGerant({ texte: 'rien\n', octetsSha: SHA, ...f1 }), /en-tête de colonnes/);
  assert.throws(() => faitsGerant({ texte: TEXTE, octetsSha: 'x', ...f1 }), /empreinte/);
});

test('lot 3b : jeu = classe par section imprimée, sens par colonne, exercice = période du nom, totaux', () => {
  const { doc, faits } = faitsGerant({ texte: TEXTE, octetsSha: SHA, ...f1 });
  const { jeu } = jeuGerant(2025, [{ doc: doc[0], ...f1, faits }], SOURCE, new Date('2026-12-01T00:00:00Z'));
  const j = jeu[1];
  assert.deepEqual(j.totaux, { recette: { detail: 64000, credit: 64000 }, depense: { credit: 45000, debit: 32160 }, solde: { credit: 76840 } });
  assert.equal(j.lignes.find((l) => l.montant === 29600).bien, 'bien-x');
  assert.equal(jeuGerant(2026, [{ doc: doc[0], ...f1, faits }], SOURCE, new Date()).jeu[1].hors_exercice, 1);
  assert.equal(jeuGerant(2025, [{ doc: doc[0], ...f1, nom: 'sans période.pdf', faits }], SOURCE, new Date()).jeu[1].a_prouver.length, 1);
  assert.throws(() => jeuGerant(2025, [], { id: 'x', faits: { type: 'gerant' } }, new Date()), /règles des faits absentes/);
});

test('lot 3b : rangerGerant = liste à lire, rangement, 2e passage 0 lecture ; règles changées = jeu refait sans relire ; fichier modifié = refus', async () => {
  const faits = creerFaits(stockageMemoire());
  const d = { faits, source: SOURCE, lister: async () => ({ ok: true, sources: [{ id: 'gerant-x', annee: [f1], precedente: [] }] }), maintenant: new Date('2026-12-01T00:00:00Z') };
  const a = await rangerGerant('jeton', 2025, 'gerant-x', {}, d);
  assert.deepEqual(a.aLire.map((x) => x.id), ['G1']); assert.equal(a.ecrites, 0);
  assert.match((await rangerGerant('jeton', 2025, 'gerant-x', { fichiers: [{ ...f1, modifie: 'autre', octetsSha: SHA, texte: TEXTE }] }, d)).erreur, /modifié/);
  const b = await rangerGerant('jeton', 2025, 'gerant-x', { fichiers: [{ ...f1, octetsSha: SHA, texte: TEXTE }] }, d);
  assert.equal(b.ok, true); assert.equal(b.lus, 1); assert.ok(b.lignes > 0);
  const c = await rangerGerant('jeton', 2025, 'gerant-x', {}, { ...d, maintenant: new Date('2026-12-01T00:01:00Z') });
  assert.equal(c.deja, true); assert.equal(c.ecrites, 0);
  const src2 = { ...SOURCE, faits: { ...SOURCE.faits, ignorer: '^(Total|Solde)\\b' } };
  const e = await rangerGerant('jeton', 2025, 'gerant-x', {}, { ...d, source: src2, maintenant: new Date('2026-12-01T00:02:00Z') });
  assert.equal(e.lus, 0); assert.equal(e.relus, 1); assert.equal(e.ecrites, 2, 'jeu + fin seulement');
  const v = await lignesGerant('gerant-x', 2025, faits);
  assert.ok(!v.lignes.some((l) => l.classe === 'solde')); assert.equal(v.complet, false, 'solde écarté = contrôle impossible (lot 3c)'); assert.match(v.a_prouver[0].raison, /aucun solde/);
  assert.match((await rangerGerant('jeton', 2025, 'inconnue', {}, { ...d, source: undefined })).erreur, /source sans lecteur/);
});

// Lot base 3c (21/12/2026) : relecture 3b (M1 à M4 et faibles).
test('lot 3c : mot de passe sur la ligne suivant son étiquette jamais gardé ; milliers à point lus', () => {
  const t = TEXTE.replace('Mot de passe : SECRET123', 'Mot de passe :\n   ZZSECRET99').replace(pad('              08/11/2025 avance du propriétaire', 121, '450,00'), pad('              08/11/2025 avance du propriétaire', 121, '1.450,00'));
  const { faits } = faitsGerant({ texte: t, octetsSha: SHA, ...f1 });
  assert.ok(!JSON.stringify(faits).includes('ZZSECRET99'));
  assert.ok(faits.some(([, v]) => v.montant === 145000));
});

test('lot 3c : solde imprimé = crédits − débits lus, sinon à prouver avec l\'écart ; sans solde = à prouver', () => {
  const ok = jeuGerant(2025, [{ doc: 'doc:' + SHA + ':v', ...f1, faits: faitsGerant({ texte: TEXTE, octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1];
  assert.deepEqual(ok.a_prouver, []);
  const faux = TEXTE.replace(pad('  Solde', 120, '768,40'), pad('  Solde', 120, '778,40'));
  const j = jeuGerant(2025, [{ doc: 'doc:' + SHA + ':v', ...f1, faits: faitsGerant({ texte: faux, octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1];
  assert.equal(j.a_prouver.length, 1); assert.match(j.a_prouver[0].raison, /solde imprimé différent/); assert.equal(j.a_prouver[0].ecart, -1000);
  const sans = TEXTE.replace(pad('  Solde', 120, '768,40'), '');
  const k = jeuGerant(2025, [{ doc: 'doc:' + SHA + ':v', ...f1, faits: faitsGerant({ texte: sans, octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1];
  assert.match(k.a_prouver[0].raison, /aucun solde imprimé/);
});

test('lot 3c : colonne ambiguë tranchée seulement par la section (config), sinon sans sens', () => {
  const t = [pad(pad(pad('  En-tête', 40, 'DEBIT'), 52, 'CREDIT'), 53, ''), pad(pad('  ', 50, 'Appelé'), 51, 'Réglé'), 'Votre compte', pad('  Versement', 51, '10,00'), pad('  Solde', 51, '10,00'), ''].join('\n');
  const { faits } = faitsGerant({ texte: t, octetsSha: SHA, ...f1 });
  assert.ok(faits.some(([, v]) => v.champs.colonnes_ambigues));
  const src = { id: 'g', faits: { type: 'gerant', bien: 'b', annee: 'periode', sections: { compte: '^Votre compte$' }, cloture: '^Solde$', colonnes: [['DEBIT', 'debit'], ['CREDIT', 'credit'], ['Appelé', 'memoire'], ['Réglé', 'memoire']] } };
  const sans = jeuGerant(2025, [{ doc: 'doc:' + SHA + ':v', ...f1, faits }], src, new Date()).jeu[1];
  assert.equal(sans.lignes.length, 0); assert.ok(sans.sans_sens >= 2);
  const avec = jeuGerant(2025, [{ doc: 'doc:' + SHA + ':v', ...f1, faits }], { ...src, faits: { ...src.faits, sens_par_section: { compte: ['credit', 'debit'], solde: ['credit', 'debit'] } } }, new Date()).jeu[1];
  assert.deepEqual(avec.totaux, { compte: { credit: 1000 }, solde: { credit: 1000 } }); assert.deepEqual(avec.a_prouver, []);
});

test('lot 3c : mois absents et mois en double à prouver (frequence mensuelle) ; période 2025-13 refusée', () => {
  const { faits } = faitsGerant({ texte: TEXTE, octetsSha: SHA, ...f1 });
  const src = { ...SOURCE, faits: { ...SOURCE.faits, frequence: 'mensuelle' } };
  const j = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits }, { doc: 'doc:b', ...f1, nom: '2025-11 - bis.pdf', faits }], src, new Date()).jeu[1];
  assert.equal(j.a_prouver.filter((a) => /mois absent/.test(a.raison)).length, 11);
  assert.equal(j.a_prouver.filter((a) => /même mois/.test(a.raison)).length, 1);
  assert.match(jeuGerant(2025, [{ doc: 'doc:a', ...f1, nom: '2025-13 - x.pdf', faits }], SOURCE, new Date()).jeu[1].a_prouver[0].raison, /illisible/);
});

test('lot 3c : décembre rangé l\'année suivante lu ; fichier de l\'an passé hors exercice jamais lu ; jeu sans empreinte de texte = relu', async () => {
  const faits = creerFaits(stockageMemoire());
  const dec = { id: 'G12', nom: '2025-12 - Gérant - Relevé.pdf', modifie: '2026-12-02T00:00:00Z' };
  const vieux = { id: 'G0', nom: '2024-12 - Gérant - Relevé.pdf', modifie: '2025-01-02T00:00:00Z' };
  const lister = async (/** @type {string} */ _at, /** @type {number} */ an) => (an === 2025 ? { ok: true, sources: [{ id: 'gerant-x', annee: [f1], precedente: [vieux] }] } : { ok: true, sources: [{ id: 'gerant-x', annee: [dec], precedente: [] }] });
  const d = { faits, source: SOURCE, lister, maintenant: new Date('2026-12-01T00:00:00Z') };
  const a = await rangerGerant('jeton', 2025, 'gerant-x', {}, d);
  assert.deepEqual(a.aLire.map((x) => x.id).sort(), ['G1', 'G12']);
  const b = await rangerGerant('jeton', 2025, 'gerant-x', { fichiers: [{ ...f1, octetsSha: SHA, texte: TEXTE }, { ...dec, octetsSha: 'c'.repeat(64), texte: TEXTE }] }, d);
  assert.equal(b.ok, true); assert.equal(b.lus, 2);
  const actif = await faits.jeuActif('gerant-x', 2025);
  assert.ok(actif.valeur.docs.every((/** @type {any} */ x) => /^[0-9a-f]{64}$/.test(x.texte_sha)));
  assert.equal((await rangerGerant('jeton', 2025, 'gerant-x', {}, { ...d, maintenant: new Date('2026-12-01T00:01:00Z') })).deja, true);
});

// Lot base 3d (21/12/2026) : relecture de 3c.
test('lot 3d : étiquettes sans « : », MDP, insécables : valeur jamais gardée, montants masqués comptés', () => {
  for (const etiquette of ['Mot de passe', 'Mot\u00a0de passe -', 'MDP :']) {
    const t = TEXTE.replace(pad('  Loyer', 106, '640,00'), `  ${etiquette}\n   ZZSECRET99\n   ZZSUITE77\n` + pad('  Loyer', 106, '640,00'));
    const { faits } = faitsGerant({ texte: t, octetsSha: SHA, ...f1 });
    assert.ok(!JSON.stringify(faits).includes('ZZSECRET99') && !JSON.stringify(faits).includes('ZZSUITE77'), etiquette);
  }
  const t2 = TEXTE.replace(pad('  Loyer', 106, '640,00'), 'Mot de passe :\n' + pad('  Loyer', 106, '640,00'));
  const { faits } = faitsGerant({ texte: t2, octetsSha: SHA, ...f1 });
  const j = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits }], SOURCE, new Date()).jeu[1];
  assert.ok(j.hors_colonne >= 2, 'les lignes masquées et leurs montants sont comptés, jamais perdus en silence');
});

test('lot 3d : montant hors colonne compté (base d\'un % exclue), nombre illisible compté sans refuser le document', () => {
  const t = TEXTE.replace(pad('  Loyer', 106, '640,00'), pad('  Loyer', 106, '640,00') + '\n' + pad('  Égaré', 60, '12,00') + '\n' + pad('  Réf', 121, '1.234.56'));
  const { faits } = faitsGerant({ texte: t, octetsSha: SHA, ...f1 });
  const j = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits }], SOURCE, new Date()).jeu[1];
  assert.equal(j.hors_colonne, 2);
  assert.equal(jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: TEXTE, octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1].hors_colonne, 0, 'la base « 640,00 x 4% » n\'est pas comptée');
});

test('lot 3d : 2e compte rendu d\'un même mois non compté ; même PDF relu avec un autre texte = faits rangés repris', async () => {
  const { faits: l } = faitsGerant({ texte: TEXTE, octetsSha: SHA, ...f1 });
  const j = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: l }, { doc: 'doc:b', ...f1, nom: '2025-11 - bis.pdf', faits: l }], SOURCE, new Date()).jeu[1];
  assert.equal(j.totaux.solde.credit, 76840);
  const faits = creerFaits(stockageMemoire());
  const d = { faits, source: SOURCE, lister: async () => ({ ok: true, sources: [{ id: 'gerant-x', annee: [f1], precedente: [] }] }), maintenant: new Date('2026-12-01T00:00:00Z') };
  assert.equal((await rangerGerant('jeton', 2025, 'gerant-x', { fichiers: [{ ...f1, octetsSha: SHA, texte: TEXTE }] }, d)).ok, true);
  const f2 = { ...f1, modifie: '2026-12-05T00:00:00Z' };
  const d2 = { ...d, lister: async () => ({ ok: true, sources: [{ id: 'gerant-x', annee: [f2], precedente: [] }] }), maintenant: new Date('2026-12-05T00:00:00Z') };
  const r = await rangerGerant('jeton', 2025, 'gerant-x', { fichiers: [{ ...f2, octetsSha: SHA, texte: TEXTE.replace('Monsieur', 'Madame  ') }] }, d2);
  assert.equal(r.ok, true, JSON.stringify(r)); assert.equal(r.ecrites, 2, 'jeu + fin seulement, aucun fait réécrit');
});

// Lot base 3d bis (21/12/2026) : relecture 1 de 3d (2 graves).
test('lot 3d bis : montant hors colonne en début de ligne et titre de la même ligne = deux clés distinctes', () => {
  const t = TEXTE.replace(pad('  Loyer', 106, '640,00'), pad('  Loyer', 106, '640,00') + '\n12,50 frais divers');
  const { faits } = faitsGerant({ texte: t, octetsSha: SHA, ...f1 });
  assert.equal(new Set(faits.map(([k]) => k)).size, faits.length);
  assert.equal(jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits }], SOURCE, new Date()).jeu[1].hors_colonne, 1);
});

test('lot 3d bis : deux étiquettes sur une ligne, étiquettes variées ou coupées : valeur jamais gardée', () => {
  for (const [etiquette, valeur] of [['Identifiant :      Mot de passe :', '   ZZID1     ZZSECRET13'], ['Identifiant : ZZID2   Mot de passe :', '   ZZSECRET14'], ['Mot-de-passe :', '  ZZSECRET15'], ['Code accès :', '  ZZSECRET16'], ['Pass :', '  ZZSECRET17'], ['  Mot de\n  passe :', '  ZZSECRET18']]) {
    const t = TEXTE.replace(pad('  Loyer', 106, '640,00'), `${etiquette}\n${valeur}\n` + pad('  Loyer', 106, '640,00'));
    const s = JSON.stringify(faitsGerant({ texte: t, octetsSha: SHA, ...f1 }).faits);
    assert.ok(!/ZZSECRET|ZZID/.test(s), etiquette);
  }
});

test('lot 3d bis : nombre non lu compté illisible ; ligne « controlee » seulement en débit/crédit d\'un compte rendu juste', () => {
  const t = TEXTE.replace(pad('  Loyer', 106, '640,00'), pad('  Loyer', 106, '640,00') + '\n' + pad('  Divers', 121, '1.234,567'));
  const j = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: t, octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1];
  assert.ok(j.hors_colonne >= 1);
  const ok = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: TEXTE, octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1];
  assert.ok(ok.lignes.filter((l) => l.sens === 'detail').every((l) => !l.controlee));
  assert.ok(ok.lignes.filter((l) => l.sens === 'debit').every((l) => l.controlee));
  const faux = TEXTE.replace(pad('  Solde', 120, '768,40'), pad('  Solde', 120, '778,40'));
  assert.ok(jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: faux, octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1].lignes.every((l) => !l.controlee));
});

// Lot base 3d ter (21/12/2026) : relecture 2 de 3d.
test('lot 3d ter : étiquette suivie d\'un texte, au pluriel, entre parenthèses ou inconnue jusqu\'ici : 3 lignes suivantes masquées', () => {
  for (const etiquette of ['Vos mots de passe :', 'Codes d\'accès :', 'Mot de passe (provisoire) :', 'Mot de passe : voir ci-dessous', 'Mot de passe :       Loyer 10,00', 'Pwd', 'Code confidentiel', '  Mot\n  de passe :']) {
    const t = TEXTE.replace(pad('  Loyer', 106, '640,00'), `${etiquette}\n  ZZSECRET1\n  ZZSECRET2 Recettes Dépenses\n  ZZSECRET3\n` + pad('  Loyer', 106, '640,00'));
    const s = JSON.stringify(faitsGerant({ texte: t, octetsSha: SHA, ...f1 }).faits);
    assert.ok(!/ZZSECRET/.test(s), etiquette);
  }
});

test('lot 3d ter : montant sans séparateur de milliers lu ; signe imprimé (parenthèses, moins final) gardé', () => {
  const t = TEXTE.replace(pad('              17/11/2025 PLOMBIER - Remplacement joint', 140, '296,00'), pad('              17/11/2025 PLOMBIER - Remplacement joint', 140, '1296,00'))
    .replace(pad('  Loyer', 106, '640,00'), pad('  Loyer', 106, '640,00') + '\n' + pad('  Avoir', 105, '(12,00)') + '\n' + pad('  Avoir', 105, '13,00-'));
  const { faits } = faitsGerant({ texte: t, octetsSha: SHA, ...f1 });
  assert.ok(faits.some(([, v]) => v.montant === 129600));
  assert.ok(faits.some(([, v]) => v.montant === -1200)); assert.ok(faits.some(([, v]) => v.montant === -1300));
});

// Lot base 3d quater (21/12/2026) : relecture 3 de 3d.
test('lot 3d quater : titre de section masqué = compté (jamais un faux complet) ; référence « 2025.12 » jamais un montant ; nouvelles étiquettes', () => {
  const t = TEXTE.replace("  Dépenses de l'immeuble", "  Pass Navigo gardien\n  Dépenses de l'immeuble");
  const j = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: t, octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1];
  assert.ok(j.hors_colonne >= 1);
  const r = TEXTE.replace(pad('  Loyer', 106, '640,00'), pad('  Loyer', 106, '640,00') + '\n' + pad('  Appel n°', 106, '2025.12'));
  const { faits } = faitsGerant({ texte: r, octetsSha: SHA, ...f1 });
  assert.ok(!faits.some(([, v]) => v.montant === 202512)); assert.ok(faits.some(([, v]) => v.champs.illisible));
  for (const e of ['Code de connexion :', 'Secret :', 'Passe :', 'Code PIN :', 'Digicode :', 'Passcode :', 'Utilisateur :', 'User :', 'M.d.p. :', 'Code :']) {
    const x = TEXTE.replace(pad('  Loyer', 106, '640,00'), `${e} ZZV1\n  ZZV2\n` + pad('  Loyer', 106, '640,00'));
    assert.ok(!/ZZV/.test(JSON.stringify(faitsGerant({ texte: x, octetsSha: SHA, ...f1 }).faits)), e);
  }
});

test('lot 3d quinquies : nombre non lu sur une ligne d\'en-tête compté ; « passé » ne masque rien ; nouvelles étiquettes', () => {
  const t = TEXTE.replace(pad(pad(pad(' IMMEUBLE - 1, rue Fictive', 98, 'Détail'), 117, 'Recettes'), 134, 'Dépenses'), pad(pad(pad(pad(' IMMEUBLE - 1, rue Fictive', 60, '1234.50'), 98, 'Détail'), 117, 'Recettes'), 134, 'Dépenses'));
  assert.ok(jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: t, octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1].hors_colonne >= 1);
  const p = TEXTE.replace("  Dépenses de l'immeuble", "  Régularisation exercice passé\n  Dépenses de l'immeuble");
  assert.equal(jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: p, octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1].hors_colonne, 0);
  for (const e of ['Username :', 'Pswd', 'PW :', 'Wifi :', 'Clé :', 'Accès :', 'E-mail de connexion :', 'Code d\'entrée :', 'Code immeuble :', 'Interphone :', 'mot2passe']) {
    const x = TEXTE.replace(pad('  Loyer', 106, '640,00'), `${e} ZZV1\n  ZZV2\n` + pad('  Loyer', 106, '640,00'));
    assert.ok(!/ZZV/.test(JSON.stringify(faitsGerant({ texte: x, octetsSha: SHA, ...f1 }).faits)), e);
  }
});

test('lot 3d sexies : espace fine ou apostrophe de milliers lue entière ; signes moins typographiques ; tiret isolé = illisible ; une décimale à point comptée ; totaux contrôlés', () => {
  const remplacer = (/** @type {string} */ a, /** @type {string} */ b) => TEXTE.replace(pad('              17/11/2025 PLOMBIER - Remplacement joint', 140, '296,00'), pad('              17/11/2025 PLOMBIER - Remplacement joint', 140, a)).replace(pad('  Solde', 120, '768,40'), pad('  Solde', 120, b));
  for (const [a, sol] of [['1\u202f296,00', '−197,00'], ['1’296,00', '–197,00']]) {
    const { faits } = faitsGerant({ texte: remplacer(a, sol), octetsSha: SHA, ...f1 });
    assert.ok(faits.some(([, v]) => v.montant === 129600), a);
  }
  for (const a of ['- 296,00', '296,00 -']) {
    const j = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: remplacer(a, '768,40'), octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1];
    assert.ok(j.hors_colonne >= 1, a);
  }
  const j = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: TEXTE.replace(pad('  Loyer', 106, '640,00'), pad('  Loyer', 106, '640,00') + '\n' + pad('  Divers', 106, '12.5')), octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1];
  assert.ok(j.hors_colonne >= 1);
  const ok = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: TEXTE, octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1];
  assert.equal(ok.totaux_controles.recette.detail, undefined, 'la ligne « Détail » ne vaut pas preuve'); assert.equal(ok.totaux_controles.depense.debit, 32160);
});

test('lot 3d septies : tout entourage non reconnu du montant (espaces spéciales, tabulation, tirets, « -€ », « €- », DB) = illisible, jamais lu', () => {
  const ligneSerrure = pad('              17/11/2025 PLOMBIER - Remplacement joint', 140, '296,00');
  for (const forme of ['1\u2003296,00', '1\t296,00', '1_296,00', '-€296,00', '296,00 €-', '296,00 DB', ':- 296,00', '\u2012296,00', '=- 296,00']) {
    const t = TEXTE.replace(ligneSerrure, pad('              17/11/2025 PLOMBIER - Remplacement joint', 140, forme));
    const { faits } = faitsGerant({ texte: t, octetsSha: SHA, ...f1 });
    assert.ok(!faits.some(([, v]) => v.montant === 29600 || v.montant === -29600 && !forme.includes('\u2012')), forme);
    assert.ok(jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits }], SOURCE, new Date()).jeu[1].hors_colonne >= 1 || faits.some(([, v]) => v.montant === -29600), forme);
  }
  const b = TEXTE.replace(pad('  Loyer', 106, '640,00'), pad('  Loyer', 106, '640,00') + '\nBadge : 4821\n  ZZB\n');
  assert.ok(!/4821|ZZB/.test(JSON.stringify(faitsGerant({ texte: b, octetsSha: SHA, ...f1 }).faits)));
});

test('lot 3d octies : chiffre juste avant le montant (milliers coupés par des espaces) = illisible ; « code … chiffres » masqué ; suffixe DEB', () => {
  const l = pad('              17/11/2025 PLOMBIER - Remplacement joint', 140, '296,00');
  for (const forme of ['1  296,00', '1 1 296,00', '296,00 DEB', '296,00 débiteur', '-.  296,00']) {
    const { faits } = faitsGerant({ texte: TEXTE.replace(l, pad('              17/11/2025 PLOMBIER - Remplacement joint', 140, forme)), octetsSha: SHA, ...f1 });
    assert.ok(!faits.some(([, v]) => Math.abs(v.montant) === 29600 || v.montant === 129600), forme);
  }
  for (const e of ['Code 4821', 'Code garage 4821', 'Code du garage : 4821', 'Code de la porte :\n  ZZ4821X']) {
    const x = TEXTE.replace(pad('  Loyer', 106, '640,00'), `${e}\n  ZZSUITE\n` + pad('  Loyer', 106, '640,00'));
    assert.ok(!/4821|ZZSUITE/.test(JSON.stringify(faitsGerant({ texte: x, octetsSha: SHA, ...f1 }).faits)), e);
  }
});

test('lot 3d nonies : chiffre puis séparateur puis espaces avant le montant = illisible', () => {
  const l = pad('              17/11/2025 PLOMBIER - Remplacement joint', 140, '296,00');
  for (const forme of ['1.  296,00', '1,  296,00', '1\'  296,00']) {
    const { faits } = faitsGerant({ texte: TEXTE.replace(l, pad('              17/11/2025 PLOMBIER - Remplacement joint', 140, forme)), octetsSha: SHA, ...f1 });
    assert.ok(!faits.some(([, v]) => Math.abs(v.montant) === 29600), forme);
  }
});

test('lot 3e : étiquettes « Alarme » et « Sésame » masquées comme les autres identifiants', () => {
  for (const [etiquette, v] of [['  Alarme :', '4711,25'], ['  Sésame :', '9876,50']]) {
    const t = TEXTE.replace('  Lot fictif/1 Appartement', '  Lot fictif/1 Appartement\n' + pad(etiquette, 106, v));
    const { faits } = faitsGerant({ texte: t, octetsSha: SHA, ...f1 });
    assert.ok(!JSON.stringify(faits).includes(v.slice(0, 4)), etiquette);
    assert.ok(faits.some(([, x]) => x.champs && x.champs.nombres_masques === 1), etiquette);
  }
});

test('lot 3f : base d\'un pourcentage à une décimale (« 640,5 x 4% ») jamais comptée illisible', () => {
  const t = TEXTE.replace('Honoraires (640,00 x 4%)', 'Honoraires (640,5 x 4%) ');
  const j = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: t, octetsSha: SHA, ...f1 }).faits }], SOURCE, new Date()).jeu[1];
  assert.equal(j.hors_colonne, 0);
});

test('lot 3f : montant d\'une mention imprimée (config « mention », ex. solde du compte d\'un locataire) compté à part, jamais une ligne', () => {
  const t = TEXTE.replace('  Lot fictif/1 Appartement', '  Lot fictif/1 Appartement\n  DUPONT Exemple (Solde débiteur : 1 234,56) entré le 01/01/2020');
  const docs = [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: t, octetsSha: SHA, ...f1 }).faits }];
  const sans = jeuGerant(2025, docs, SOURCE, new Date()).jeu[1];
  assert.equal(sans.hors_colonne, 1, 'sans règle de mention : compté hors colonne (jeu non complet)');
  const avec = jeuGerant(2025, docs, { ...SOURCE, faits: { ...SOURCE.faits, mention: '\\(Solde (?:créditeur|débiteur) : (\\d{1,3}(?:[ \\u00a0.]\\d{3})*,\\d{2})\\)' } }, new Date()).jeu[1];
  assert.equal(avec.hors_colonne, 0); assert.equal(avec.mentions, 1);
  assert.deepEqual(avec.totaux, sans.totaux, 'aucune ligne ni total changé');
  // un autre montant hors colonne de la même ligne reste compté
  const t2 = t.replace('entré le 01/01/2020', 'entré le 01/01/2020   99,00');
  const deux = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: t2, octetsSha: SHA, ...f1 }).faits }], { ...SOURCE, faits: { ...SOURCE.faits, mention: '\\(Solde (?:créditeur|débiteur) : (\\d{1,3}(?:[ \\u00a0.]\\d{3})*,\\d{2})\\)' } }, new Date()).jeu[1];
  assert.equal(deux.hors_colonne, 1); assert.equal(deux.mentions, 1);
});

test('lot 3f : un montant de même valeur que la mention, imprimé ailleurs sur la ligne, reste hors colonne (jamais un faux complet)', () => {
  const MENTION = '\\(Solde (?:créditeur|débiteur) : (\\d{1,3}(?:[ \\u00a0.]\\d{3})*,\\d{2})\\)';
  const src = { ...SOURCE, faits: { ...SOURCE.faits, mention: MENTION } };
  for (const ligne of ['  DUPONT Exemple (Solde débiteur : 37,20)  37,20', '  37,20  versé DUPONT Exemple (Solde créditeur : 37,20)']) {
    const t = TEXTE.replace('  Lot fictif/1 Appartement', '  Lot fictif/1 Appartement\n' + ligne);
    const j = jeuGerant(2025, [{ doc: 'doc:a', ...f1, faits: faitsGerant({ texte: t, octetsSha: SHA, ...f1 }).faits }], src, new Date()).jeu[1];
    assert.equal(j.mentions, 1, ligne); assert.equal(j.hors_colonne, 1, ligne);
  }
});

test('lot 3f : les champs de place du montant passent les gardes des faits (rangement réel)', async () => {
  const t = TEXTE.replace('  Lot fictif/1 Appartement', '  Lot fictif/1 Appartement\n  DUPONT Exemple (Solde débiteur : 1 234,56) entré le 01/01/2020');
  const { faits } = faitsGerant({ texte: t, octetsSha: SHA, ...f1 });
  const f = faits.find(([, v]) => v.champs && v.champs.hors_colonne);
  assert.ok(f && typeof f[1].champs.entourage === 'string' && Number.isInteger(f[1].champs.debut_valeur));
  assert.doesNotThrow(() => valeurFait(f[1]));
});

test('lot 3f (relecture 2) : un secret autour d\'un montant hors colonne = aucun entourage gardé (montant toujours hors colonne)', () => {
  const jeton = 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
  const t = TEXTE.replace('  Lot fictif/1 Appartement', '  Lot fictif/1 Appartement\n  ref ' + jeton + ' 37,20 ok');
  const { faits } = faitsGerant({ texte: t, octetsSha: SHA, ...f1 });
  assert.ok(!JSON.stringify(faits).includes(jeton));
  const f = faits.find(([, v]) => v.champs && v.champs.hors_colonne);
  assert.ok(f); assert.equal(f[1].champs.entourage, undefined);
});

test('lot 3f (relecture 3) : secret coupé par la fenêtre (début hors fenêtre, fin coupée, carte) = aucun entourage gardé', () => {
  const g = 'ghp_' + 'A1b2C3d4E5f6G7h8I9j0K1l2M3n4O5p6Q7r8';
  const lignes = [
    '  ref Bearer ' + 'Zx9Yw8Vu7Ts6Rq5Po4Nm3Lk2Ji1Hg0Fe' + ' ' + 'a'.repeat(25) + ' 37,20',
    '  ref ' + g + ' ' + 'b'.repeat(30) + ' 37,20',
    '  versement 37,20 ' + g,
    '  carte 4111 1111 1111 1111 ' + 'c'.repeat(40) + ' 37,20',
    '  code€12345678 versé 37,20',
    '  carte 4111€1111€1111€1111 versé 37,20',
    '  Bearer€Zx9Yw8Vu7Ts6Rq5Po4Nm3Lk2Ji1Hg0Fe 37,20'
  ];
  for (const l of lignes) {
    const t = TEXTE.replace('  Lot fictif/1 Appartement', '  Lot fictif/1 Appartement\n' + l);
    const { faits } = faitsGerant({ texte: t, octetsSha: SHA, ...f1 });
    const h = faits.filter(([, v]) => v.champs && v.champs.hors_colonne);
    assert.ok(h.length, l);
    for (const [, v] of h) assert.equal(v.champs.entourage, undefined, l);
    assert.ok(!/Zx9Yw8|I9j0K1l2|1111 1111|1111€1111|12345678/.test(JSON.stringify(faits)), l);
  }
});
