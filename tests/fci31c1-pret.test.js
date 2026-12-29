// Lot FCI-31c-1 (plan /mnt/project-files/refaire-zero/fci/plan-31c1.md v1 relu « pro ») : tableau d'amortissement d'un prêt lu en
// faits (compta/faits/tableau-pret.js), entrée de documents « contrat » dans un dossier sans année, famille 1 du classement FCI
// reliée échéance par échéance. Tests écrits avant le code ; données INVENTÉES (aucun montant ni n° réel).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { lireTableauPret, faitsTableauPret, lectureTableau } from '../compta/faits/tableau-pret.js';
import { jugerBanqueEntite, jeuBanqueEntite, reglesDe, RAISONS, VERSION_BANQUE_ENTITE, raisonFamille } from '../compta/faits/banque-entite.js';
import { entreesDe, entreeDe, rangerDocuments, annuelsControles, listerDocuments, nomJeuDocuments } from '../api/_compta_faits_documents.js';
import { telechargerReleve, compteSuivi } from '../api/_compta_journal.js';
import { creerFaits, stockageMemoire } from '../api/_faits.js';
import fs from 'node:fs';

const sha = (t) => createHash('sha256').update(t).digest('hex');
const CFG = reglesDe('FCI');
const REF = '99990000004321'; // inventé
// tableau inventé : 4 échéances, 2 de différé (capital imprimé « 0 » sans virgule), dernier capital restant dû « 0 »
const LIGNES = [
  ['1', '5,00', '0', '5,00', '1 000,00', '2,00'], // inventé
  ['2', '5,00', '0', '5,00', '1 000,00', '2,00'], // inventé
  ['3', '505,00', '500,00', '5,00', '500,00', '1,00'],
  ['4', '502,50', '500,00', '2,50', '0', '0,50']
]; // inventé
const tableau = ({ lignes = LIGNES, du = '04/11/2024', au = '04/02/2025', jour = '4', phrase = true } = {}) => `                    Avenant à votre contrat de Prêt Garanti par l’Etat numéro ${REF}

                                            ANNEXE TABLEAU D’AMORTISSEMENT

${phrase ? `Votre Prêt numéro ${REF} doit faire l’objet d’un remboursement selon une périodicité mensuelle, le ${jour} de chaque mois, à compter
du ${du} jusqu’au ${au} selon l’échéancier suivant :` : ''}

                Montant de
                l’échéance               Capital                Intérêts           Capital restant dû     Commission
     N°
${lignes.map((l) => `     ${l[0].padStart(2)}             ${l[1].padStart(10)}           ${l[2].padStart(10)}          ${l[3].padStart(10)}            ${l[4].padStart(10)}          ${l[5].padStart(8)}`).join('\n')}
`; // inventé

test('FCI31c1-1 : tableau lu en faits, n° complet jamais gardé, dates calculées par la règle imprimée', () => {
  const r = lireTableauPret(tableau());
  assert.deepEqual(r.aProuver, []);
  assert.equal(r.lignes.length, 4);
  assert.deepEqual(r.lignes.map((l) => [l.rang, l.echeance, l.capital, l.interets, l.crd, l.commission]), [[1, 500, 0, 500, 100000, 200], [2, 500, 0, 500, 100000, 200], [3, 50500, 50000, 500, 50000, 100], [4, 50250, 50000, 250, 0, 50]]); // inventé
  const f = faitsTableauPret({ texte: tableau(), octetsSha: sha('pdf'), nom: 'n', id: 'i' });
  assert.ok(!JSON.stringify([f.doc, f.faits]).includes(REF), 'aucun fait ni doc ne porte le n° complet');
  assert.ok(!JSON.stringify(f.faits).includes(REF.slice(0, 8)));
  const regle = f.faits.find(([, v]) => v.champs.etiquette === 'regle')[1];
  assert.equal(regle.periode_imprimee, 'du 04/11/2024 au 04/02/2025');
  assert.equal(regle.champs.ref_fin, '4321');
  assert.ok(f.faits.every(([, v]) => v.date === undefined || v.date === null), 'aucune date déduite rangée en fait');
  const lu = lectureTableau(f.faits);
  assert.equal(lu.refFin, '4321');
  assert.deepEqual(lu.echeances.map((e) => [e.rang, e.date]), [[1, '2024-11-04'], [2, '2024-12-04'], [3, '2025-01-04'], [4, '2025-02-04']]);
  assert.equal(lu.du, '2024-11-04'); assert.equal(lu.au, '2025-02-04');
  assert.equal(lu.echeances[2].capital, 50000); // inventé
});

