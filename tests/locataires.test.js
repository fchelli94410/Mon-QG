// SEC2 (lot 3, 05/12/2026 ; spécifications techniques ST5, cas CP36) : rien sur les locataires (pièce d'identité, avis d'impôt,
// dossier de location, bulletins de salaire, garant) n'est envoyé à une IA. Le fichier est reconnu par son nom ou son dossier ;
// il n'est ni téléchargé pour l'IA ni lu : la lecture rend une erreur « fichier de locataire » sans appel.
import test from 'node:test';
import assert from 'node:assert/strict';
import { estLocataire } from '../api/_locataires.js';
import { lireContenu } from '../api/_pj.js';
import { lireUneFiche } from '../api/_pieces.js';

const LMNP = '01 - Immobilier/11.LMNP/111-Le Havre - Raspail';

test('reconnus : pièce d’identité, passeport, avis d’impôt dans un bien, dossier de location, garant, bulletins de salaire', () => {
  for (const [dossier, nom] of [[LMNP, 'CNI locataire.pdf'], [LMNP, 'Passeport M. Dupont.jpg'], [LMNP, 'Avis d’imposition 2025.pdf'], [`${LMNP}/Locataires`, 'scan.pdf'],
    [LMNP, 'Dossier de location Martin.pdf'], [LMNP, 'Acte de caution garant.pdf'], [LMNP, 'Bulletins de salaire.pdf'], [LMNP, 'Titre de séjour.png'], [LMNP, 'Attestation Visale.pdf']]) {
    assert.equal(estLocataire({ dossier, nom }), true, `${dossier}/${nom}`);
  }
});

test('pas reconnus : les papiers de Franck (son avis d’impôt rangé dans ses impôts), factures, bail, quittances', () => {
  assert.equal(estLocataire({ dossier: '03 - Finances personnelles/31 - Impôts/Revenus 2025', nom: 'Avis d’imposition 2026.pdf' }), false);
  for (const nom of ['2026-03 - Facture OHM - Arles.pdf', 'Bail en cours.pdf', 'Quittance mars.pdf', 'Taxe foncière 2026.pdf']) assert.equal(estLocataire({ dossier: LMNP, nom }), false, nom);
});

test('CP36 : la lecture refuse un fichier de locataire avant tout appel (ni texte, ni OCR, ni IA)', async () => {
  const r = await lireContenu('application/pdf', Buffer.from('%PDF-1.4 faux'), { nom: 'CNI locataire.pdf', dossier: LMNP });
  assert.match(r.erreur, /locataire/);
  let lu = 0, ia = 0;
  const fiche = await lireUneFiche({ id: 'x1', nom: 'Passeport locataire.pdf', dossier: LMNP }, { lire: async () => { lu++; return { texte: 'x'.repeat(100) }; }, ia: async () => { ia++; return null; } });
  assert.equal(lu + ia, 0);
  assert.match(fiche.erreur, /^quarantaine : fichier de locataire/);
});
