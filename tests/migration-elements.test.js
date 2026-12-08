// Migration des éléments des attentes (refonte agenda, lot 1a ; spécifications techniques § 2.1 ; plan de tests REL4, partie
// migration). Fausse base (baseMemoire) et faux Notion : aucune vraie donnée. Couvre : éléments à la création, lecture des Notes
// (☑ / ➜), fusion (seulement des ajouts), essai à blanc (rien écrit), paquets de 20, relance sans dégât, drapeau, comparaison
// avant / après, porte des 26 h, colonne absente, attentes d'un seul côté, garde « sans drapeau, elements vide = sautée »,
// bascule de la fermeture (titre changé, coche écrite dans les Notes), retour arrière.
// NON COUVERT : la question « rang 2, étalée » pour une attente d'un seul côté (file des questions, QUE2 à QUE5) ; REL10 (lot 1b).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { baseMemoire } from '../api/_coeur/base.js';
import { coeur } from '../api/_coeur/index.js';
import { elementsInitiaux, elementsDepuisNotion, fusionner, planMigration, migrerElements, retourElements, comparerMigration, remplirElements, versStocke, attentesAVoir, DRAPEAU } from '../api/_coeur/ecrire2.js';
import { evaluerAttente, verifierAttentes, reglesDansNotes } from '../api/_fermeture.js';

const OK = async () => ({ ok: true });
const TITRE = (i) => `Société ${i} : devis toiture, attestation 2026 et plan cadastral`;
const notionDe = (n) => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, dossier: TITRE(i), notes: i % 2 ? '☑ devis toiture — mail de Paul « devis » (03/12)\n➜ plan cadastral — tâche : Signer le plan' : '' }));
const baseDe = (notion, extra = []) => baseMemoire({ qg_relances: [...notion.map((r, i) => ({ id: `b${i}`, objet: r.dossier, statut: 'ouverte', notion_id: r.id, version: 1 })), ...extra] });
const etats = (els) => els.map((e) => e.etat);

test('création : « Qui : A, B et C » donne A, B, C ; sinon un seul élément ; tous ouverts ; colonne absente = jamais d’erreur', async () => {
  assert.deepEqual(elementsInitiaux('Agence : bail signé, état des lieux et clés').map((e) => [e.libelle, e.etat]), [['bail signé', 'ouvert'], ['état des lieux', 'ouvert'], ['clés', 'ouvert']]);
  assert.equal(elementsInitiaux('Attestation assurance habitation').length, 1);
  const c = coeur({ base: baseMemoire(), aujourdhui: () => '2026-12-07' });
  const { relance } = await c.creerRelance({ objet: 'Agence : bail signé et clés', contact: 'Agence', envoye_le: '2026-12-07' });
  assert.deepEqual(relance.elements.map((e) => e.libelle), ['bail signé', 'clés']);
  const b = baseMemoire(); const vraie = b.modifier; b.modifier = async () => { throw new Error('column "elements" does not exist'); };
  const r2 = (await coeur({ base: b, aujourdhui: () => '2026-12-07' }).creerRelance({ objet: 'Notaire : acte', contact: 'Notaire', envoye_le: '2026-12-07' })).relance;
  assert.equal(r2.objet, 'Notaire : acte'); assert.equal(r2.elements, undefined); b.modifier = vraie;
  assert.equal((await remplirElements(b, { id: 'x', elements: [{ libelle: 'déjà' }] })).elements[0].libelle, 'déjà');
});

test('Notes Notion : ☑ = coché, ➜ = tâche, avec la preuve ; ligne sans élément du titre comptée à part', () => {
  const { elements, orphelines } = elementsDepuisNotion({ dossier: TITRE(0), notes: '2026-12-01 : rappel\n☑ devis toiture — mail de Paul « devis » (03/12)\n➜ plan cadastral — tâche : Signer le plan\n☑ ancien élément — fichier' });
  assert.deepEqual(etats(elements), ['coche', 'ouvert', 'tache']);
  assert.match(elements[0].preuve, /mail de Paul/);
  assert.equal(orphelines, 1);
});

test('fusion : seulement des ajouts ; un réglé ne redevient jamais ouvert', () => {
  const stock = [{ libelle: 'bail signé', etat: 'coche', preuve: 'fichier' }, { libelle: 'clés', etat: 'ouvert' }];
  const n = [{ libelle: 'bail signé', etat: 'ouvert' }, { libelle: 'clés', etat: 'coche', preuve: 'mail' }, { libelle: 'diagnostic amiante', etat: 'ouvert' }];
  const f = fusionner(stock, n);
  assert.deepEqual(f.map((e) => [e.libelle, e.etat]), [['bail signé', 'coche'], ['clés', 'coche'], ['diagnostic amiante', 'ouvert']]);
  assert.equal(f[0].preuve, 'fichier');
  assert.deepEqual(fusionner(f, n), f, 'deux fois = pareil');
});