test('FCI31c1-2 : contrôles de lecture (rangs, nombre de mois, échéance = capital + intérêts, chaîne du capital restant dû, jour)', () => {
  const ko = (o, re) => assert.ok(lireTableauPret(tableau(o)).aProuver.some((m) => re.test(m)), String(re));
  ko({ lignes: [LIGNES[0], LIGNES[2], LIGNES[3]] }, /rangs/);
  ko({ au: '04/03/2025' }, /nombre de mois/);
  ko({ lignes: [LIGNES[0], LIGNES[1], ['3', '506,00', '500,00', '5,00', '500,00', '1,00'], LIGNES[3]] }, /capital \+ intérêts/); // inventé
  ko({ lignes: [LIGNES[0], LIGNES[1], ['3', '505,00', '500,00', '5,00', '400,00', '1,00'], LIGNES[3]] }, /capital restant dû/); // inventé
  ko({ lignes: [LIGNES[0], LIGNES[1], LIGNES[2], ['4', '502,50', '500,00', '2,50', '1,00', '0,50']] }, /capital restant dû/); // inventé
  ko({ jour: '5' }, /jour/);
  ko({ jour: '30', du: '30/11/2024', au: '28/02/2025' }, /jour/);
  ko({ phrase: false }, /périodicité/);
  assert.ok(lireTableauPret('autre chose').aProuver.some((m) => /format non lu/.test(m)));
  // OCR : la commission n'a aucun contrôle croisé : document à prouver
  const f = faitsTableauPret({ texte: tableau(), octetsSha: sha('pdf'), nom: 'n', id: 'i', origine: 'ocr' });
  assert.ok(f.aProuver.some((m) => /OCR/.test(m)));
});

// ---------- entrée de documents « contrat » ----------
test('FCI31c1-3 : entrée pret-pge (dossier sans année, couverture contrat), aucun n° en config', () => {
  const e = entreeDe('FCI', 'pret-pge');
  assert.deepEqual([e.lecteur, e.compte, e.couverture, e.familles], ['tableau-pret-ca', 'fci-ca-courant', 'contrat', [1]]);
  assert.equal(e.dossier, '212 - Contrats');
  assert.ok(new RegExp(e.motif).test('2021-05-04 - Avenant PGE CA avec tableau d\'amortissement - FCI.pdf'));
  assert.ok(!new RegExp(e.motif).test('2021-05-04 - Contrat PGE CA - FCI.pdf'));
  assert.ok(!/\d{5,}/.test(JSON.stringify(e)));
  assert.deepEqual(entreesDe('FCI').map((x) => x.id), ['factures', 'dat', 'epargne', 'titres', 'cessions', 'pret-pge', 'frais', 'ventes', 'achats', 'assureur', 'loyer', 'conventions', 'portefeuille']); // lot FCI-34-portefeuille-1 : + portefeuille (couverture arrete) ; lot FCI-31c-2a ; lot FCI-B2-3-3a-5 : + conventions : + notes de frais ; lot FCI-31d-1 : + ventes ; lot FCI-31e-1 : + assureur ; lot FCI-B2-3-4a : + cessions
  for (const x of entreesDe('FCI')) assert.ok(['mensuelle', 'annuelle', 'contrat', 'aucune', 'arrete'].includes(x.couverture));
  assert.equal(nomJeuDocuments('FCI', 'pret-pge'), 'documents-fci-pret-pge');
});

const serveur = (textes, fichiers) => {
  const faits = creerFaits(stockageMemoire());
  return { faits, d: { faits, lister: async () => ({ ok: true, fichiers }), telecharger: async (_, id) => ({ empreinte: sha(textes[id]) }), classement: async () => ({ ok: true }), maintenant: new Date('2026-12-21T00:00:00Z') } };
};
const envoi = (textes, fichiers) => ({ documents: fichiers.map((f) => ({ id: f.id, empreinte: sha(textes[f.id]), texte: textes[f.id] })) });

