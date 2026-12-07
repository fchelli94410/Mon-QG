// 4e relecture V1/V2 (07/12/2026) : faux verts du libellé (mots trop faibles, code d'une autre case plus proche, montant d'une
// autre ligne), code postal et tableau, 2e lecture hors libellé, décision écrite de Franck sur un conflit, 3e valeur prouvée,
// règle des parts, « Avance : 2000 », même règle de correspondance partout. Un test par scénario (TZ=Europe/Paris, npm test).
import test from 'node:test';
import assert from 'node:assert/strict';
import { montantsDuTexte, contextesDuTexte, montantDansPiece, conflitDe, clePiece } from '../api/_verite.js';
import { noterChiffre, marquerConnuEtDemande, avecNotes, chiffresARelire, chiffresAFaireVoir, impotsNonLus, valeurConnue, SOCIETES } from '../api/_gestion.js';

const SHA = '3'.repeat(64), AUTRE = '4'.repeat(64), TIERS = '5'.repeat(64);
const AVIS = 'Avis impot 2026 sur revenus 2025.pdf', RECTIF = 'Avis rectificatif 2026.pdf', SECOND = 'Avis second rectificatif 2026.pdf';
const D = '03 - Finances personnelles/31 - Impôts/Déclarations et avis IR 2021-2026';
const fiche = (texte, noms = [AVIS]) => ({ noms, le: '2026-12-06T09:00:00.000Z', texte: true, montants: montantsDuTexte(texte), contextes: contextesDuTexte(texte) });
const dans = (texte, montant, q) => montantDansPiece(fiche(texte), montant, q);
const RFR = { cle: 'avis.rfr', libelle: 'Revenu fiscal de référence' }, AVANCE = { cle: 'avis.avance', libelle: 'Avance de janvier' };
const avance = () => SOCIETES.perso.groupes.flatMap((g) => g.docs).find((d) => d.id === 'avance');
const manque = () => ({ periode: '2026', libelle: '2026', etat: 'manque' });
const MAIL1 = 'AAMkADQ5ZTgxYz', MAIL2 = 'AAMkAGI2THVSAAA', MAIL3 = 'AAMkRFR2604AAA', ENTREE = '1f0a2b3c4d5e6f708192a3b4c5d6e7f8';
const MAILS = { [MAIL1]: { objet: 'Re: avance 2025', texte: 'Garde le rectificatif : avance de janvier 2 700 €.', de: 'fchelli@altedis.com' }, [MAIL2]: { objet: 'Re: avance 2025', texte: 'Finalement le premier avis : avance de janvier 2 604 €.', de: 'fchelli@altedis.com' }, [MAIL3]: { objet: 'RFR', texte: 'Revenu fiscal de référence : 2 604 €', de: 'fchelli@altedis.com' } };
const JOURNAL = { [ENTREE]: { titre: 'Décision avance 2025', texte: 'Avance de janvier : 2 800 € (second rectificatif)', ecritParFranck: true } };
function depot(pieces) {
  const etat = new Map(Object.entries(pieces));
  // journal et boîte mail simulés (6e relecture : la référence d'une décision de Franck doit se relire)
  const lireMail = async (id) => MAILS[id] || null, lireJournal = async (id) => JOURNAL[id] || null;
  return { m: { etatLire: async (k) => structuredClone(etat.get(k) || {}), etatEcrire: async (k, v) => { etat.set(k, structuredClone(v)); }, lireMail, lireJournal }, chiffres: () => etat.get('chiffres_connus') || {} };
}
const noter = (d, x) => noterChiffre({ an: 2025, ...AVANCE, montant_relu: x.montant, source: AVIS, empreinte: SHA, ...x }, d.m);

test('4e relecture 1 (GRAVE) : un mot faible du libellé ne prouve rien ; une case à code exige son code', () => {
  assert.equal(dans('Impôt sur le revenu net : 1 234 €', 1234, RFR), 'hors contexte', '« revenu » ne prouve pas le RFR');
  assert.equal(dans('Prélèvement mensuel janvier 2026 : 312 €', 312, AVANCE), 'hors contexte', '« janvier » ne prouve pas l’avance');
  assert.equal(dans('Total des revenus imposables 40 000 €', 40000, { libelle: 'Revenus de gérant (case 1GB)' }), 'hors contexte', 'sans le code 1GB');
  assert.equal(dans('Revenus de gérant : 27 655 €', 27655, { libelle: 'Revenus de gérant (case 1GB)' }), 'hors contexte', 'la case a un code : les mots ne comptent pas');
  // ce qui prouve : la phrase du libellé, 2 mots distinctifs, ou le code
  assert.equal(dans('Revenu fiscal de référence : 26 749 €', 26749, RFR), 'oui');
  assert.equal(dans('Montant fiscal de référence 26 749', 26749, RFR), 'oui', '2 mots distinctifs');
  assert.equal(dans('Avance de janvier : 2 604 €', 2604, AVANCE), 'oui');
  assert.equal(dans('Case 1GB : 27 655', 27655, { libelle: 'Revenus de gérant (case 1GB)' }), 'oui');
});