test('essai à blanc : rapport seul, rien écrit, aucune porte ; attentes d’un seul côté et titres sans mot listés', async () => {
  const notion = [...notionDe(3), { id: 'seul', dossier: 'Mairie : permis' }, { id: 'n9', dossier: 'Re' }];
  const base = baseDe(notion.slice(0, 3), [{ id: 'orph', objet: 'Banque : relevé', statut: 'ouverte', notion_id: null, version: 1 }, { id: 'b9', objet: 'Re', statut: 'ouverte', notion_id: 'n9', version: 1 }]);
  let porte = 0;
  const r = await migrerElements({ base, lireNotion: async () => notion, porte: async () => { porte++; }, colonne: async () => false });
  assert.equal(porte, 0);
  assert.deepEqual([r.essai, r.colonne, r.attentes, r.a_ecrire, r.elements, r.regles, r.sans_element.length], [true, false, 3, 3, 9, 2, 1]);
  assert.deepEqual(r.seul_notion.map((x) => x.notion_id), ['seul']);
  assert.deepEqual(r.seul_base.map((x) => x.id), ['orph']);
  assert.ok(base.tables.qg_relances.every((x) => x.elements === undefined));
  assert.equal(base.kv.has(DRAPEAU), false);
});

test('écriture : paquets de 20, relance sans dégât, drapeau seulement à la fin ; attente déjà remplie complétée, jamais vidée', async () => {
  const notion = notionDe(45), base = baseDe(notion);
  const lire = async () => notion;
  const a = await migrerElements({ base, lireNotion: lire, ecrire: true, porte: OK, aujourdhui: '2026-12-24' });
  assert.deepEqual([a.ecrites, a.restantes], [20, 25]);
  assert.equal(base.kv.has(DRAPEAU), false);
  // attente créée après la mise en ligne : déjà remplie, un élément coché par la fermeture dans la base ; ses Notes disent « ☑ devis, ➜ plan »
  base.tables.qg_relances[31].elements = [{ libelle: 'devis toiture', etat: 'ouvert' }, { libelle: 'attestation 2026', etat: 'coche', preuve: 'fichier' }];
  const b = await migrerElements({ base, lireNotion: lire, ecrire: true, porte: OK });
  assert.deepEqual([b.ecrites, b.restantes], [20, 5]);
  const c = await migrerElements({ base, lireNotion: lire, ecrire: true, porte: OK, aujourdhui: '2026-12-24' });
  assert.deepEqual([c.restantes, c.ok], [0, true]);
  assert.deepEqual(base.tables.qg_relances[31].elements.map((e) => [e.libelle, e.etat]), [['devis toiture', 'coche'], ['attestation 2026', 'coche'], ['plan cadastral', 'tache']]);
  assert.equal(base.kv.get(DRAPEAU).le, '2026-12-24');
  // la fermeture coche encore après : relancée, la migration n'écrit rien et ne bloque pas
  base.tables.qg_relances[0].elements[1] = { ...base.tables.qg_relances[0].elements[1], etat: 'coche', preuve: 'mail' };
  const versions = base.tables.qg_relances.map((x) => x.version);
  const e = await migrerElements({ base, lireNotion: lire, ecrire: true, porte: OK });
  assert.deepEqual([e.ecrites, e.ok], [0, true]); assert.deepEqual(base.tables.qg_relances.map((x) => x.version), versions, 'relancée : rien réécrit');
});

test('écriture ratée (version changée) : comptée en restantes, jamais de drapeau ; titre sans mot : pas de boucle', async () => {
  const notion = [...notionDe(2), { id: 'n9', dossier: 'Re' }], base = baseDe(notion);
  const vraie = base.modifier; let n = 0;
  base.modifier = async (...x) => { if (n++ === 0) throw Object.assign(new Error('modifié entre-temps'), { concurrence: true }); return vraie(...x); };
  const a = await migrerElements({ base, lireNotion: async () => notion, ecrire: true, porte: OK });
  assert.deepEqual([a.ecrites, a.restantes, a.erreurs.length], [1, 1, 1]); assert.equal(base.kv.has(DRAPEAU), false);
  const b = await migrerElements({ base, lireNotion: async () => notion, ecrire: true, porte: OK });
  assert.deepEqual([b.ecrites, b.restantes, b.ok], [1, 0, true]);
});

