// COL19 (07/12/2026) : un seul nom pour toutes les pièces rangées, y compris par les robots des mails (nomFrais, nomFacture,
// nomRecu, nomCompta) ; les anciens noms (fichiers déjà rangés, jamais renommés) restent lus par TOUS les lecteurs ; date exacte
// gardée dans la fiche (date_piece) et lue d'abord par les doublons ; règles du robot du PC à l'ancienne ou au nom unique (« type »).
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const M = await import('../api/_lmnp_mails.js');
const N = await import('../api/_nom_range.js');
const D = await import('../api/_doublons.js');
const P = await import('../api/_pieces.js');
const R = await import('../pc/ranger.mjs');
const { montantsDuNom } = await import('../api/_banque_societe.js');
const { dateDuNom } = await import('../api/_lmnp_dates.js');
const { pointer } = await import('../robots/pointage.mjs');

const mail = (address, name, subject, extra = {}) => ({ id: 'M1', subject, from: { emailAddress: { address, name } }, receivedDateTime: '2026-11-14T09:00:00Z', hasAttachments: true, bodyPreview: '', ...extra });

test('robots des mails : les 4 noms passent par le nom unique « AAAA-MM-JJ - Émetteur - Type - Montant - Entité »', () => {
  const ovh = mail('noreply@ovh.com', 'OVHcloud', 'Votre facture FR12345 - 1840,00 €');
  assert.equal(M.nomFrais(ovh, { nom: 'f.pdf' }, M.fraisConnu(ovh)), '2026-11-14 - OVH - Facture - 1 840,00 EUR - FCI.pdf', 'milliers séparés');
  const oai = mail('noreply@tm.openai.com', 'OpenAI', 'Your ChatGPT receipt', { bodyPreview: 'Total $20.00' });
  assert.equal(M.nomFrais(oai, { nom: 'Invoice-1.pdf' }, M.fraisConnu(oai), { nom: 'Invoice-1.pdf' }), '2026-11-14 - OpenAI (ChatGPT) - Facture (Invoice-1) - 20,00 USD - FCI.pdf', 'devise gardée');
  // montant illisible : le nom n'en porte pas (jamais un montant deviné)
  const ms = mail('microsoft-noreply@microsoft.com', 'Microsoft', 'Votre facture Microsoft 365 Business Standard');
  assert.equal(M.nomFrais(ms, { nom: 'x.pdf' }, M.fraisConnu(ms)), '2026-11-14 - Microsoft 365 - Facture - FCI.pdf');
  const fid = { subject: 'FIDELIANCE SERRIS - Facture n°00406342 à la date du 13/11/2026 pour FCI', from: { emailAddress: { address: 'contact-serris@crowe-fideliance.fr', name: 'Contact' } }, receivedDateTime: '2026-11-13T14:58:52Z' };
  assert.equal(M.nomFacture(fid, M.factureConnue(fid), { nom: 'a.PDF' }), '2026-11-13 - Fideliance - Facture 00406342 - FCI.pdf');
  // pièce à classer : entité inconnue = pas d'entité ; un « - » du sujet ne coupe jamais le nom en morceaux
  const recu = M.nomRecu(mail('j.dupont@exemple.fr', 'Jean Dupont', 'TR: Facture - novembre'), { nom: 'scan 1.pdf' });
  assert.equal(recu, '2026-11-14 - Jean Dupont - Facture novembre (scan 1).pdf');
  assert.deepEqual(N.lireNomRange(recu, []), { date: '2026-11-14', jour: 14, emetteur: 'Jean Dupont', type: 'Jean Dupont - Facture novembre (scan 1)', entite: '' });
  assert.equal(M.nomRecu({ ...mail('a@b.fr', '', ''), from: { emailAddress: { address: 'a@b.fr' } } }, { nom: 'x.pdf' }), '2026-11-14 - a@b.fr - Sans objet (x).pdf');
  const compta = M.nomCompta(mail('x@exemple.fr', 'Comptable Test', 'Bilan'), { nom: 'gd livre.pdf' }, 'grand-livre', 'Impôts perso');
  assert.equal(compta, '2026-11-14 - Comptable Test - Grand livre (gd livre) - Impôts perso.pdf');
  assert.equal(R.lireNom(compta).entite, 'Impôts perso', 'le sujet lu est bien l’entité, en dernier');
});