test('4e relecture 2 (GRAVE) : le libellé s’arrête au montant précédent ; un autre code plus proche refuse', () => {
  const t = 'Salaires 1AJ 30 000 1BJ 12 000';
  assert.equal(dans(t, 12000, { libelle: 'Salaires (case 1AJ)' }), 'hors contexte', '1BJ est plus près de 12 000');
  assert.equal(dans(t, 30000, { libelle: 'Salaires (case 1AJ)' }), 'oui');
  assert.equal(dans('Salaires 1AJ 1BJ 12 000', 12000, { libelle: 'Salaires (case 1AJ)' }), 'hors contexte', 'le code le plus proche doit être le bon');
  const a = 'Avance de janvier : 2 604 € ; reste à payer : 500 €';
  assert.equal(dans(a, 500, AVANCE), 'hors contexte');
  assert.equal(dans(a, 2604, AVANCE), 'oui');
});

test('4e relecture 3 : code postal sur la même ligne seulement ; libellé de la ligne au-dessus (tableau)', () => {
  assert.deepEqual(montantsDuTexte('Revenu fiscal de référence 26749\nNombre de parts 2'), [2674900], '26749 n’est pas un code postal');
  assert.deepEqual(montantsDuTexte('94410 Saint-Maurice'), []);
  assert.equal(dans('Revenu fiscal de référence\n26 749', 26749, RFR), 'oui', 'libellé au-dessus');
  assert.equal(dans('Montant\n26 749', 26749, RFR), 'hors contexte');
});

test('4e relecture 3 : 2e lecture « hors libellé » de la même pièce → « à faire voir à Franck », plus relancée', async () => {
  const d = depot({ [clePiece(SHA)]: fiche('Revenu fiscal de référence : 26 749 €\nAvance de janvier : 2 604 €') });
  const une = await noter(d, { ...RFR, montant: 2604 });
  assert.equal(une.prouve, false); assert.match(une.consigne, /2e lecture hors libellé/);
  assert.equal(chiffresARelire(d.chiffres()).length, 1, '1re lecture : encore à relire');
  const deux = await noter(d, { ...RFR, montant: 2604 });
  assert.match(deux.decision_proposee, /hors de son libellé.*à faire voir à Franck/);
  assert.deepEqual(chiffresARelire(d.chiffres()), [], 'plus relancé');
  assert.match(chiffresAFaireVoir(d.chiffres())[0].decision, /hors de son libellé/);
  const perso = avecNotes({ annee2025: { avis: { rfr: 26749 } } }, d.chiffres());
  assert.deepEqual(impotsNonLus([{ nom: '2026 - Avis impot 2026 sur revenus 2025.pdf', dossier: D }], perso), []);
});

test('4e relecture 4 : une décision écrite de Franck (avec sa source) lève un conflit entre deux valeurs prouvées', async () => {
  const d = depot({ [clePiece(SHA)]: fiche('Avance de janvier : 2 604 €'), [clePiece(AUTRE)]: fiche('Avance de janvier : 2 700 €', [RECTIF]) });
  await noter(d, { montant: 2604 });
  assert.equal((await noter(d, { montant: 2700, source: RECTIF, empreinte: AUTRE })).a_reverifier, true);
  // sans conflit ou valeur hors du conflit : refusé
  assert.match((await noterChiffre({ an: 2025, ...AVANCE, montant: 2800, source: RECTIF, decision_franck: `mail:${MAIL1}` }, d.m)).erreur, /decision_franck refusée/);
  assert.match((await noterChiffre({ an: 2025, cle: 'avis.rfr', libelle: 'RFR', montant: 2604, source: AVIS, decision_franck: `mail:${MAIL3}` }, d.m)).erreur, /decision_franck refusée.*aucun conflit/);
  const r = await noterChiffre({ an: 2025, ...AVANCE, montant: 2700, source: RECTIF, decision_franck: `mail:${MAIL1}` }, d.m);
  assert.equal(r.prouve, true); assert.equal(r.decision.par, 'Franck'); assert.deepEqual(r.decision.ecarte, [2604]);
  const n = d.chiffres().annee2025[0];
  assert.equal(n.montant, 2700); assert.equal(n.conflit, undefined); assert.equal(n.preuve.empreinte, AUTRE, 'la valeur choisie garde sa propre preuve');
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d.chiffres())).etat, 'ok');
});

