// Lot FCI-31c-2b-1 (plan /mnt/project-files/refaire-zero/fci/plan-31c2b.md v3, relu « pro ») : famille 7 (virements de notes de
// frais) ↔ notes et relevés de km contrôlés du dossier FRAIS de l'exercice. Libellés réécrits sur le modèle des relevés réels, sans
// nom ; montants INVENTÉS.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { jugerBanqueEntite, jeuBanqueEntite, reglesDe, VERSION_BANQUE_ENTITE } from '../compta/faits/banque-entite.js';
import { moisDuVirement, RAISONS_FRAIS, raisonLecture } from '../compta/faits/frais-entite.js';
import { fraisControles } from '../api/_compta_faits_documents.js';
import { VERSION_NOTE_FRAIS, lireNoteFrais } from '../compta/faits/note-frais.js';
import { texteDocx } from '../compta/faits/texte-office.js';

// zip d'un seul fichier word/document.xml, sans compression (méthode 0)
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
function zipUn(xml) {
  const d = Buffer.from(xml), n = Buffer.from('word/document.xml'), c = crc(d);
  const h = Buffer.alloc(30); h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt32LE(c, 14); h.writeUInt32LE(d.length, 18); h.writeUInt32LE(d.length, 22); h.writeUInt16LE(n.length, 26);
  const e = Buffer.alloc(46); e.writeUInt32LE(0x02014b50, 0); e.writeUInt16LE(20, 4); e.writeUInt16LE(20, 6); e.writeUInt32LE(c, 16); e.writeUInt32LE(d.length, 20); e.writeUInt32LE(d.length, 24); e.writeUInt16LE(n.length, 28);
  const cd = Buffer.concat([e, n]), fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(1, 8); fin.writeUInt16LE(1, 10); fin.writeUInt32LE(cd.length, 12); fin.writeUInt32LE(30 + n.length + d.length, 16);
  return Buffer.concat([h, n, d, cd, fin]);
}

const CFG = reglesDe('FCI');
const L = (id, date, montant, libelle) => ({ id, compte: 'fci-ca-courant', date, montant, libelle });
const net = (l) => l.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^\d\d\.\d\d\s+/, '');
const juge = (lignes, frais) => { const j = jugerBanqueEntite({ an: 2025, lignes, cfg: CFG, frais }); return { j, par: Object.fromEntries(j.lignes.map((l) => [l.id, l])) }; };

test('FCI31c2b1-1 : mois et forme lus sur le libellé (libellés modèles des relevés réels)', () => {
  const cas = [
    ['26.02 Virement Web Utilisateur frais Km janvi | ¨ | frais Km janvier 2025', ['2025-01'], 'releve-km'],
    ['26.02 Virement Web Utilisateur frais janvier | frais janvier 2025', ['2025-01'], 'note'],
    ['28.02 Virement Web Utilisateur frais km fev 2 | frais km fev 25', ['2025-02'], 'releve-km'],
    ['02.04 Virement Web Utilisateur frais deplacem | frais deplacement mars 2025', ['2025-03'], 'note'],
    ['02.04 Virement Web Utilisateur frais restaura | ¨ | frais restauration mars 2025', ['2025-03'], 'note'],
    ['10.05 Virement Web Utilisateur frais avril 25 | frais avril 25', ['2025-04'], 'note'],
    ['31.05 Virement Web Utilisateur frais km mai 2 | frais km mai 25', ['2025-05'], 'releve-km'],
    ['31.12 Virement Web Utilisateur Gs Km dec 25 | Km dec 25frais kilometrique decembre 2025', ['2025-12'], 'releve-km'],
    ['31.12 Virement Web Utilisateur Gs frais dec25 | frais dec25frais depenses Decembre 2025', ['2025-12'], 'note']
  ];
  for (const [l, mois, forme] of cas) assert.deepEqual(moisDuVirement(net(l)), { mois, forme, repere: true }, l); // lot FCI-32-hc-3 : repere ajouté, mois et forme inchangés
  assert.deepEqual(moisDuVirement(net('Virement Web Utilisateur frais')).mois, []);
  assert.deepEqual(moisDuVirement(net('Virement Web mars 2025 Utilisateur frais')).mois, [], 'mois AVANT « frais » : non lu');
  assert.deepEqual(moisDuVirement(net('Virement Web frais mars 2025 avril 2025')).mois, ['2025-03', '2025-04']);
  assert.deepEqual(moisDuVirement(net('Virement Web frais domaine 25 maison 2025')).mois, [], 'mot contenant un mois : non lu');
});

const NOTE = (cle, mois, total, aProuver = false) => ({ cle, forme: 'note', mois, total, aProuver });
const KM = (cle, mois, total, aProuver = false) => ({ cle, forme: 'releve-km', mois, total, aProuver });