// Un test par ANCIEN format (fichiers déjà rangés) : date, jour, montant et entité lus par chaque lecteur, rien d'inventé
const ANCIENS = [
  // [nom, période, jour, centimes (null = pas de montant), entité (lireNom)]
  ['2026-11-14 - OVH - 4,79 EUR - FCI.pdf', '2026-11', 14, 479, 'FCI'], // frais avant le 07/12
  ['2026-11-14 - OVH - 4,79 EUR (Invoice-1) - FCI.pdf', '2026-11', 14, 479, 'FCI'], // frais à plusieurs PDF
  ['2026-11-14 - OpenAI (ChatGPT) - 20,00 USD - FCI.pdf', '2026-11', 14, 2000, 'FCI'], // dollars : jamais lus comme des euros
  ["2026-11-14 - Navigo - justificatif d'achat - FCI.eml", '2026-11', 14, null, 'FCI'],
  ['2026-11-13 - Facture Fideliance 00406342 - FCI.pdf', '2026-11', 13, null, 'FCI'],
  ['2026-11-18 - Jean Dupont - Facture novembre (scan).pdf', '2026-11', 18, null, ''],
  ['2026-11-18 - Grand livre comptable - LMNP - Comptable Test (gd livre).pdf', '2026-11', 18, null, ''],
  ['2025-07 - Poulet - Relevé de gérance - Le Havre.pdf', '2025-07', null, null, 'Le Havre'] // robot du PC, gabarit « nom »
];
for (const [nom, periode, jour, centimes, entite] of ANCIENS) {
  test(`ancien nom lu par tous les lecteurs : ${nom}`, () => {
    const n = R.lireNom(nom);
    assert.equal(n.range, true);
    assert.equal(n.periode, periode);
    assert.equal(n.jour, jour || undefined);
    assert.equal(n.entite, entite);
    assert.equal(n.centimes, centimes == null ? undefined : centimes);
    assert.ok(!/\d,\d\d (EUR|USD)/.test(n.type), 'le type ne contient jamais le montant');
    const d = dateDuNom(nom);
    assert.deepEqual([d.an, d.mois, d.jour], [Number(periode.slice(0, 4)), Number(periode.slice(5, 7)), jour]);
    assert.equal(D.jourDuNom(nom), jour ? Date.UTC(d.an, d.mois - 1, jour) : null, 'doublons : jour du nom');
    assert.deepEqual(montantsDuNom(nom), centimes != null && !/USD/.test(nom) ? [centimes] : [], 'sociétés : montants en euros seulement');
  });
}
test('anciens noms : n° de facture (doublons) et pointage des débits', () => {
  assert.deepEqual([...D.numeros('2026-11-13 - Facture Fideliance 00406342 - FCI.pdf')], [], 'ancien nom : n° coupé de « facture » par le fournisseur, pas lu (comme avant)');
  assert.deepEqual([...D.numeros('2026-11-13 - Fideliance - Facture 00406342 - FCI.pdf')], ['00406342'], 'même n° lu dans le nouveau nom');
  // pointage LMNP : montant lu dans l'ancien nom (avec ou sans détail entre parenthèses) comme dans le nouveau
  const op = { compte: 'Crédit Agricole', date: '2026-11-15', montant: 18.9, sens: 'debit', libelle: 'CARTE BOULANGER ARLES' };
  for (const j of ['LMNP26/Arles/2026-11-14 - Boulanger Arles - 18,90 EUR - Arles.pdf', 'LMNP26/Arles/2026-11-14 - Boulanger Arles - 18,90 EUR (ticket) - Arles.pdf', 'LMNP26/Arles/2026-11-14 - Boulanger Arles - Facture - 18,90 EUR - Arles.pdf'])
    assert.equal(pointer([op], [j], {})[0].statut, 'justifié', j);
  // 20,00 USD n'est jamais pris pour 20,00 € (ancien et nouveau nom)
  const usd = { ...op, montant: 20 };
  for (const j of ['LMNP26/Arles/2026-11-14 - Boulanger Arles - 20,00 USD - Arles.pdf', 'LMNP26/Arles/2026-11-14 - Boulanger Arles - Facture - 20,00 USD - Arles.pdf'])
    assert.notEqual(pointer([usd], [j], {})[0].justif, j);
});