test('4e relecture 4 : une 3e valeur prouvée donne un « à revérifier » clair, jamais « réessaie »', async () => {
  const d = depot({ [clePiece(SHA)]: fiche('Avance de janvier : 2 604 €'), [clePiece(AUTRE)]: fiche('Avance de janvier : 2 700 €', [RECTIF]), [clePiece(TIERS)]: fiche('Avance de janvier : 2 800 €', [SECOND]) });
  await noter(d, { montant: 2604 });
  await noter(d, { montant: 2700, source: RECTIF, empreinte: AUTRE });
  const r = await noter(d, { montant: 2800, source: SECOND, empreinte: TIERS });
  assert.equal(r.erreur, undefined); assert.equal(r.a_reverifier, true);
  assert.deepEqual(r.conflit.valeurs, [2604, 2700, 2800]);
  const c = marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d.chiffres()));
  assert.equal(c.etat, 'a_reverifier'); assert.match(c.motif, /3 pièces prouvées disent 2604 €.*2700 €.*2800 €/);
  assert.match(chiffresAFaireVoir(d.chiffres())[0].decision, /3 pièces prouvées/);
});

test('4e relecture 5 : la règle des parts ne coupe que « nombre de parts » ou « parts : » suivi d’un petit nombre', () => {
  assert.deepEqual(montantsDuTexte('quote-part 12 500 €'), [1250000]);
  assert.deepEqual(montantsDuTexte('Revenus des parts 1 500 €'), [150000]);
  assert.deepEqual(montantsDuTexte('Nombre de parts 2 604 €'), [60400]);
  assert.deepEqual(montantsDuTexte('parts : 2,5'), [], 'nombre de parts, décimales permises');
});

test('4e relecture 6 : « Avance : 2000 » est un montant, pas une année', () => {
  assert.deepEqual(montantsDuTexte('Avance : 2000'), [200000]);
  assert.equal(dans('Avance : 2000', 2000, { libelle: 'Avance' }), 'oui');
  assert.deepEqual(montantsDuTexte('revenus 2025'), [], 'une année seule reste une année');
});

test('4e relecture 7 : valeurConnue et conflitDe suivent la même correspondance (memeChiffre)', () => {
  const ligne = { libelle: 'Revenus de gérant (case 1GB)', montant: 27655 };
  const prouvee = (x) => ({ source: AVIS, date: '2026-12-06', relu: true, preuve: { type: 'piece', nom: AVIS, empreinte: SHA, texte: true, montant_trouve: true }, methode: 'double lecture', ...x });
  for (const [note, attendu] of [[prouvee({ libelle: 'Salaires case 1GB', montant: 27000 }), true], [prouvee({ cle: 'avis.rfr', libelle: 'Revenu fiscal de référence', montant: 27000 }), false], [prouvee({ libelle: 'Gérance 1GB', montant: -27655 }), false]]) {
    const v = valeurConnue({ connu: '1GB' }, 2025, { annee2025: { revenus: [ligne], notes: [note] } });
    assert.equal(!!(v && v.conflit), attendu, `valeurConnue ${note.libelle}`);
    assert.equal(!!conflitDe([note], ligne), attendu, `conflitDe ${note.libelle}`);
  }
});

// ---------- 5e relecture (07/12/2026) ----------
test('5e relecture 1 (GRAVE) : libellé du dessus refusé si la ligne a plusieurs montants ou le dessus plusieurs blocs', () => {
  assert.equal(dans('Salaires 1AJ   Pensions 1AS\n  2 604      1 200', 2604, { libelle: 'Pensions (case 1AS)' }), 'hors contexte');
  assert.equal(dans('Salaires 1AJ   Pensions 1AS\n  2 604      1 200', 1200, { libelle: 'Pensions (case 1AS)' }), 'hors contexte');
  assert.equal(dans('Salaires versés   Pensions versées\n  2 604      1 200', 2604, { libelle: 'Pensions versées' }), 'hors contexte', 'même chose en mots');
  assert.equal(dans('Avance de janvier     Reste à payer\n   2 604          500', 500, AVANCE), 'hors contexte');
  assert.equal(dans('Avance de janvier     Reste à payer\n   2 604          500', 2604, AVANCE), 'hors contexte', 'dessus à 2 blocs : jamais une preuve');
  assert.equal(dans('Pensions 1AS\n  1 200', 1200, { libelle: 'Pensions (case 1AS)' }), 'oui', 'un seul bloc, un seul montant : accepté');
  assert.equal(dans('Salaires 1AJ Pensions 1AS\n  1 200', 1200, { libelle: 'Pensions (case 1AS)' }), 'hors contexte', 'deux codes au-dessus');
});

