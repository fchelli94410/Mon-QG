// Lot FCI-72b (fiche docs/lancements/LOT-FCI-72b.json, avis « pro ») : une version datée d'un n° dont une autre version n'a pas de
// date certaine porte une raison distincte, jamais levée : ni créance, ni encaissement désigné, ni écriture. Clients, n° et montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { rangerDocuments, ventesControlees, ventesDuJeu } from '../api/_compta_faits_documents.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import { chiffresSociete } from '../api/_config.js';
import { RAISONS_FACTURES as RF, marquerSansDate } from '../compta/faits/facture-emise.js';
import { versionPossible } from '../compta/faits/ventes-entite.js';
import { jugerBanqueEntite, reglesDe } from '../compta/faits/banque-entite.js';
import { journalEntite } from '../compta/faits/journal-entite.js';

const siren = String(chiffresSociete('fci').siren).replace(/(\d{3})(\d{3})(\d{3})/, '$1 $2 $3');
const t = (n, date, ttc, tva = '200.00') => [' EMETTEUR - 1 rue Exemple', '      CLIENT ALPHA', '      2 rue du Client', '      FACTURE', ' Date    Numéro de facture    Votre référence', ` ${date}     ${n}     REF${n}`,
  ' Base HT   Taux TVA   Montant TVA   Total HT  1,000.00 €', ` 1,000.00 €   20.00   ${tva} €   Total TVA  ${tva} €`, ` Total TTC  ${ttc}`, ` Siren ${siren} 000 17`].join('\n'); // inventé
async function jeu(textes, noms) {
  const sha = (x) => createHash('sha256').update(x).digest('hex');
  const faits = creerFaits(stockageMemoire());
  const fichiers = Object.keys(textes).map((id) => ({ id, nom: noms[id] }));
  const d = { faits, lister: async () => ({ ok: true, fichiers, horsMotif: [] }), telecharger: async (_, id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') };
  const r = await rangerDocuments('at', 2025, { documents: Object.keys(textes).map((id) => ({ id, empreinte: sha(textes[id]), texte: textes[id] })) }, d, 'FCI', 'ventes');
  assert.equal(r.ok, true, r.erreur);
  return faits;
}
const TEXTES = { a: t('905', '10/03/2025', '1,200.00 €'), b: t('905', '2/3/2025', '1,250.00 €', '250.00'), c: t('906', '20/03/2025', '1,200.00 €') }; // inventé
const NOMS = { a: '2025-03-10 - Facture 905 - FCI.pdf', b: '2025 - Facture 905 - copie 2 - FCI.pdf', c: '2025-03-20 - Facture 906 - FCI.pdf' };

test('72b-1 : ventesControlees et ventesDuJeu : la version datée d\'un n° dont une autre version est sans date porte la raison distincte, aux deux endroits', async () => {
  const faits = await jeu(TEXTES, NOMS);
  for (const liste of [await ventesControlees(2025, 'FCI', faits), (await ventesDuJeu(2025, 'FCI', faits)).factures]) {
    const datee = liste.find((x) => x.numero === '905' && x.date), seule = liste.find((x) => x.numero === '906');
    assert.equal(datee.aProuver, RF.sansDate); assert.ok(datee.raisons.includes(RF.sansDate));
    assert.equal(versionPossible(datee), false, 'jamais désignée par un encaissement');
    assert.equal(seule.aProuver, null, 'n° sans autre version : inchangé');
    const ambigue = liste.find((x) => x.numero === '905' && !x.date);
    if (ambigue) assert.equal(ambigue.aProuver, RF.ambigue, 'version sans date : sa raison du lecteur, jamais la raison distincte');
  }
});

test('72b-2 : classement : la version datée n\'est plus une créance au 31/12 et l\'encaissement qui cite le n° n\'est pas relié', async () => {
  const faits = await jeu(TEXTES, NOMS);
  const ventes = await ventesControlees(2025, 'FCI', faits);
  const L = (id, date, montant, libelle) => ({ id, compte: 'fci-ca-courant', date, montant, libelle });
  const j = jugerBanqueEntite({ an: 2025, lignes: [L('a', '2025-04-10', 120000, 'Virement Client Alpha | Fact 905')], cfg: reglesDe('FCI'), ventes }); // inventé
  assert.notEqual(j.lignes[0].statut, 'reliee');
  const creances = j.sansLigne.map((x) => x.cle);
  assert.ok(!ventes.filter((x) => x.numero === '905').some((x) => creances.includes(x.cle)), 'aucune version du n° en créance');
  assert.ok(ventes.filter((x) => x.numero === '906').every((x) => creances.includes(x.cle)), 'facture sans autre version : créance comme avant');
});

test('72b-3 : marquerSansDate : ajout sans doublon, aProuver gardé s\'il est posé, versions sans date et autres n° inchangés', () => {
  const fs = [{ numero: '1', date: '2025-01-01', aProuver: RF.double, raisons: [RF.double] }, { numero: '1', date: null, aProuver: RF.ambigue, raisons: [RF.ambigue] }, { numero: '2', date: '2025-01-01', aProuver: null, raisons: [] }];
  marquerSansDate(fs, new Set(['1'])); marquerSansDate(fs, new Set(['1']));
  assert.deepEqual(fs[0], { numero: '1', date: '2025-01-01', aProuver: RF.double, raisons: [RF.double, RF.sansDate] });
  assert.deepEqual(fs[1].raisons, [RF.ambigue]); assert.equal(fs[2].aProuver, null);
  assert.equal(versionPossible(fs[0]), false);
});

test('72b-4 : journal : la version datée reste à prouver avec la raison distincte, rien écrit, même si une ligne la citait', () => {
  const AN = 2030, COL = ['id', 'compte', 'date', 'montant', 'libelle', 'regle', 'type', 'famille', 'statut', 'raison', 'en_face', 'preuve'];
  const VE = { journal: 'VE', journal_tva: 'OD', regles: ['ve'], client: '411000', tva_attente: '445863', tva_collectee: '445712', produits: { CALPHA: '706001' } };
  const JC = { attente: '471000', virement_interne: '580000', ouverture: { code: 'AN' }, comptes: { bt: '512300' }, journaux: { bt: { code: 'BQ3' } }, contreparties: { ve: '411000' },
    aux_libelle: { regles: ['ve'], obligatoire: true, alias: { 'ALPHA SOFT': 'CALPHA' } }, ventes: VE };
  const GL = { totaux: { 706001: { debit: 0, credit: 0, solde: 0, lib: 'PRESTATIONS ALPHA SOFT' } }, a_prouver: [] };
  const f = { cle: 'doc:a', numero: '101', date: `${AN}-03-31`, client: 'ALPHA SOFT SAS', ttc: 1500, ht: 1250, tva: 250, aProuver: RF.sansDate, raisons: [RF.sansDate] }; // inventé
  const lignes = [['l1', 'bt', `${AN}-04-15`, 1500, 'VIR ALPHA SOFT', 've', 'piece', 14, 'reliee', null, null, 'doc:a']]; // inventé
  const r = journalEntite({ an: AN, cfg: JC, classement: { colonnes: COL, compteurs: { lignes: 1 }, lignes }, fec: [], releves: null, suivants: [], fiches: [], dat: null, gl: GL, ventes: { lu: true, factures: [f], manques: [] } });
  assert.ok(!r.journal.ecritures.some((x) => String(x.source).startsWith('vente-')));
  assert.ok(r.statuts.some((x) => x.quoi === 'facture émise 101' && x.raison === RF.sansDate));
});
