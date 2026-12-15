// D209 : rangement des PDF de banque pris par le robot du PC : le site décide, jamais un mot du texte
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { rangementBanque, memeTexte } from '../pc/ranger-banques.mjs';
import { validerConfig } from '../pc/sites.mjs';

const CONF = JSON.parse(fs.readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8'));
const r = (n) => rangementBanque(n, CONF.sites);

test('D209 : N26 : dossier N26 de l’année, dernier jour du mois, même nom que les relevés déjà rangés', () => {
  const x = r('n26 - releve 2026-02 - statement-2026-02.pdf');
  assert.equal(x.nom, '2026-02-28 - Releve N26 compte 7040.pdf'); assert.match(x.dossier, /Banques\/N26\/2026$/); assert.equal(x.mensuel, true);
});
test('D209 : Crédit Agricole : date écrite par la banque, compte en clair, titre gardé', () => {
  const nom = (n) => r(n).nom;
  assert.equal(nom('cragrperso - 2026-02-10 Relevé n°002 du 09-02-2026 - CCHQ 12345678901 M. DUPONT PAUL (251852101).pdf'), '2026-02-09 - CA Compte courant - Releve n002 - Perso.pdf');
  assert.equal(nom('cragrperso - 2026-12-10 Relevé nº012 du 09-12-2026 - CCHQ 12345678901 M. DUPONT PAUL (2755).pdf'), '2026-12-09 - CA Compte courant - Releve n012 - Perso.pdf');
  assert.equal(nom('cragrperso - 2026-01-29 E-Relevés comptes TITRES (31-12-2025) - TITR 12345679671 M. DUPONT PAUL (2497).pdf'), '2025-12-31 - CA Compte-titres - E-Releves comptes TITRES - Perso.pdf');
  assert.match(r('cragrperso - 2026-01-29 E-Relevés comptes TITRES (31-12-2025) - TITR 12345679671 M. DUPONT PAUL (2497).pdf').dossier, /Crédit Agricole\/2025$/);
  assert.equal(nom('cragrperso - 2026-03-21 E-IFU - 2025(31-12-2025) (2549).pdf'), '2025-12-31 - CA - E-IFU - 2025 - Perso.pdf');
  assert.equal(nom('cragrperso - 2026-03-03 E-Credit Habitat interets payes en 2025 (2025) (2532).pdf'), '2026-03-03 - CA - E-Credit Habitat interets payes en 2025 (2025) - Perso.pdf');
  assert.equal(nom('cragr - 2026-03-03 Titre XYZ 12345678901 SARL X (1).pdf'), '2026-03-03 - CA - Titre XYZ 12345678901 SARL X - FCI.pdf', 'forme inconnue : titre gardé tel quel');
});
test('D209 : BRED et Société Générale : dossier de la banque, titre et date écrits par la banque', () => {
  const b = r('bred - 2026-04-02 IFU 2025 - Ma déclaration (1).pdf'), s = r('sg - 2026-02-20 Imprimé Fiscal Unique 2025 - Edité le 20-02-2026 - Documents transverses (1).pdf');
  assert.match(b.dossier, /Banques\/BRED\/2026$/); assert.match(b.nom, /^2026-04-02 - BRED - IFU 2025/);
  assert.match(s.dossier, /Banques\/Société Générale\/2026$/); assert.match(s.nom, /^2026-02-20 - SG - Imprime Fiscal Unique 2025/);
});
test('D209 : autre fichier, autre site ou date absente : rien', () => {
  for (const n of ['orange - facture.pdf', 'facture.pdf', 'n26 - autre chose.pdf', 'cragrperso - sans date.pdf']) assert.equal(r(n), null, n);
  assert.deepEqual(validerConfig(CONF), []);
});
test('D209 : même texte = même document, seulement si le texte est assez long', () => {
  const t = 'Relevé de compte '.repeat(40);
  assert.equal(memeTexte(t, t.replace(/ /g, '\n')), true); assert.equal(memeTexte(t, 'X' + t), false); assert.equal(memeTexte('avis', 'avis'), false); assert.equal(memeTexte('', ''), false);
});

test('D217 : rapports Airbnb et Abritel : année et mois lus dans le nom du fichier, jamais devinés', () => {
  const sites = [{ id: 'airbnb', rangement: { dossier: 'LMNP{AA}', motif: 'rapport (?<mois>\\p{L}+) (?<an>20\\d{2})', nom: '{AAAA}-{MM} - Airbnb' } }, { id: 'abritel', rangement: { dossier: 'Abritel', motif: 'regulatory-report-(?<an>20\\d{2})', nom: '{AAAA} - Abritel' } }];
  const r = rangementBanque('airbnb - rapport février 2026 - 02_01_2026.pdf', sites);
  assert.deepEqual([r.dossier, r.nom, r.an], ['LMNP26', '2026-02 - Airbnb.pdf', 2026]);
  assert.equal(rangementBanque('abritel - regulatory-report-2025.pdf', sites).nom, '2025 - Abritel.pdf');
  assert.equal(rangementBanque('airbnb - rapport annuel 2026.pdf', sites), null, 'mois inconnu : rien');
  assert.equal(rangementBanque('abritel - facture.pdf', sites), null);
});