test('date exacte : gardée dans la fiche (date_piece), sûre seulement, lue d’abord par les doublons', async () => {
  assert.equal(P.dateDePiece('2026-11-14 - OVH - Facture - 4,79 EUR - FCI.pdf'), '2026-11-14');
  assert.equal(P.dateDePiece('2026-11-14 - OVH - 4,79 EUR - FCI.pdf'), '2026-11-14', 'ancien nom des mails');
  assert.equal(P.dateDePiece('2025-07 - Poulet - Relevé de gérance - Le Havre.pdf'), null, 'jour absent : rien d’inventé');
  assert.equal(P.dateDePiece('2026-02-30 - X - Facture - FCI.pdf'), null, 'date impossible');
  assert.equal(P.dateDePiece('Facture_20261114.pdf'), null, 'date de téléchargement : jamais');
  assert.equal(P.dateDePiece('scan.pdf', { date: '2026-11-12' }), '2026-11-12', 'facture électronique : date du XML');
  // au rangement (première lecture de la fiche), la date est écrite dans qg_pieces
  const depot = P.depotMemoire();
  await P.remplirFiches([{ id: 'A', nom: '2026-11-14 - OVH - Facture - 4,79 EUR - FCI.pdf', modifie: '2026-11-14T10:00:00Z', bien: 'fci:frais', docs: [], biens: [] }],
    { depot, lire: async () => ({ texte: 'Facture OVH total 4,79 EUR TTC du 14/11/2026, beaucoup de texte lisible' }), ia: async () => ({ out: { type_doc: null, montant: 4.79, fournisseur: 'OVH', confiance: 0.9 } }) });
  assert.equal(depot.lignes.get('A').date_piece, '2026-11-14');
  assert.ok(P.COLONNES.includes('date_piece'));
  // doublons : la date de la fiche passe avant le nom (fichier renommé « scan.pdf » : même pièce reconnue au jour)
  const f = (id, nom, extra = {}) => ({ id, nom, dossier: 'd', modifie: '2026-11-14T08:00:00Z', fournisseur: 'OVH', type_doc: 'ovh', periode: '2026-11', montant_centimes: 479, bien: 'fci:frais', confiance: 0.9, erreur: null, ...extra });
  assert.equal(D.memePiece(f('A', 'scan.pdf', { date_piece: '2026-11-14' }), f('B', '2026-11-14 - OVH - Facture - 4,79 EUR - FCI.pdf')), 'periode', 'date de fiche (pas dans le nom) contre jour du nom : comparés au mois');
  assert.equal(D.memePiece(f('A', '2026-11-14 - OVH - Facture - 4,79 EUR - FCI.pdf', { date_piece: '2026-11-14' }), f('B', 'x 15-11-2026.pdf')), 'jour', 'même source (nom) : au jour près');
  assert.equal(D.memePiece(f('A', '2026-11-14 - OVH - Facture - 4,79 EUR - FCI.pdf', { date_piece: '2026-10-30' }), f('B', 'x 14-11-2026.pdf')), null, 'la fiche dit le 30/10 : autre mois, jamais la même pièce');
  assert.equal(D.jourDe({ nom: '2026-11-14 - x.pdf', date_piece: 'n’importe quoi' }), Date.UTC(2026, 10, 14), 'date de fiche illisible : le nom');
});

test('base réelle sans la colonne date_piece : fiches écrites sans elle, jamais perdues', async () => {
  const envois = [];
  process.env.SUPABASE_URL = 'https://exemple.invalid'; process.env.SUPABASE_SERVICE_KEY = 'cle-test';
  try {
    const depot = P.depotSupabase({ fetch: async (_u, init) => { const b = JSON.parse(init.body); envois.push(b); const sans = b.every((x) => !('date_piece' in x)); return { ok: sans, status: sans ? 201 : 400, text: async () => (sans ? '' : '{"code":"PGRST204","message":"Could not find the \'date_piece\' column of \'qg_pieces\'"}') }; } });
    await depot.ecrire([{ id: 'A', nom: 'a.pdf', date_piece: '2026-11-14' }]);
    await depot.ecrire([{ id: 'B', nom: 'b.pdf', date_piece: null }]);
    assert.deepEqual(envois.map((l) => l.map((x) => x.id + ('date_piece' in x ? '+date' : ''))), [['A+date'], ['A'], ['B']]);
    const autre = P.depotSupabase({ fetch: async () => ({ ok: false, status: 500, text: async () => 'panne' }) });
    await assert.rejects(autre.ecrire([{ id: 'C', nom: 'c.pdf', date_piece: null }]), /base 500/, 'une autre panne n’est jamais avalée');
  } finally { delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_KEY; }
});

