// Lot FCI-31e-1 (plan /mnt/project-files/refaire-zero/fci/plan-31e.md v3) : relevé annuel ou attestation de versements d'un contrat
// d'assurance (retraite, prévoyance) lu en faits ; famille 4 du classement reliée par total annuel imprimé du contrat. Tests écrits
// avant le code, données INVENTÉES (aucun montant, n° ni nom réel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lireReleveAssureur, faitsReleveAssureur, lectureAssureur } from '../compta/faits/releve-assureur.js';
import { jugerBanqueEntite, reglesDe, PAR_TOTAL_CONTRAT, RAISONS, raisonFamille } from '../compta/faits/banque-entite.js';
import { entreeDe, rangerDocuments, annuelsControles } from '../api/_compta_faits_documents.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';

const sha = (t) => createHash('sha256').update(t).digest('hex');
const CFG = reglesDe('FCI');

// ---------- relevé annuel (forme « TOTAL DES VERSEMENTS BRUTS EFFECTUÉS EN AAAA ») ----------
const releve = ({ num = 'RA 000000000011', pied = 'RA000000000011', total = '30,00', an = '2025', lignes = null } = {}) => `
                                        Numéro ${num}
                                        LE TOTAL DES VERSEMENTS BRUTS* EFFECTUÉS EN ${an} S’ÉLÈVE À ${total} €
xrsruc00-110426V7.34.0-${pied}
   ART 154 BIS DU CGI                 VERSEMENT                     05/01/${an}                            10,00 €
${(lignes || ['05/06', '05/06']).map((d) => `                                      VERSEMENT TOTAL               ${d}/${an}                            10,00 €`).join('\n')}
xrsruc00-110426V7.34.0-${pied}
`; // inventé
// ---------- attestation (forme « période du 01/01/AAAA au 31/12/AAAA » + « TOTAL … euros ») ----------
const MA = '1 000.00', MT = '2 000.00'; // inventé
const attestation = ({ total = MT } = {}) => `
             versées sur votre contrat de prévoyance n°AN000000000022 souscrit par une association
             Voici les échéances réglées sur la période du 01/01/2025 au 31/12/2025.
             01/01/2025                                       ${MA} euros
             01/02/2025                                       ${MA} euros
             TOTAL                                            ${total} euros
xfidmp00-140126V1.4-AN000000000022
`; // inventé

test('FCI31e1-1 : relevé lu : n° (avec espace ou collé), année, total, versements identiques gardés', () => {
  const r = lireReleveAssureur(releve());
  assert.deepEqual(r.aProuver, []);
  assert.equal(r.contrat, 'RA000000000011');
  assert.equal(r.annee, '2025');
  assert.equal(r.total.montant, 3000);
  assert.deepEqual(r.versements.map((v) => [v.date, v.montant]), [['2025-01-05', 1000], ['2025-06-05', 1000], ['2025-06-05', 1000]]);
  const a = lireReleveAssureur(attestation());
  assert.deepEqual(a.aProuver, []);
  assert.equal(a.contrat, 'AN000000000022'); assert.equal(a.total.montant, 200000); assert.equal(a.versements.length, 2);
});