test('porte des 26 h et colonne : sans elles, rien écrit', async () => {
  const notion = notionDe(2), base = baseDe(notion);
  const porte = async () => { throw Object.assign(new Error('Enregistrement refusé : dernière sauvegarde réussie il y a 30 h'), { status: 423 }); };
  await assert.rejects(migrerElements({ base, lireNotion: async () => notion, ecrire: true, porte }), /30 h/);
  await assert.rejects(migrerElements({ base, lireNotion: async () => notion, ecrire: true }), /porte de la sauvegarde/, 'sans porte : refusé');
  await assert.rejects(migrerElements({ base, lireNotion: async () => notion, ecrire: true, porte: OK, colonne: async () => false }), /colonne qg_relances.elements/);
  assert.ok(base.tables.qg_relances.every((x) => x.elements === undefined));
});

test('comparaison avant / après : attente disparue ou élément réglé perdu = écart ; coche en plus = pas un écart', () => {
  const p = planMigration({ notion: notionDe(2), base: baseDe(notionDe(2)).tables.qg_relances }).paires;
  assert.equal(comparerMigration(p, []).ok, false);
  const perdu = p.map((x) => ({ id: x.id, elements: x.cible.map((e) => ({ ...e, etat: 'ouvert' })) }));
  assert.match(comparerMigration(p, perdu).ecarts[0], /Société 1 .* : 3 élément\(s\) dont 2 réglé/);
  const plus = p.map((x) => ({ id: x.id, elements: x.cible.map((e) => ({ ...e, etat: 'coche' })) }));
  assert.equal(comparerMigration(p, plus).ok, true);
});

test('garde : sans drapeau, copie à elements vide sautée ; attente sans copie ou retour arrière = par les Notes ; titre changé fusionné', () => {
  const ouvertes = [{ id: 'a', dossier: 'Agence : bail signé, clés et diagnostic amiante', notes: '' }, { id: 'b', dossier: 'Mairie : permis' }, { id: 'c', dossier: 'Notaire : acte' }];
  const base = [{ id: 'ba', notion_id: 'a', elements: [{ libelle: 'bail signé', etat: 'coche' }, { libelle: 'clés', etat: 'coche' }] }, { id: 'bb', notion_id: 'b', elements: null }];
  const sans = attentesAVoir(ouvertes, base, null);
  assert.deepEqual(sans.map((r) => [r.id, r.rc_id || null]), [['a', 'ba'], ['c', null]]);
  assert.deepEqual(sans[0].elements.map((e) => [e.libelle, e.etat]), [['bail signé', 'coche'], ['clés', 'coche'], ['diagnostic amiante', 'ouvert']]);
  assert.equal(evaluerAttente(sans[0], { aujourdhui: '2026-12-07' }).fermer, false, 'titre changé : jamais fermée à tort');
  assert.deepEqual(attentesAVoir(ouvertes, base, { le: '2026-12-24' }).map((r) => r.id), ['a', 'b', 'c']);
  assert.equal(attentesAVoir(ouvertes, base, { retour: '2026-12-25' }), ouvertes);
  // coche écrite dans les Notes après la bascule (Claude, modifier_relance) : lue
  const n = attentesAVoir([{ id: 'a', dossier: 'Agence : bail signé et clés', notes: '☑ clés — reçues en main propre' }], [{ id: 'ba', notion_id: 'a', elements: [{ libelle: 'bail signé', etat: 'coche' }, { libelle: 'clés', etat: 'ouvert' }] }], { le: 'x' });
  assert.equal(evaluerAttente(n[0], { aujourdhui: '2026-12-07' }).fermer, true);
});

test('bascule : la fermeture lit les éléments de la base et écrit les éléments', async () => {
  const r = { id: 'n1', dossier: 'Société : devis toiture et plan cadastral', notes: '', envoye_le: '2026-12-01', rc_id: 'b1',
    elements: [{ libelle: 'devis toiture', mots: ['devis', 'toiture'], type: 'document', etat: 'coche', preuve: 'fichier', le: '2026-12-02' }, { libelle: 'plan cadastral', mots: ['plan', 'cadastral'], type: 'document', etat: 'ouvert', preuve: null, le: null }] };
  assert.deepEqual(etats(evaluerAttente(r, { aujourdhui: '2026-12-07' }).elements), ['coche', 'ouvert']);
  const fichiers = [{ nom: 'Plan cadastral Société.pdf', quand: '2026-12-05' }];
  let ecrit = null;
  const agir = { noter: async (_r, _l, els) => { ecrit = els.map((e) => versStocke(e, '2026-12-07')); }, fermer: async () => {}, tache: async () => {}, question: async () => {} };
  await verifierAttentes({ ouvertes: [r], chercher: async (q, o) => (o.sources[0] === 'document' ? fichiers.map((f) => ({ source: 'document', titre: f.nom, quand: f.quand })) : []), agir, aujourdhui: '2026-12-07' });
  assert.deepEqual(ecrit.map((e) => [e.etat, e.le]), [['coche', '2026-12-02'], ['coche', '2026-12-07']]);
  assert.match(ecrit[1].preuve, /Plan cadastral/);
  assert.equal(versStocke({ libelle: 'x', mots: [], type: 'reponse', etat: 'probable', preuve: { texte: 'mail' } }).etat, 'ouvert');
  assert.equal(versStocke({ libelle: 'x', mots: [], type: 'reponse', etat: 'coche', deja: true }).preuve, 'noté dans les Notes');
});

