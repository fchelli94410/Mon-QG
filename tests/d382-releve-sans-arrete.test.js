// D382 (16/12/2026) : Saint-Maurice n'avait aucune lecture en ligne demandée pour les versements Booking de novembre, alors que le
// dernier relevé BRED lu (« 2026-12-01 - Releve BRED compte … n13.pdf », opérations du 03/11 au 17/11, sans date d'arrêté lue) était
// pris comme lu jusqu'au 31/12 (fin de son « mois » 2026-12). Règle : sans date d'arrêté lue, un relevé ne vaut pas au-delà de la date
// de son nom (jour d'émission) ; sans date dans le nom, fin de son mois comme avant. Noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { aLireEnLigne } = await import('../api/_compta_lecture_en_ligne.js');

const base = { bien: 'Bien A', tousBiens: ['Bien A'], biensCompte: [[/^BANQX/, /bien a/]], auj: '2031-12-16', attendus: [{ date: '2031-11', libelle: 'Plateforme novembre' }] };

test('BLOQUANT D382 : relevé sans arrêté lu, daté du 01/12 dans son nom, « mois » 2031-12 → lu jusqu’au 01/12, lecture en ligne depuis le 02/12', () => {
  const out = aLireEnLigne({ ...base, releves: [{ compte: 'BANQX', nom: '2031-12-01 - Releve BANQX n13.pdf', mois: '2031-12' }] });
  assert.deepEqual(out.map((x) => [x.compte, x.luJusquAu, x.depuis]), [['BANQX', '2031-12-01', '2031-12-02']]);
});

test('BLOQUANT D382 : date d’arrêté lue (au) prioritaire ; nom sans date → fin du mois comme avant', () => {
  assert.deepEqual(aLireEnLigne({ ...base, releves: [{ compte: 'BANQX', nom: '2031-12-01 - Releve.pdf', mois: '2031-12', au: '2031-12-12' }] }), []);
  assert.deepEqual(aLireEnLigne({ ...base, releves: [{ compte: 'BANQX', nom: 'Releve BANQX.pdf', mois: '2031-12' }] }), []);
});

test('relecture D382 : nom daté après la fin du mois → fin du mois ; ni « au » ni « mois » → relevé ignoré comme avant', () => {
  assert.deepEqual(aLireEnLigne({ ...base, releves: [{ compte: 'BANQX', nom: '2032-01-05 - Releve.pdf', mois: '2031-11' }] }).map((x) => x.luJusquAu), ['2031-11-30']);
  assert.deepEqual(aLireEnLigne({ ...base, releves: [{ compte: 'BANQX', nom: '2031-12-01 - Releve.pdf' }] }), []);
});