test('FCI31c1-4 : couverture contrat : année avec échéance couverte, année sans échéance sans trou, deux tableaux = en double', async () => {
  const textes = { a: tableau() }, fichiers = [{ id: 'a', nom: '2021-05-04 - Avenant PGE CA avec tableau d\'amortissement - FCI.pdf' }];
  for (const [an, couvre] of [[2025, true], [2024, true], [2026, false], [2023, false]]) {
    const s = serveur(textes, fichiers);
    const r = await rangerDocuments('at', an, envoi(textes, fichiers), s.d, 'FCI', 'pret-pge');
    assert.equal(r.ok, true); assert.equal(r.aProuver, 0); assert.equal(r.complet, true, `${an} complet`); assert.equal(r.trous, 0);
    const j = (await s.faits.jeuActif('documents-fci-pret-pge', an)).valeur;
    assert.equal(j.docs[0].couvre, couvre);
    const a = (await annuelsControles(an, 'FCI', s.faits)).find((x) => x.id === 'pret-pge');
    assert.equal(!!a.doc, couvre, `${an} : document de l'exercice seulement s'il a une échéance`);
    if (couvre) assert.equal(a.lecture.refFin, '4321');
  }
  const t2 = { a: tableau(), b: tableau().replace('Avenant', 'Avenant ') }, f2 = [...fichiers, { id: 'b', nom: '2021-06-04 - Avenant PGE CA avec tableau d\'amortissement - FCI.pdf' }];
  const s2 = serveur(t2, f2);
  const r2 = await rangerDocuments('at', 2025, envoi(t2, f2), s2.d, 'FCI', 'pret-pge');
  assert.equal(r2.aProuver, 2); assert.equal(r2.complet, false);
  // document illisible : à prouver, exercice incomplet
  const t3 = { a: tableau({ phrase: false }) }, s3 = serveur(t3, fichiers);
  assert.equal((await rangerDocuments('at', 2025, envoi(t3, fichiers), s3.d, 'FCI', 'pret-pge')).complet, false);
});

test('FCI31c1-5 : non-régression : jeux des entrées existantes inchangés (même clé)', async () => {
  const epargne = fs.readFileSync(new URL('./fci31b2-annuels.test.js', import.meta.url), 'utf8');
  assert.ok(epargne.includes('documents-fci-epargne'));
  // l'entrée « contrat » ne change pas le mode des entrées annuelles : un relevé annuel d'une autre année ne couvre pas
  assert.equal(entreeDe('FCI', 'dat').couverture, 'annuelle'); assert.equal(entreeDe('FCI', 'dat').dossier, undefined);
});

// ---------- dossier sans année : liste et téléchargement ----------
const graph = (parent, nom) => {
  const vus = [];
  const f = async (u) => {
    vus.push(decodeURIComponent(String(u)));
    if (/\/children/.test(u)) return new Response(JSON.stringify({ value: [{ name: nom, id: 'id1', file: {} }, { name: 'autre.pdf', id: 'id2', file: {} }] }), { status: 200 });
    if (/\$select=name,parentReference/.test(u)) return new Response(JSON.stringify({ name: nom, parentReference: { path: `/drive/root:/${parent}` } }), { status: 200 });
    return new Response(Buffer.from('pdf'), { status: 200 });
  };
  return { f, vus };
};

test('FCI31c1-6 : dossier de l\'entrée : une seule liste, chemin exact ; téléchargement limité à CE dossier', async () => {
  const e = entreeDe('FCI', 'pret-pge'), c = compteSuivi(e.compte);
  const dossier = `${c.racine}/${e.dossier}`, nom = '2021-05-04 - Avenant PGE CA avec tableau d\'amortissement - FCI.pdf';
  const avant = globalThis.fetch;
  try {
    let g = graph(dossier, nom); globalThis.fetch = g.f;
    const l = await listerDocuments('at', 2025, 'FCI', 'pret-pge');
    assert.deepEqual(l.fichiers.map((x) => x.nom), [nom]);
    assert.equal(g.vus.filter((u) => /children/.test(u)).length, 1);
    assert.ok(g.vus[0].includes(`${dossier}:/children`));
    assert.equal((await telechargerReleve('at', e.compte, 'id1', false, e.motif, e.dossier)).nom, nom);
    // sous-dossier, dossier des relevés ou autre dossier : refusés en mode dossier
    for (const p of [`${dossier}/2025`, `${c.racine}/${c.dossier}/2025`, `${c.racine}/${c.dossier}`, 'ailleurs/212 - Contrats']) {
      g = graph(p, nom); globalThis.fetch = g.f;
      await assert.rejects(telechargerReleve('at', e.compte, 'id1', false, e.motif, e.dossier), /hors des relevés/, p);
    }
    // sans dossier : le tableau rangé dans 212 n'est pas un relevé
    g = graph(dossier, nom); globalThis.fetch = g.f;
    await assert.rejects(telechargerReleve('at', e.compte, 'id1', false, e.motif), /hors des relevés/);
    // dossier de config invalide
    await assert.rejects(telechargerReleve('at', e.compte, 'id1', false, e.motif, '../x'), /dossier/);
    await assert.rejects(telechargerReleve('at', e.compte, 'id1', false, e.motif, '/x'), /dossier/);
  } finally { globalThis.fetch = avant; }
});