test('5e relecture 2 (GRAVE) : deux montants sur la ligne : le libellé du dessus ne prouve pas le second', () => {
  assert.equal(dans('Avance de janvier\n2026 : 2 604   2025 : 2 500', 2500, AVANCE), 'hors contexte');
  assert.equal(dans('Avance de janvier\n2026 : 2 604   2025 : 2 500', 2604, AVANCE), 'hors contexte');
});

test('5e relecture 3 : un montant déjà écarté par Franck, relu plus tard, ne relance pas le conflit', async () => {
  const d = depot({ [clePiece(SHA)]: fiche('Avance de janvier : 2 604 €'), [clePiece(AUTRE)]: fiche('Avance de janvier : 2 700 €', [RECTIF]) });
  await noter(d, { montant: 2604 });
  await noter(d, { montant: 2700, source: RECTIF, empreinte: AUTRE });
  await noterChiffre({ an: 2025, ...AVANCE, montant: 2700, source: RECTIF, decision_franck: 'mail:AAMkADQ5ZTgxYz' }, d.m);
  const r = await noter(d, { montant: 2604 });
  assert.equal(r.deja_tranche, true); assert.match(r.consigne, /Déjà tranché par Franck/);
  const n = d.chiffres().annee2025[0];
  assert.equal(n.montant, 2700); assert.equal(n.conflit, undefined);
  assert.equal(marquerConnuEtDemande(avance(), manque(), 2026, [], /perso/, avecNotes({}, d.chiffres())).etat, 'ok');
  // pur : noterChiffreDans garde la note telle quelle
  const { noterChiffreDans } = await import('../api/_gestion.js');
  const p = /** @type {any} */ ({ an: 2025, ...AVANCE, montant: 2604, source: AVIS, relu: true, preuve: n.preuve, methode: 'double lecture' });
  assert.equal(noterChiffreDans(d.chiffres(), p, '2026-12-08').annee2025[0].conflit, undefined);
});

test('5e et 6e relectures 4 (D) : decision_franck exige une référence qui existe vraiment (mail ou journal relus)', async () => {
  const { verifierReference } = await import('../api/_chiffres_connus.js');
  const d = depot({});
  for (const r of ['inventé', 'mail', 'oui', '07/12/2026 « garde le rectificatif »', '2026-12-07 : Franck garde 2700', 'journal:', 'journal:2026-12-07-3']) assert.match(String((await verifierReference(r, d.m)).erreur), /référence non vérifiable/, r);
  assert.equal((await verifierReference(`mail:${MAIL1}`, d.m)).ok, true);
  assert.equal((await verifierReference(`journal:${ENTREE}`, d.m)).ok, true);
  assert.match(String((await verifierReference('mail:AAMkINVENTE0000', d.m)).erreur), /mail .* introuvable/, 'mail de pure forme');
  assert.match(String((await verifierReference(`journal:${'0'.repeat(32)}`, d.m)).erreur), /introuvable/, 'entrée de pure forme');
  assert.match(String((await verifierReference(`mail:${MAIL1}`, { lireMail: null })).erreur), /pas de jeton Outlook/, 'sans jeton : non vérifiable');
  assert.match(String((await verifierReference(`mail:${MAIL1}`, { lireMail: async () => { throw new Error('Graph 503'); } })).erreur), /non vérifiable : Graph 503/);
  assert.match((await noterChiffre({ an: 2025, ...AVANCE, montant: 2700, source: RECTIF, decision_franck: 'inventé' }, d.m)).erreur, /decision_franck refusée : référence non vérifiable/);
});

test('5e relecture 5 : « case 1 GB : 2 604 » : le code espacé est reconnu ; « 1 GB » n’est pas un montant', () => {
  assert.equal(dans('case 1 GB : 2 604', 2604, { libelle: 'Revenus de gérant (case 1GB)' }), 'oui');
  assert.deepEqual(montantsDuTexte('case 1 GB : 2 604'), [260400]);
  assert.deepEqual(montantsDuTexte('Montant 12 000 HT'), [1200000], '« HT » n’est pas un code');
  assert.equal(dans('case 1 AJ : 2 604', 2604, { libelle: 'Revenus de gérant (case 1GB)' }), 'hors contexte');
});

test('5e relecture 6 : seule une 2e lecture hors libellé du MÊME montant passe « à faire voir »', async () => {
  const d = depot({ [clePiece(SHA)]: fiche('Revenu fiscal de référence : 26 749 €\nAvance de janvier : 2 604 €\nAutre : 1 500') });
  await noter(d, { ...RFR, montant: 2604 });
  const autre = await noter(d, { ...RFR, montant: 1500 });
  assert.equal(autre.decision_proposee, undefined, 'autre montant : encore à relire');
  assert.equal(chiffresARelire(d.chiffres()).length, 1);
  const meme = await noter(d, { ...RFR, montant: 1500 });
  assert.match(meme.decision_proposee, /à faire voir à Franck/);
});