test('robot du PC : règle ancienne (« nom ») et règle au nom unique (« type ») acceptées, jamais de jour inventé', () => {
  const date = { an: 2025, mois: 7, jour: 31 };
  const ancienne = { id: 'poulet', dossier: 'LMNP/{AAAA}', nom: '{AAAA}-{MM} - Poulet - Relevé de gérance - {BIEN}' };
  const nouvelle = { id: 'poulet', dossier: 'LMNP/{AAAA}', emetteur: 'Poulet', type: 'Relevé de gérance', montant: [String.raw`total : (?<m>[\d ]+,\d\d)`] };
  assert.equal(R.formeRegle(ancienne), 'nom');
  assert.equal(R.formeRegle(nouvelle), 'type');
  assert.equal(R.formeRegle({ ...ancienne, ...nouvelle }), 'type', 'les deux : « type » gagne');
  assert.equal(R.formeRegle({ id: 'x', type: '  ' }), null, 'ni type ni nom : jamais appliquée');
  assert.equal(R.cible(ancienne, date, 'Le Havre').nom, '2025-07 - Poulet - Relevé de gérance - Le Havre.pdf');
  const c = R.montantRegle(nouvelle, 'Relevé ... Total : 1 234,56 EUR');
  assert.equal(R.cible(nouvelle, date, 'Le Havre', c).nom, '2025-07-31 - Poulet - Relevé de gérance - 1 234,56 EUR - Le Havre.pdf');
  assert.equal(R.cible({ ...nouvelle, entite: 'FCI' }, date, 'Le Havre', null).nom, '2025-07-31 - Poulet - Relevé de gérance - FCI.pdf', 'entité de la règle, montant illisible omis');
  const sansJour = R.dateRegle({ date: [String.raw`periode : (?<mois>juillet) (?<a>20\d\d)`] }, 'Periode : Juillet 2025');
  assert.equal(R.cible(nouvelle, sansJour, 'Le Havre', null).nom, '2025-07 - Poulet - Relevé de gérance - Le Havre.pdf', 'jour non lu : nom au mois');
  assert.equal(R.lireNom(R.cible(nouvelle, date, 'Le Havre', c).nom).centimes, 123456);
});

// ---------- Relecture du 07/12 ----------
const S = await import('../api/_schema.js');
const G = await import('../api/_garde.js');
test('schéma : date_piece absente de la vraie base = contrôle vert + UNE tâche avec la ligne SQL, fermée quand la colonne existe', async () => {
  const sans = { tables: Object.fromEntries(Object.entries(S.TABLES).map(([t, c]) => [t, c.filter((x) => !(t === 'qg_pieces' && x === 'date_piece'))])), fonctions: S.FONCTIONS };
  assert.deepEqual(S.ecartsSchema(sans), [], 'pas un écart : le robot reste vert');
  const manques = S.colonnesPlusTard(sans);
  assert.deepEqual(manques.map((m) => m.colonne), ['date_piece']);
  assert.match(S.tacheColonne(manques[0]).detail, /alter table qg_pieces add column if not exists date_piece date;/);
  assert.equal(S.tacheColonne(manques[0]).titre, 'Ajouter la colonne date_piece');
  // une autre colonne absente reste un écart (rouge)
  const autre = { ...sans, tables: { ...sans.tables, qg_pieces: sans.tables.qg_pieces.filter((x) => x !== 'bien') } };
  assert.ok(S.ecartsSchema(autre).some((e) => /bien/.test(e)));
  // tâches : créée une fois, mise à jour (jamais en double), fermée quand la colonne existe
  const taches = [];
  const k = {
    taches: async () => taches.filter((t) => t.statut === 'ouverte'),
    creer: async (t) => taches.push({ ...t, id: 'T' + taches.length, statut: 'ouverte', source: 'garde' }),
    modifier: async (id, x) => Object.assign(taches.find((t) => t.id === id), x),
    terminer: async (id) => { taches.find((t) => t.id === id).statut = 'faite'; }
  };
  assert.deepEqual(await G.suivreColonnes(manques, k), { creees: 1, maj: 0, fermees: 0 });
  assert.deepEqual(await G.suivreColonnes(manques, k), { creees: 0, maj: 0, fermees: 0 }, 'nuit suivante : rien en double');
  taches[0].detail = 'ancien texte';
  assert.deepEqual(await G.suivreColonnes(manques, k), { creees: 0, maj: 1, fermees: 0 }, 'texte mis à jour');
  assert.equal(taches.length, 1);
  assert.deepEqual(S.colonnesPlusTard({ tables: S.TABLES }), []);
  assert.deepEqual(await G.suivreColonnes([], k), { creees: 0, maj: 0, fermees: 1 }, 'colonne créée : tâche fermée seule');
  assert.equal(taches[0].statut, 'faite');
});