test('FCI31c1-7 : op=pdf passe le dossier de l\'entrée', () => {
  const src = fs.readFileSync(new URL('../api/compta.js', import.meta.url), 'utf8');
  assert.ok(src.includes("u.get('copie') === '1', dc ? dc.motif : null, propres, false, lien);") && src.includes('md.dossiersEntree(dc, anPdf)')); // lot achats-fci-dossiers-1 // lot FCI-31c-2a : dossier {an} ; lot onedrive-direct : lien
  const d = fs.readFileSync(new URL('../api/_compta_faits_documents.js', import.meta.url), 'utf8');
  assert.match(d, /telechargerReleve\(a, cfg\.compte, id, false, cfg\.motif, propres\)/); // lot FCI-31c-2a
});

// ---------- classement : famille 1 ----------
const L = (id, date, montant, libelle, compte = 'fci-ca-courant') => ({ id, compte, date, montant, libelle });
const E = (rang, date, capital, interets, commission) => ({ cle: `fait:e${rang}`, rang, date, capital, interets, commission, echeance: capital + interets });
const PRET = { id: 'pret-pge', lecteur: 'tableau-pret-ca', compte: 'fci-ca-courant', familles: [1], doc: 'doc:pret', lecture: { refFin: '4321', du: '2024-11-04', au: '2025-02-04',
  echeances: [E(1, '2024-11-04', 0, 500, 200), E(2, '2024-12-04', 0, 500, 200), E(3, '2025-01-04', 50000, 500, 100), E(4, '2025-02-04', 50000, 250, 50)] } }; // inventé
const ECH = (id, jj, mm, quoi, m, date = `2025-${mm}-${jj}`) => L(id, date, m, `${jj}.${mm} Ech Prêt ${REF} ${jj}/${mm}/25 ${quoi} | ¨`);
const JAN = [ECH('c', '04', '01', 'Capital', -50000), ECH('i', '04', '01', 'Intérêts', -500), ECH('g', '04', '01', 'Com Gar Eta', -100)]; // inventé
const juge = (lignes, annuels) => Object.fromEntries(jugerBanqueEntite({ an: 2025, lignes, cfg: CFG, annuels }).lignes.map((l) => [l.id, l]));

test('FCI31c1-8 : famille 1 : chaque composante d\'une échéance reliée au centime, preuve écrite', () => {
  const s = juge(JAN, [PRET]);
  for (const k of ['c', 'i', 'g']) { assert.equal(s[k].statut, 'reliee', k); assert.equal(s[k].raison, null); }
  assert.equal(s.c.preuve, 'fait:e3:capital doc:pret'); assert.equal(s.i.preuve, 'fait:e3:interets doc:pret'); assert.equal(s.g.preuve, 'fait:e3:commission doc:pret');
  // intérêts sans accent, date de valeur absente du libellé
  assert.equal(juge([L('x', '2025-01-04', -500, `Ech Pret ${REF} 04/01/25 Interets`)], [PRET]).x.statut, 'reliee'); // inventé
  // ligne datée 3 jours après l'échéance (week-end) : reliée ; 6 jours ou avant : à prouver
  assert.equal(juge([ECH('x', '04', '01', 'Capital', -50000, '2025-01-07')], [PRET]).x.statut, 'reliee'); // inventé
  assert.match(juge([ECH('x', '04', '01', 'Capital', -50000, '2025-01-10')], [PRET]).x.raison, /plus de 5 jours/); // inventé
  assert.match(juge([ECH('x', '04', '01', 'Capital', -50000, '2025-01-03')], [PRET]).x.raison, /plus de 5 jours/); // inventé
});