test('retour arrière : porte exigée ; réglés recopiés dans les Notes ; sans fiche Notion = gardé ; fermeture repasse par les Notes', async () => {
  const notion = [{ id: 'n0', dossier: 'Société : devis toiture et plan cadastral', notes: '☑ devis toiture — mail (01/12)' }];
  const base = baseMemoire({ qg_relances: [
    { id: 'b0', objet: notion[0].dossier, statut: 'ouverte', notion_id: 'n0', version: 1, elements: [{ libelle: 'devis toiture', etat: 'coche', preuve: 'mail' }, { libelle: 'plan cadastral', etat: 'coche', preuve: 'fichier « plan »' }] },
    { id: 'b1', objet: 'Banque : relevé', statut: 'ouverte', notion_id: null, version: 1, elements: [{ libelle: 'relevé', etat: 'coche', preuve: 'mail' }] }] });
  await base.etatEcrire(DRAPEAU, { le: '2026-12-24' });
  const notes = [];
  const ecrireNotes = async (id, l) => notes.push([id, l]);
  const essai = await retourElements({ base, lireNotion: async () => notion, ecrireNotes });
  assert.equal(essai.recopiees, 1); assert.equal(notes.length, 0); assert.ok(base.tables.qg_relances[0].elements);
  await assert.rejects(retourElements({ base, lireNotion: async () => notion, ecrireNotes, ecrire: true }), /porte de la sauvegarde/);
  const r = await retourElements({ base, lireNotion: async () => notion, ecrireNotes, ecrire: true, porte: OK, aujourdhui: '2026-12-25' });
  assert.equal(r.recopiees, 1);
  assert.deepEqual(notes, [['n0', ['☑ plan cadastral — fichier « plan »']]]);
  assert.equal(reglesDansNotes(notes[0][1].join('\n')).get('plan cadastral'), 'coche');
  assert.equal(base.tables.qg_relances[0].elements, null);
  assert.equal(base.tables.qg_relances[1].elements.length, 1, 'sans fiche Notion : rien effacé sans copie');
  assert.deepEqual(r.sans_notion, ['Banque : relevé']);
  assert.deepEqual(base.kv.get(DRAPEAU), { retour: '2026-12-25' });
  assert.equal(attentesAVoir(notion, base.tables.qg_relances, base.kv.get(DRAPEAU)), notion);
});

test('garde : élément ouvert que le titre ne cite plus = laissé de côté ; réglé gardé', () => {
  const [r] = attentesAVoir([{ id: 'a', dossier: 'Agence : clés', notes: '☑ clés — reçues' }], [{ id: 'ba', notion_id: 'a', elements: [{ libelle: 'bail', etat: 'ouvert' }, { libelle: 'clés', etat: 'ouvert' }, { libelle: 'état des lieux', etat: 'coche' }] }], { le: 'x' });
  assert.deepEqual(r.elements.map((e) => [e.libelle, e.etat]), [['clés', 'coche'], ['état des lieux', 'coche']]);
  assert.equal(evaluerAttente(r, { aujourdhui: '2026-12-07' }).fermer, true, 'titre raccourci : se ferme comme avant');
});

// ---------- REL10 (G47, spec technique § 2.1) : documents attendus d'un dossier → une attente par dossier, un élément par document ----------
const doc = (libelle, recu = false, extra = {}) => ({ libelle, mots: [], depuis: '2026-12-01', recu, quand: recu ? '2026-12-05' : '', fichier: recu ? 'releve-novembre.pdf' : '', ...extra });
const dossierInvente = (id, titre, documents) => ({ id, titre, contact: 'Agence Exemple <agence@exemple.fr>', fiche: { documents } });

