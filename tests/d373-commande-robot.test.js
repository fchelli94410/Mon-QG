// D373 (16/12/2026, coordinateur : aligner la demande de l'appli sur la commande du robot D289) : chaque demande de lecture en
// ligne porte la commande exacte du robot du PC (node pc/factures.mjs --seul=<site> --operations=<numéro>,<depuis>), construite
// depuis config/comptes.json (site + numero) ; sinon ce qui manque, jamais un numéro deviné. Noms et numéros fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { aLireEnLigne, commandeRobot } = await import('../api/_compta_lecture_en_ligne.js');

const REG = [
  { id: 'x', site: 'bred', numero: '0012345678', lien: { pointage: ['BANQX'] } },
  { id: 'y', site: 'bred', numero: null, lien: { pointage: ['BANQY'] } },
  { id: 'z', site: 'autresite', numero: '99999999', lien: { pointage: ['BANQZ'] } },
];

test('BLOQUANT D373 : compte avec site lu en ligne et numéro → commande exacte du robot, depuis le lendemain du dernier relevé', () => {
  const out = aLireEnLigne({ bien: 'Bien A', tousBiens: ['Bien A'], biensCompte: [[/^BANQX/, /bien a/]], auj: '2031-12-16', attendus: [{ date: '2031-11', libelle: 'Plateforme' }], releves: [{ compte: 'BANQX', au: '2031-12-01' }], registre: REG });
  assert.equal(out[0].commande, 'node pc/factures.mjs --seul=bred --operations="0012345678,2031-12-02"');
  assert.equal(out[0].manque, null);
});

test('BLOQUANT D373 : sans numéro = nom du compte (le robot le traduit) ; site sans lecture en ligne, compte absent du registre → pas de commande, le manque est dit', () => {
  assert.equal(commandeRobot('BANQY', '2031-12-02', REG).commande, 'node pc/factures.mjs --seul=bred --operations="BANQY,2031-12-02"');
  assert.match(String(commandeRobot('BANQZ', '2031-12-02', REG).manque), /pas encore écrite/);
  assert.match(String(commandeRobot('BANQW', '2031-12-02', REG).manque), /site du compte absent/);
  assert.equal(commandeRobot('BANQ;X', '2031-12-02', [{ site: 'bred', lien: { pointage: ['BANQ;X'] } }]).commande, null);
});
