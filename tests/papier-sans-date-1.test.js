// Lot papier-sans-date-1 (29/12/2026) : une facture reconnue sans période, rangée dans le dossier d'une année et modifiée l'année suivante,
// n'était « à classer » dans aucune année. Sociétés et dossiers des réglages d'essai, fichiers inventés.
import test from 'node:test';
import assert from 'node:assert/strict';
import { nonReconnus, anneeDuDossier, anneeDossierDe } from '../api/_lmnp.js';
import * as G from '../api/_gestion.js';

const AN = 2026, MOT = { free: 'Free', navigo: 'Navigo', claude: 'Anthropic', openai: 'OpenAI' };
// groupes dont un dossier porte l'année sous une forme qu'anneeDuDossier ne lit pas, avec un document du mois reconnu par son nom
const CAS = Object.values(G.SOCIETES).flatMap((soc) => soc.groupes.flatMap((gr) => gr.dossiers.filter((d) => typeof d === 'function' && anneeDuDossier(d(AN)) === null)
  .map((dossier) => ({ soc, gr, dossier, doc: gr.docs.find((d) => d.freq === 'mois' && MOT[d.id] && !d.siDossier && !d.apres) })))).filter((c) => c.doc);

/** Fois où le fichier est « à classer » dans la société, par année vue ; la vue ne reçoit que les dossiers qu'elle lit, comme en vrai. */
function vues(soc, f, ans = [2025, 2026, 2027, 2028], decisions = {}) {
  const nfc = (s) => s.normalize('NFC');
  return ans.map((an) => {
    const chemins = [...new Set(soc.groupes.flatMap((g) => G.cheminsGroupe(g, an, true)))];
    const lus = new Map(chemins.map((c) => [c, { fichiers: nfc(f.dossier) === nfc(c) || nfc(f.dossier).startsWith(`${nfc(c)}/`) ? [f] : [] }]));
    return G.etatDepuisFichiers(soc, lus, an, '2027-02-05', decisions).groupes.reduce((n, g) => n + g.aClasser.length, 0);
  });
}
const fichier = (c, plus = {}) => ({ id: 'f1', nom: `${MOT[c.doc.id]} ${c.soc.id.toUpperCase()} - facture.pdf`, lien: 'l', dossier: c.dossier(AN), modifie: '2027-01-04T09:00:00Z', ...plus });

test('PSD-1 : modifiée en novembre 2026 ou en janvier 2027, la facture est à classer en 2026, une seule fois', () => {
  assert.ok(CAS.length, 'un dossier de frais par année dans les réglages');
  for (const c of CAS) for (const modifie of ['2026-11-16T09:00:00Z', '2027-01-04T09:00:00Z', undefined]) assert.deepEqual(vues(c.soc, fichier(c, { modifie })), [0, 1, 0, 0], `${c.gr.id} ${modifie}`);
});

test('PSD-2 : une date d’envoi ou une année citée dans le nom ne la fait pas disparaître', () => {
  for (const c of CAS) for (const fin of ['- envoyée le 04-01-2027', '2025']) {
    const nom = `${MOT[c.doc.id]} ${c.soc.id.toUpperCase()} ${fin}.pdf`;
    if (c.doc.mots.test(nom)) assert.deepEqual(vues(c.soc, fichier(c, { nom })), [0, 1, 0, 0], nom);
  }
});

test('PSD-3 : sous-dossier et accents décomposés reconnus ; dossier voisin au nom plus long jamais pris pour lui', () => {
  for (const c of CAS) {
    assert.deepEqual(vues(c.soc, fichier(c, { dossier: `${c.dossier(AN)}/Téléphone` })), [0, 1, 0, 0]);
    assert.deepEqual(vues(c.soc, fichier(c, { dossier: `${c.dossier(AN)}/Téléphone`.normalize('NFD') })), [0, 1, 0, 0]);
    assert.equal(anneeDossierDe(c.soc)(`${c.dossier(AN)} bis`), null);
    assert.equal(anneeDossierDe(c.soc)(`${c.dossier(AN)}/Téléphone`), 2026);
  }
});

test('PSD-4 : dossier de l’année suivante lu par la vue 2026 : l’année écrite dans le chemin, jamais deux fois', () => {
  for (const c of CAS) assert.deepEqual(vues(c.soc, fichier(c, { dossier: c.dossier(2027), modifie: '2026-12-20T09:00:00Z' })), [0, 0, 1, 0]);
});

test('PSD-5 : rien ne change : période lue, décision de rangement, fichier inconnu, dossier sans année', () => {
  for (const c of CAS) {
    assert.deepEqual(vues(c.soc, fichier(c, { nom: `${MOT[c.doc.id]} ${c.soc.id.toUpperCase()} 15-11-2026.pdf` })), [0, 0, 0, 0], 'période lue');
    assert.deepEqual(vues(c.soc, fichier(c), undefined, { 'fic|f1': 'ignore' }), [0, 0, 0, 0], 'décision');
    assert.deepEqual(vues(c.soc, fichier(c, { nom: 'zzqx.pdf' })), [0, 0, 0, 0], 'inconnu');
    const fixe = c.soc.groupes.flatMap((g) => g.dossiers).find((d) => typeof d === 'string' && anneeDuDossier(d) === null);
    if (fixe) assert.equal(anneeDossierDe(c.soc)(fixe), null, 'dossier sans année');
    assert.equal(anneeDossierDe(c.soc)(''), null); assert.equal(anneeDossierDe(c.soc)(undefined), null);
  }
});

test('PSD-6 : un dossier déjà compris (« Revenus 2026 »), lu par deux groupes, garde la règle d’avant ; sans l’option, nonReconnus est inchangé', () => {
  const vus = Object.values(G.SOCIETES).flatMap((soc) => soc.groupes.flatMap((g) => g.dossiers.filter((d) => typeof d === 'function' && anneeDuDossier(d(AN)) !== null).map((d) => anneeDossierDe(soc)(d(AN)))));
  assert.ok(vus.length && vus.every((x) => x === null));
  const doc = { id: 'x', nom: 'X', freq: 'mois', mots: /zorglub/i }, f = { id: 'f', nom: 'zorglub facture.pdf', dossier: 'A/FRAIS 2026', modifie: '2027-01-04T09:00:00Z' };
  assert.deepEqual([2026, 2027].map((an) => nonReconnus([doc], [f], an, {}, { anneesCloses: {} }).length), [0, 1]);
  assert.deepEqual([2026, 2027].map((an) => nonReconnus([doc], [f], an, {}, { anneesCloses: {}, anneeDossier: () => 2026 }).length), [1, 0]);
});

test('PSD-7 : une plage d’années fixe dans le chemin n’est jamais prise pour l’année du dossier', () => {
  const soc = { groupes: [{ dossiers: [(/** @type {number} */ an) => `A/Suivi 2021-2026/FRAIS ${an}`, (/** @type {number} */ an) => `A/Reçus ${an + 1}`, 'A/Banque 2026'], docs: [] }] }, de = anneeDossierDe(soc);
  assert.deepEqual(['A/Suivi 2021-2026/FRAIS 2022', 'A/Suivi 2021-2026/FRAIS 2026', 'A/Suivi 2021-2026/FRAIS 2030/x', 'A/Suivi 2021-2026', 'A/Reçus 2027', 'A/Banque 2026'].map(de), [2022, 2026, 2030, null, 2027, null]);
});