test('FCI31c2b1-2 : lien unique au centime, jamais « reliée » ; raisons fermées', () => {
  const lignes = [
    L('a', '2025-02-26', -1234, '26.02 Virement Web Utilisateur frais janvier | frais janvier 2025'), // inventé
    L('b', '2025-02-26', -567, '26.02 Virement Web Utilisateur frais Km janvi | frais Km janvier 2025'), // inventé
    L('c', '2025-05-10', -999, '10.05 Virement Web Utilisateur frais avril 25 | frais avril 25'), // inventé
    L('d', '2025-05-31', -888, '31.05 Virement Web Utilisateur frais mai 2025 | frais mai 2025'), // inventé
    L('e', '2025-04-02', -777, '02.04 Virement Web Utilisateur frais deplacem | frais deplacement mars 2025'), // inventé
    L('f', '2025-04-02', -666, '02.04 Virement Web Utilisateur frais | frais'), // inventé
    L('g', '2025-01-05', -555, '05.01 Virement Web Utilisateur frais decembre 2024'), // inventé
    L('h', '2025-04-03', -444, '03.04 Virement Web Utilisateur frais mars 2025 avril 2025') // inventé
  ];
  const frais = [NOTE('doc:n1', ['2025-01'], 1234), KM('doc:k1', ['2025-01'], 567), NOTE('doc:n4', ['2025-04'], null, true), NOTE('doc:n3', ['2025-03'], 700)]; // inventé
  const { j, par } = juge(lignes, frais);
  assert.ok(j.lignes.every((l) => l.statut === 'a-prouver'), 'famille 7 jamais reliée');
  assert.equal(par.a.raison, RAISONS_FRAIS.note); assert.equal(par.a.preuve, 'doc:n1');
  assert.equal(par.b.raison, RAISONS_FRAIS.km); assert.equal(par.b.preuve, 'doc:k1');
  assert.equal(par.c.raison, raisonLecture([])); assert.equal(par.c.preuve, null); // lot FCI-32-frais-1 : contrôles du document recopiés (aucun ici)
  assert.equal(par.d.raison, RAISONS_FRAIS.aucun);
  assert.equal(par.e.raison, `${RAISONS_FRAIS.total} : total imprimé 7,00 € pour un virement de 7,77 €`); // inventé ; lot FCI-32-frais-1 : raison chiffrée
  assert.equal(par.f.raison, RAISONS_FRAIS.sansMois);
  assert.equal(par.g.raison, RAISONS_FRAIS.hors);
  assert.equal(par.h.raison, `${RAISONS_FRAIS.plusieurs}${RAISONS_FRAIS.memesMois}`); // lot FCI-32-frais-1 : aucun document des mêmes mois
  assert.equal(j.notesReliees, 2);
  // document contrôlé sans virement (n3 : total différent, non candidat) ; candidats jamais « sans ligne »
  assert.deepEqual(j.sansLigne.filter((x) => x.raison === RAISONS_FRAIS.sansLigne).map((x) => x.cle), ['doc:n3']);
});

test('FCI31c2b1-3 : plusieurs candidats, même document pour deux virements, autre document du mois à prouver, deux mois', () => {
  const v = (id, m) => L(id, '2025-03-01', -1000, `01.03 Virement Web Utilisateur frais ${m}`); // inventé
  let r = juge([v('a', 'janvier 2025')], [NOTE('doc:1', ['2025-01'], 1000), NOTE('doc:2', ['2025-01'], 1000)]).par; // inventé
  assert.equal(r.a.raison, RAISONS_FRAIS.candidats);
  const x = juge([v('a', 'janvier 2025'), v('b', 'janv 25')], [NOTE('doc:1', ['2025-01'], 1000)]); // inventé
  assert.equal(x.par.a.raison, RAISONS_FRAIS.partage); assert.equal(x.par.b.raison, RAISONS_FRAIS.partage);
  assert.equal(x.j.notesReliees, 0); assert.deepEqual(x.j.sansLigne, [], 'candidat de deux virements : pas « sans ligne »');
  r = juge([v('a', 'janvier 2025')], [NOTE('doc:1', ['2025-01'], 1000), NOTE('doc:2', ['2025-01'], null, true)]).par; // inventé
  assert.equal(r.a.raison, RAISONS_FRAIS.note + RAISONS_FRAIS.autre);
  r = juge([v('a', 'juillet 2025')], [NOTE('doc:1', ['2025-06', '2025-07'], 1000)]).par; // inventé
  assert.equal(r.a.preuve, 'doc:1');
  // relecture 1 (MOYEN) : D (mai-juin) candidat de la ligne de mai (avec E) ET de celle de juin : jamais relié
  const y = juge([v('m', 'mai 2025'), v('j', 'juin 2025')], [NOTE('doc:D', ['2025-05', '2025-06'], 1000), NOTE('doc:E', ['2025-05'], 1000)]); // inventé
  assert.equal(y.par.m.raison, RAISONS_FRAIS.candidats); assert.equal(y.par.j.raison, RAISONS_FRAIS.partage); assert.equal(y.j.notesReliees, 0);
  // relecture 1 (FAIBLE) : « km2 » (mot collé à un chiffre) ne fait pas un relevé de km
  assert.equal(moisDuVirement(net('Virement Web Utilisateur km2 frais janvier 2025')).forme, 'note');
  // la forme compte : un relevé de km n'est jamais candidat d'un virement de note
  r = juge([v('a', 'janvier 2025')], [KM('doc:1', ['2025-01'], 1000)]).par; // inventé
  assert.equal(r.a.raison, RAISONS_FRAIS.aucun);
});