test('FCI31c1-9 : famille 1 : raisons fermées (montant, date, référence, illisible, doublon, signe, sans document)', () => {
  assert.match(juge([ECH('x', '04', '01', 'Capital', -50001)], [PRET]).x.raison, /montant différent du tableau/); // inventé
  assert.equal(juge([ECH('x', '04', '01', 'Capital', 50000)], [PRET]).x.statut, 'a-prouver'); // inventé : crédit (règle fci-pret = débits seulement)
  assert.match(juge([ECH('x', '05', '01', 'Capital', -50000)], [PRET]).x.raison, /aucune échéance du tableau à la date imprimée/); // inventé
  assert.match(juge([L('x', '2025-01-04', -50000, `04.01 Ech Prêt 99990000001111 04/01/25 Capital`)], [PRET]).x.raison, /référence imprimée différente/); // inventé
  assert.match(juge([L('x', '2025-01-04', -50000, '04.01 Ech Prêt Capital')], [PRET]).x.raison, /non imprimées/); // inventé
  const d = juge([...JAN, ECH('c2', '04', '01', 'Capital', -50000)], [PRET]); // inventé
  assert.match(d.c.raison, /plusieurs lignes/); assert.match(d.c2.raison, /plusieurs lignes/); assert.equal(d.i.statut, 'reliee');
  // deux échéances de même montant : reliées par la date seule
  const m = { ...PRET, lecture: { ...PRET.lecture, echeances: [E(3, '2025-01-04', 50000, 500, 100), E(4, '2025-02-04', 50000, 500, 100)] } }; // inventé
  const s = juge([ECH('a', '04', '01', 'Capital', -50000), ECH('b', '04', '02', 'Capital', -50000)], [m]); // inventé
  assert.equal(s.a.preuve, 'fait:e3:capital doc:pret'); assert.equal(s.b.preuve, 'fait:e4:capital doc:pret');
  assert.match(juge(JAN, [{ ...PRET, doc: null, lecture: null }]).c.raison, /aucun tableau d'amortissement lu et contrôlé/);
  assert.equal(juge(JAN, []).c.raison, RAISONS[1]);
});

test('FCI31c1-10 : sans_ligne : composantes > 0 des échéances de l\'exercice ; ligne de l\'exercice précédent cherchée aussi', () => {
  const j = jugerBanqueEntite({ an: 2025, lignes: JAN, cfg: CFG, annuels: [PRET] });
  assert.deepEqual(j.sansLigne.map((x) => [x.cle, x.raison]), [['fait:e4:capital', 'échéance du tableau sans ligne de banque reliée'], ['fait:e4:interets', 'échéance du tableau sans ligne de banque reliée'], ['fait:e4:commission', 'échéance du tableau sans ligne de banque reliée']]);
  assert.ok(j.sansLigne.every((x) => x.doc === 'doc:pret'));
  // échéance du 04/12/2024 payée le 04/12/2024 : hors exercice 2025, jamais « sans ligne » en 2025
  const dec = jugerBanqueEntite({ an: 2025, lignes: [L('z', '2024-12-04', -500, `04.12 Ech Prêt ${REF} 04/12/24 Intérêts`)], cfg: CFG, annuels: [PRET] }); // inventé
  assert.ok(!dec.sansLigne.some((x) => x.cle.startsWith('fait:e2')));
  assert.equal(dec.lignes.length, 0, 'statut écrit pour les lignes de l\'exercice seulement');
});

test('FCI31c1-11 : version du classement, autres familles inchangées', () => {
  assert.equal(VERSION_BANQUE_ENTITE, 'banque-entite-17'); // lot C2-2c7 : famille 6 ; lot FCI-31c-2b-1 : famille 7 ; lot FCI-31d-2 : famille 12
  const autres = [L('u', '2025-01-06', -1000, '06.01 Prlv URSSAF D\'ile De France')]; // inventé
  assert.equal(juge(autres, [PRET]).u.raison, raisonFamille(3, CFG, 2025));
  const k = jeuBanqueEntite('FCI', 2025, { lignes: JAN, releves: 'jeu:r', documents: { 'pret-pge': 'jeu:p' }, annuels: [PRET] }, new Date('2026-12-21T00:00:00Z'));
  assert.equal(k.jeu[1].compteurs.reliee, 3); assert.equal(k.jeu[1].compteurs.sans_ligne, 3);
});