test('FCI31e1-2 : contrôles du lecteur (raisons fermées)', () => {
  assert.match(lireReleveAssureur(releve({ total: '40,00' })).aProuver.join(), /somme des versements différente du total/);
  assert.match(lireReleveAssureur(releve({ pied: 'RA000000000099' })).aProuver.join(), /plusieurs n° de contrat/);
  assert.match(lireReleveAssureur(releve({ lignes: ['05/06', '05/06'] }).replace(/2025 S’ÉLÈVE/, '2024 S’ÉLÈVE')).aProuver.join(), /versement daté hors de l'année/);
  assert.match(lireReleveAssureur('rien').aProuver.join(), /format non lu/);
  assert.match(lireReleveAssureur(releve() + releve()).aProuver.join(), /total des versements non lu une seule fois/);
});

test('FCI31e1-3 : faits et lecture : 3 versements identiques = 3 faits ; lecture = contrat, année, total, versements', () => {
  const t = releve(), r = faitsReleveAssureur({ texte: t, octetsSha: sha(t), nom: 'n', id: 'i' });
  assert.deepEqual(r.aProuver, []);
  assert.equal(r.faits.filter(([, v]) => v.champs.etiquette === 'versement').length, 3);
  const l = lectureAssureur(r.faits);
  assert.equal(l.contrat, 'RA000000000011'); assert.equal(l.annee, '2025'); assert.equal(l.total.montant, 3000);
  assert.equal(l.du, '2025-01-01'); assert.equal(l.au, '2025-12-31');
});

test('FCI31e1-4 : config : entrée « assureur » famille 4, aucun n° en config', () => {
  const e = entreeDe('FCI', 'assureur');
  assert.deepEqual(e.familles, [4]); assert.equal(e.couverture, 'annuelle'); assert.equal(e.lecteur, 'releve-assureur');
  assert.ok(!/\d{5,}/.test(JSON.stringify(e)));
  const m = new RegExp(e.motif);
  assert.ok(m.test('2026-04-11 - AG2R - Releve annuel - RA000000000011 - FCI.pdf'));
  assert.ok(m.test('2026-01-19 - AG2R - Attestation fiscale - AN000000000022 - FCI.pdf'));
  assert.ok(!m.test('2026-01-19 - AG2R - Echeancier 2026 - AN000000000022 - FCI.pdf'));
});

// ---------- serveur : deux contrats la même année ≠ en double ; même contrat deux fois = en double ----------
const serveur = (textes, fichiers) => {
  const faits = creerFaits(stockageMemoire());
  return { faits, d: { faits, lister: async () => ({ ok: true, fichiers }), telecharger: async (_, id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') } };
};
const envoi = (textes, fichiers) => ({ documents: fichiers.map((f) => ({ id: f.id, empreinte: sha(textes[f.id]), texte: textes[f.id] })) });

test('FCI31e1-5 : rangement par (année, contrat) ; annuelsControles rend un document par contrat', async () => {
  const textes = { a: releve(), b: attestation() }, fichiers = [{ id: 'a', nom: 'a' }, { id: 'b', nom: 'b' }];
  const { faits, d } = serveur(textes, fichiers);
  const r = await rangerDocuments('at', 2025, envoi(textes, fichiers), d, 'FCI', 'assureur');
  assert.equal(r.ok, true); assert.equal(r.aProuver, 0);
  const a = (await annuelsControles(2025, 'FCI', faits)).find((x) => x.id === 'assureur');
  assert.equal(a.docs.length, 2);
  assert.deepEqual(a.docs.map((x) => x.lecture.contrat).sort(), ['AN000000000022', 'RA000000000011']);
  // même contrat deux fois (textes différents) : les deux en double
  const t2 = { a: releve(), c: releve({ total: '30,00', lignes: ['05/07', '05/07'] }) }, f2 = [{ id: 'a', nom: 'a' }, { id: 'c', nom: 'c' }];
  const s2 = serveur(t2, f2);
  const r2 = await rangerDocuments('at', 2025, envoi(t2, f2), s2.d, 'FCI', 'assureur');
  assert.equal(r2.aProuver, 2);
  assert.equal((await annuelsControles(2025, 'FCI', s2.faits)).find((x) => x.id === 'assureur').docs.length, 0);
});

// ---------- classement : famille 4 ----------
const L = (id, date, montant, libelle) => ({ id, compte: 'fci-ca-courant', date, montant, libelle });
const ASS = (docs) => ({ id: 'assureur', lecteur: 'releve-assureur', compte: 'fci-ca-courant', familles: [4], doc: null, lecture: null, docs });
const D1 = { doc: 'doc:r1', lecture: { contrat: 'RA000000000011', annee: '2025', total: { cle: 'fait:t1', montant: 2500 } } }; // inventé
const PR = (id, date, m, ref) => L(id, date, m, `${date.slice(8, 10)}.${date.slice(5, 7)} Prlv La Mondiale | La MONDIALE/${ref}`);
const LIG = [PR('p1', '2025-01-06', -1500, 'RA0000000000112025010191'), PR('p2', '2025-02-06', -1500, 'RA0000000000112025020191'),
  L('p3', '2025-08-19', 500, '19.08 Virement La Mondiale Retraite | TROP-PERCUSRA000000000011-11111111')]; // inventé
const juge = (lignes, annuels) => Object.fromEntries(jugerBanqueEntite({ an: 2025, lignes, cfg: CFG, annuels }).lignes.map((l) => [l.id, l]));

test('FCI31e1-6 : famille 4 : groupe du contrat (débits − remboursement) = total imprimé → reliées par total', () => {
  const s = juge(LIG, [ASS([D1])]);
  for (const k of ['p1', 'p2', 'p3']) { assert.equal(s[k].statut, 'reliee', k); assert.equal(s[k].raison, PAR_TOTAL_CONTRAT); assert.equal(s[k].preuve, 'total-annuel assureur|doc:r1 doc:r1'); }
  assert.equal(jugerBanqueEntite({ an: 2025, lignes: LIG, cfg: CFG, annuels: [ASS([D1])] }).parTotal, 3);
});

test('FCI31e1-7 : famille 4 : une ligne de plus → tout le groupe à prouver ; sans document ; n° suivi d\'autres chiffres', () => {
  const plus = [...LIG, PR('p4', '2025-03-06', -1500, 'RA0000000000112025030191')]; // inventé
  assert.ok(Object.values(juge(plus, [ASS([D1])])).every((l) => l.statut === 'a-prouver' && /somme des lignes du contrat différente du total/.test(l.raison)));
  assert.match(juge(LIG, [ASS([])]).p1.raison, /aucun relevé ni attestation du contrat lu et contrôlé/);
  // n° imprimé suivi de chiffres qui ne sont pas l'année de l'exercice : pas du contrat
  const autre = [PR('q1', '2025-01-06', -2500, 'RA0000000000119999')]; // inventé
  assert.equal(juge(autre, [ASS([D1])]).q1.raison, raisonFamille(4, CFG, 2025));
  // ligne sans n° de contrat (AXA) : raison de la famille inchangée (lot 31e-2)
  assert.equal(juge([L('x', '2025-01-03', -100, '03.01 Prlv AXA France Vie SA')], [ASS([D1])]).x.raison, raisonFamille(4, CFG, 2025)); // inventé
});

test('FCI31e1-8 : relecture 1 : autre référence « 2 lettres + 12 chiffres » sans document = ignorée ; milliers en espace fine', () => {
  const autre = LIG.map((l) => (l.id === 'p1' ? { ...l, libelle: `${l.libelle} | MD0000000000992025` } : l));
  assert.equal(juge(autre, [ASS([D1])]).p1.statut, 'reliee');
  assert.equal(lireReleveAssureur(attestation({ total: '2\u202f000.00' })).total.montant, 200000);
});