test('nomFacture : montant dans le nom seulement s’il est dit TTC, total, montant à payer ou net à payer', () => {
  const fid = (apercu) => ({ subject: 'FIDELIANCE SERRIS - Facture n°00406342 à la date du 13/11/2026 pour FCI', bodyPreview: apercu, from: { emailAddress: { address: 'contact-serris@crowe-fideliance.fr', name: 'Contact' } }, receivedDateTime: '2026-11-13T14:58:52Z' });
  const nom = (apercu) => M.nomFacture(fid(apercu), M.factureConnue(fid(apercu)), { nom: 'a.pdf' });
  assert.equal(nom('Montant HT : 335,00 € ; TVA 67,00 €'), '2026-11-13 - Fideliance - Facture 00406342 - FCI.pdf');
  assert.equal(nom('Pénalité de retard 40,00 €'), '2026-11-13 - Fideliance - Facture 00406342 - FCI.pdf');
  assert.equal(nom('Total HT 335,00 € Total TTC : 402,00 €'), '2026-11-13 - Fideliance - Facture 00406342 - 402,00 EUR - FCI.pdf');
  assert.equal(nom('Net à payer 1 840,00 €'), '2026-11-13 - Fideliance - Facture 00406342 - 1 840,00 EUR - FCI.pdf');
  assert.equal(nom('Montant à payer : 12,00 €'), '2026-11-13 - Fideliance - Facture 00406342 - 12,00 EUR - FCI.pdf');
});

test('doublons : date du XML d’un côté, jour du nom de l’autre = comparés au mois', () => {
  const f = (id, nom, extra = {}) => ({ id, nom, dossier: 'd', modifie: '2026-11-14T08:00:00Z', fournisseur: 'Fideliance', type_doc: 'fideliance', periode: '2026-11', montant_centimes: 40200, bien: 'fci:frais', confiance: 0.9, erreur: null, ...extra });
  const mailPdf = f('A', '2026-11-05 - Fideliance - Facture 00406342 - 402,00 EUR - FCI.pdf', { date_piece: '2026-11-05' });
  const facturx = f('B', 'facture-fideliance.xml', { date_piece: '2026-11-01', modifie: '2026-11-20T08:00:00Z' });
  assert.equal(D.memePiece(mailPdf, facturx), 'periode', 'PDF par mail du 05/11 et Factur-X du 01/11 : même pièce');
  assert.equal(D.memePiece(mailPdf, { ...facturx, date_piece: '2026-10-28' }), null, 'autre mois : jamais');
  assert.equal(D.memePiece(f('C', 'x.xml', { date_piece: '2026-11-01' }), f('D', 'y.xml', { date_piece: '2026-11-20' })), null, 'deux XML : au jour près');
});

test('robot du PC : même nom pour deux documents différents = « (2) », jamais écrasé ; même taille = déjà rangé', () => {
  const nom = '2025-07 - Poulet - Relevé de gérance - Le Havre.pdf', deux = '2025-07 - Poulet - Relevé de gérance - Le Havre (2).pdf';
  const pris = new Map([['/d/' + nom, 1000], ['/d/' + deux, 2000]]);
  const t = (p) => (pris.has(p) ? pris.get(p) : null);
  assert.deepEqual(R.placeLibre('/d', nom, 1000, t), { deja: '/d/' + nom });
  assert.deepEqual(R.placeLibre('/d', nom, 2000, t), { deja: '/d/' + deux });
  assert.deepEqual(R.placeLibre('/d', nom, 3000, t), { nom: '2025-07 - Poulet - Relevé de gérance - Le Havre (3).pdf' });
  assert.deepEqual(R.placeLibre('/vide', nom, 3000, t), { nom });
});