test('REL10 : 3 dossiers inventés → une attente par dossier, un élément par document ; 0 document attendu hors attente ; relancer sans dégât', async () => {
  const { attentesDesDossiers, attenteDuDossier, documentsHorsAttente, SOURCE } = await import('../api/_coeur/documentsAttente.js');
  const { coeur } = await import('../api/_coeur/index.js');
  const base = baseMemoire();
  const k = coeur({ base, aujourdhui: () => '2026-12-08' });
  const dossiers = [
    dossierInvente('D1', 'Vente du studio', [doc('Diagnostic amiante'), doc('Relevé de charges 2026'), doc('Relevé de novembre', true)]),
    dossierInvente('D2', 'Prêt immobilier', [doc('Offre de prêt signée', true)]), // tout est déjà reçu : aucune attente
    dossierInvente('D3', 'Travaux de la cuisine', [doc('Devis du plombier'), doc('Facture de l’électricien')]),
    dossierInvente('D4', 'Sans document', [])
  ];
  const b = await attentesDesDossiers(k, { lister: async () => dossiers });
  assert.deepEqual(b, { dossiers: 3, creees: 2, completees: 0, restants: 0 });
  const att = (id) => base.tables.qg_relances.filter((r) => r.dossier_id === id);
  assert.equal(att('D1').length, 1); assert.equal(att('D3').length, 1); assert.equal(att('D2').length, 0, 'tout reçu : pas d’attente');
  assert.notEqual(att('D1')[0].prochaine, att('D3')[0].prochaine, 'relances de la même nuit étalées (pas toutes le même jour)');
  const a1 = att('D1')[0];
  assert.equal(a1.source_id, SOURCE + 'D1');
  assert.deepEqual(a1.elements.map((e) => [e.libelle, e.etat, e.type]), [['Diagnostic amiante', 'ouvert', 'document'], ['Relevé de charges 2026', 'ouvert', 'document'], ['Relevé de novembre', 'coche', 'document']]);
  assert.match(a1.elements[2].preuve, /releve-novembre\.pdf/);
  for (const d of dossiers) assert.deepEqual(documentsHorsAttente(d.fiche.documents, att(d.id)), [], `0 document attendu hors attente (${d.titre})`);
  // relancé (passage suivant, ou maj_dossier) : rien de plus
  assert.deepEqual(await attentesDesDossiers(k, { lister: async () => dossiers }), { dossiers: 3, creees: 0, completees: 0, restants: 0 });
  assert.equal(base.tables.qg_relances.length, 2);
  // un document coché sur la fiche coche son élément ; un document ajouté devient un élément ; un réglé ne redevient jamais ouvert
  dossiers[0].fiche.documents = [doc('Diagnostic amiante', true), doc('Relevé de charges 2026'), doc('Relevé de novembre', false), doc('Plan du lot')];
  const r = await attenteDuDossier(k, dossiers[0]);
  assert.equal(r.action, 'completee');
  assert.deepEqual(att('D1')[0].elements.map((e) => [e.libelle, e.etat]), [['Diagnostic amiante', 'coche'], ['Relevé de charges 2026', 'ouvert'], ['Relevé de novembre', 'coche'], ['Plan du lot', 'ouvert']]);
  // attente fermée : jamais rouverte ; un document encore attendu qu'elle ne couvre pas ouvre une nouvelle attente
  await k.fermerRelance(att('D3')[0].id, 'reponse');
  dossiers[2].fiche.documents.push(doc('Photo du compteur'));
  await attenteDuDossier(k, dossiers[2], { aujourdhui: '2026-12-09' });
  const d3 = att('D3');
  assert.equal(d3.length, 2);
  assert.equal(d3.find((x) => x.statut === 'ouverte').source_id, SOURCE + 'D3:2026-12-09');
  assert.deepEqual(d3.find((x) => x.statut === 'ouverte').elements.map((e) => e.libelle), ['Photo du compteur'], 'seulement le nouveau document');
  assert.equal(d3.filter((x) => x.statut === 'ouverte').length, 1);
});

test('REL10 : branchements (lecture du code) : maj_dossier et le passage de nuit appellent la même fonction', async () => {
  const fs = await import('node:fs');
  const outil = fs.readFileSync(new URL('../api/_outils_dossiers.js', import.meta.url), 'utf8');
  assert.match(outil, /documentsAttente\.js'\)\)\.attenteDuDossier\(k, n\)/);
  const nuit = fs.readFileSync(new URL('../api/_tri_boite.js', import.meta.url), 'utf8');
  assert.match(nuit, /attentesDesDossiers\(/);
});
