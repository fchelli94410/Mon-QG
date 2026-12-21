// Lot C1 (21/12/2026, plan /mnt/project-files/refaire-zero/chelsy/plan-c1.md v3 relu « pro ») : FEC d'une entité rangé en faits
// (jeu « fec-<entité> », CompteLib et CompAux gardés, version fec-entite), sans toucher le jeu « fec » LMNP.
// Données inventées : aucune donnée réelle dans le dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { faitsDuFec, jeuDuFec, VERSION_FEC, VERSION_FEC_ENTITE } from '../compta/faits/fec.js';
import { rangerFec, choisirFecEntite } from '../api/_compta_faits_fec.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const TETE = 'JournalCode\tJournalLib\tEcritureNum\tEcritureDate\tCompteNum\tCompteLib\tCompAuxNum\tCompAuxLib\tPieceRef\tPieceDate\tEcritureLib\tDebit\tCredit\tEcritureLet\tDateLet\tValidDate\tMontantdevise\tIdevise';
const l = (/** @type {string[]} */ ...c) => c.join('\t');
const FEC = [TETE,
  l('AC', 'Achats', '1', '20290310', '622600', 'Honoraires', '', '', 'P1', '20290310', 'Honoraires', '100,00', '', '', '', '20290310', '', ''),
  l('AC', 'Achats', '1', '20290310', '401000', 'Fournisseurs', 'F001', 'Cabinet test', 'P1', '20290310', 'Honoraires', '', '100,00', '', '', '20290310', '', '')].join('\n') + '\n';
const F = { id: 'IDX', nom: '000000000FEC20291231.txt', modifie: '2030-02-01T10:00:00Z' };

test('C1-FEC-1 : FEC d\'une entité = CompteLib et CompAux gardés ; FEC LMNP inchangé', () => {
  assert.notEqual(VERSION_FEC_ENTITE, VERSION_FEC);
  const e = faitsDuFec({ octets: Buffer.from(FEC), ...F }, { version: VERSION_FEC_ENTITE });
  assert.equal(e.faits[1][1].champs.aux_num, 'F001');
  assert.equal(e.faits[1][1].champs.aux_lib, 'Cabinet test');
  assert.equal(e.faits[0][1].champs.compte_lib, 'Honoraires');
  assert.ok(e.faits[0][0].endsWith(`:${VERSION_FEC_ENTITE}`));
  const m = faitsDuFec({ octets: Buffer.from(FEC), ...F });
  assert.deepEqual(Object.keys(m.faits[1][1].champs), ['ecriture_num', 'piece_date', 'debit', 'credit']);
  const { jeu, fin } = jeuDuFec(2029, e.doc, e.faits, F, new Date('2030-02-02T00:00:00Z'), { mot: 'fec-chelsy', version: VERSION_FEC_ENTITE });
  assert.match(jeu[0], /^jeu:fec-chelsy:2029:/);
  assert.match(fin[0], /^fin:fec-chelsy:2029:/);
  assert.equal(jeu[1].totaux['401000'].lib, 'Fournisseurs');
});

test('C1-FEC-2 : rangerFec d\'une entité range le jeu « fec-<entité> », 2e passage = rien lu', async () => {
  const faits = creerFaits(stockageMemoire());
  let lus = 0;
  const d = { faits, entite: 'CHELSY', choisir: async () => F, telecharger: async () => { lus++; return Buffer.from(FEC); }, maintenant: new Date('2026-02-02T00:00:00Z') };
  const r1 = await rangerFec('jeton', 2029, d);
  assert.equal(r1.ok, true); assert.equal(r1.lignes, 2);
  assert.ok(await faits.jeuActif('fec-chelsy', 2029));
  assert.equal(await faits.jeuActif('fec', 2029), null);
  const r2 = await rangerFec('jeton', 2029, d);
  assert.equal(r2.deja, true); assert.equal(lus, 1);
  await assert.rejects(() => rangerFec('jeton', 2029, { ...d, entite: 'x y' }), /entité illisible/);
});

test('C1-FEC-3 : choix du FEC d\'une entité = sous-dossier d\'archive le plus récent, fichier de l\'exercice (aucun SIREN en config)', async () => {
  const dossiers = async () => ['2028-01 - Archive comptable FEC (cabinet) - x', '2030-02 - Archive comptable FEC (cabinet) - x', 'Autre'];
  /** @type {string[]} */ const vus = [];
  const lister = async (/** @type {string} */ _a, /** @type {string} */ ch) => { vus.push(ch); return [{ nom: '123456789FEC20281231.txt', id: 'a' }, { nom: '123456789FEC20291231.txt', id: 'b' }, { nom: 'plaquette.pdf', id: 'c' }]; };
  const f = await choisirFecEntite('jeton', 2029, 'CHELSY', { dossiers, lister });
  assert.equal(f && f.id, 'b');
  assert.ok(vus[0].endsWith('/2030-02 - Archive comptable FEC (cabinet) - x'));
  assert.equal(await choisirFecEntite('jeton', 2027, 'CHELSY', { dossiers, lister }), null);
  await assert.rejects(() => choisirFecEntite('jeton', 2029, 'INCONNUE', { dossiers, lister }), /sans source de FEC/);
});
