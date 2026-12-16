// D194 (15/12/2026) : un « Virement … » dont le sens ne se lit pas au libellé (sortant mais écrit « Virement Ag … ») :
// le sens est celui qui fait tomber juste LES DEUX totaux du relevé (débits et crédits) ; une seule solution, sinon erreur.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lireReleveCA } from '../api/_releves.js';

const releve = (lignes, total, ancien, nouveau) => [
  'Date d\'arrêté : 30 Avril 2031',
  `Ancien solde créditeur au 31.03.2031 ${ancien}`,
  ...lignes,
  `Total des opérations ${total}`,
  `Nouveau solde créditeur au 30.04.2031 ${nouveau}`,
].join('\n');

test('D194 : virement sortant écrit « Virement Ag » : sens trouvé par les deux totaux du relevé', () => {
  const t = releve([
    '01.04 02.04 Prlv Commission de mouvement', '31,66 ¨',
    '10.04 11.04 Prlv Tenue de compte', '69,00 ¨',
    '10.04 10.04 Virement Ag Mr Exemple Personne', 'Loyer', '249,00 ¨',
    '25.04 25.04 Virement Societe Exemple', 'Remboursement', '350,00 ¨',
  ], '349,66 350,00', '1 000,00', '1 000,34');
  const x = lireReleveCA(t, { an: 2031 });
  assert.deepEqual(x.erreurs, []);
  assert.equal(x.operations.length, 4);
  const v = x.operations.find((o) => /Personne/.test(o.libelle));
  assert.equal(v.sens, 'debit');
  assert.equal(v.montant, 249);
  assert.equal(x.operations.find((o) => /Societe/.test(o.libelle)).sens, 'credit');
});

test('D194 : deux virements de même montant, sens impossibles à départager : erreur, rien de deviné', () => {
  const t = releve([
    '05.04 05.04 Virement Ag A', '100,00 ¨',
    '06.04 06.04 Virement Ag B', '100,00 ¨',
  ], '100,00 100,00', '500,00', '500,00');
  const x = lireReleveCA(t, { an: 2031 });
  assert.equal(x.operations.length, 0);
  assert.match(x.erreurs[0], /sens/);
});

test('D194 : un relevé déjà juste au libellé ne change pas', () => {
  const t = releve(['05.04 05.04 Prlv Abonnement', '10,00 ¨', '06.04 06.04 Virement Client', '50,00 ¨'], '10,00 50,00', '100,00', '140,00');
  const x = lireReleveCA(t, { an: 2031 });
  assert.deepEqual(x.operations.map((o) => o.sens), ['debit', 'credit']);
});

test('D194 : les 6 relevés réels de Chelsy de janvier à juin 2025 tombent juste, le loyer « Virement Ag » lu en débit', async () => {
  const attendus = { '01': [20693.99, 7000], '02': [249.99, 194.1], '03': [17249.99, 20000], '04': [350.65, 350], '05': [1102.99, 187.72], '06': [249.99, 0] };
  for (const [m, [deb, cre]] of Object.entries(attendus)) {
    const r = lireReleveCA(readFileSync(new URL(`./donnees/releves-chelsy-2025/2025-${m}.txt`, import.meta.url), 'utf8'), { an: 2025 });
    assert.deepEqual(r.erreurs, [], `relevé ${m}`);
    const somme = (s) => Math.round(r.operations.filter((o) => o.sens === s).reduce((t, o) => t + o.montant * 100, 0)) / 100;
    assert.equal(somme('debit'), deb, `débits ${m}`);
    assert.equal(somme('credit'), cre, `crédits ${m}`);
    assert.ok(r.operations.filter((o) => /^Virement Ag /.test(o.libelle)).every((o) => o.sens === 'debit'), `loyer ${m}`);
  }
});

test('D194 (relecture) : un virement au sens écrit (« Virement Web ») n\'est jamais retourné pour compenser une autre erreur', () => {
  const t = releve(['02.04 02.04 Prlv Assurance 50,00 ¨', '03.04 03.04 Remboursement Assurance 50,00 ¨', '04.04 04.04 Virement Web Loyer 50,00 ¨', '05.04 05.04 Virement De Client 300,00 ¨'], '100,00 350,00', '1 000,00', '1 250,00');
  const r = lireReleveCA(t, { an: 2031 });
  assert.equal(r.operations.length, 0);
  assert.ok(r.erreurs.length);
});

test('D194 (relecture) : l\'opération dont le sens vient des totaux est marquée', () => {
  const r = lireReleveCA(readFileSync(new URL('./donnees/releves-chelsy-2025/2025-02.txt', import.meta.url), 'utf8'), { an: 2025 });
  assert.ok(r.operations.find((o) => /^Virement Ag /.test(o.libelle)).sensParTotaux);
  assert.ok(!r.operations.find((o) => /^Prlv/.test(o.libelle)).sensParTotaux);
});

test('D199 : relevés FCI réels de juin et juillet 2025 (« Annul. Vir Inst » = crédit ; montant seul sur sa ligne = une lecture)', () => {
  const attendus = { '06': [18465.16, 22923.15], '07': [14581.01, 12311.35] };
  for (const [m, [deb, cre]] of Object.entries(attendus)) {
    const r = lireReleveCA(readFileSync(new URL(`./donnees/releves-fci-2025/2025-${m}.txt`, import.meta.url), 'utf8'), { an: 2025 });
    assert.deepEqual(r.erreurs, [], `relevé ${m}`);
    const somme = (s) => Math.round(r.operations.filter((o) => o.sens === s).reduce((t, o) => t + o.montant * 100, 0)) / 100;
    assert.equal(somme('debit'), deb); assert.equal(somme('credit'), cre);
  }
  const juin = lireReleveCA(readFileSync(new URL('./donnees/releves-fci-2025/2025-06.txt', import.meta.url), 'utf8'), { an: 2025 });
  assert.ok(juin.operations.some((o) => /^Virement Altedis/.test(o.libelle) && o.montant === 5400 && o.sens === 'credit'));
  assert.equal(juin.operations.filter((o) => /Revenu/.test(o.libelle)).map((o) => o.montant).join(' '), '108.47 506.21 108.47');
  const juil = lireReleveCA(readFileSync(new URL('./donnees/releves-fci-2025/2025-07.txt', import.meta.url), 'utf8'), { an: 2025 });
  assert.ok(juil.operations.filter((o) => /^Annul\. /.test(o.libelle)).every((o) => o.sens === 'credit'));
});