test('FCI31c2b1-4 : aucune autre famille changée (avant = après) ; version et compteur du jeu', () => {
  const autres = [L('p', '2025-01-04', -3500, '04.01 Cotis Offre Compte à composer Pro | Facture N°0000000000001'), L('q', '2025-01-10', 100000, '10.01 Virement Client Facture 1')]; // inventé
  const f7 = L('a', '2025-02-26', -1234, '26.02 Virement Web Utilisateur frais janvier | frais janvier 2025'); // inventé
  const sans = jugerBanqueEntite({ an: 2025, lignes: autres, cfg: CFG }).lignes;
  const avec = jugerBanqueEntite({ an: 2025, lignes: [...autres, f7], cfg: CFG, frais: [NOTE('doc:n1', ['2025-01'], 1234)] }).lignes.filter((l) => l.id !== 'a'); // inventé
  assert.deepEqual(avec, sans);
  assert.equal(VERSION_BANQUE_ENTITE, 'banque-entite-19'); // lot C2-2c7 : famille 6 ; lot FCI-31d-2 : famille 12
  const { jeu } = jeuBanqueEntite('FCI', 2025, { lignes: [f7], releves: 'jeu:r', frais: [NOTE('doc:n1', ['2025-01'], 1234)] }, new Date('2026-12-21T12:00:00Z')); // inventé
  assert.equal(jeu[1].compteurs.notes_reliees, 1); assert.equal(jeu[1].compteurs.reliee, 0);
});

test('FCI31c2b1-5 : chargeur : documents contrôlés lus, à prouver par leur nom, autre version ignorée', async () => {
  const docs = [
    { doc: 'doc:n', nom: '2025-01 - Note de frais janvier 2025 - FCI.doc', a_prouver: [], texte_sha: 't' },
    { doc: 'doc:k', nom: '2025-02 - Frais km février 2025 - FCI.xlsm', a_prouver: ['x'], texte_sha: 't2' }
  ];
  const faitsNote = [['fait:a', { montant: 1234, periode_imprimee: 'FRAIS FCI 01/2025', texte_sha: 't', champs: { etiquette: 'note' } }]]; // inventé
  const faits = { jeuActif: async (nom) => (nom === 'documents-fci-frais' ? { cle: 'jeu:f', valeur: { version_code: VERSION_NOTE_FRAIS, docs } } : null), faitsDuDoc: async () => faitsNote };
  assert.deepEqual(await fraisControles(2025, 'FCI', faits), [
    { cle: 'doc:n', forme: 'note', mois: ['2025-01'], total: 1234, aProuver: false }, // inventé
    { cle: 'doc:k', forme: 'releve-km', mois: ['2025-02'], total: null, aProuver: true, controles: ['x'] } // lot FCI-32-frais-1 : contrôles rangés passés pour la raison
  ]);
  const vieux = { ...faits, jeuActif: async () => ({ cle: 'j', valeur: { version_code: 'note-frais-v0', docs } }) };
  assert.deepEqual(await fraisControles(2025, 'FCI', vieux), []);
  const src = fs.readFileSync(new URL('../compta/faits/frais-entite.js', import.meta.url), 'utf8').replace(/\/\/.*$/gm, '');
  assert.ok(!/\b20\d\d\b/.test(src) && !/fci|chelli/i.test(src), 'aucune valeur propre à l\'utilisateur');
});

test('FCI31c2b1-6 : FAIBLE repris (montant après un mois non pris pour une année ; date « 45000.0 » ; texte déplacé non lu)', () => {
  assert.equal(lireNoteFrais('Frais mai 12.50\n02/05 Repas 1.00 1.00').forme, null); // inventé : « 12.50 » n'est pas une année
  assert.equal(VERSION_NOTE_FRAIS, 'note-frais-v3');
  const t = texteDocx(Buffer.from(zipUn('<w:document><w:body><w:p><w:moveFrom><w:r><w:t>vieux</w:t></w:r></w:moveFrom><w:moveTo><w:r><w:t>neuf</w:t></w:r></w:moveTo></w:p></w:body></w:document>')));
  assert.ok(!t.includes('vieux') && t.includes('neuf'));
  const km = lireNoteFrais('#date1904=0\n#feuille F\nD15=Date\tE15=Kms\tL15=TOTAL\nD16=45658.0\tE16=10\nH49=Taux / Km :\tI49=0.5\nK50=TOTAL\tL50=5'); // inventé
  assert.deepEqual(km.aProuver, []); assert.equal(km.trajets[0].date, '2025-01-01');
});
