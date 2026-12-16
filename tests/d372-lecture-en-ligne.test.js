// D372 (16/12/2026, Franck 20 h 41 ; coordinateur : jamais « attend le relevé du mois suivant ») : un versement ou un paiement
// attendu après le dernier relevé lu des comptes du bien = lecture en ligne demandée au robot du PC (lecture seule), depuis le
// lendemain du dernier relevé jusqu'à aujourd'hui. Rien si un relevé lu couvre déjà l'attente. Noms fictifs.
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.ONEDRIVE_ALTEDIS = '/nexistepas';
const { aLireEnLigne, attenduJusquAu } = await import('../api/_compta_lecture_en_ligne.js');
const { fraicheur } = await import('../api/_compta_fraicheur.js');

const BC = [[/^BANQX/, /bien a/], [/^BANQY/, /bien a|bien b/], [/^BANQZ/, /bien b/]];
const R = (compte, au) => ({ compte, au, nom: `${compte} ${au}.pdf` });
const base = { bien: 'Bien A', tousBiens: ['Bien A', 'Bien B'], biensCompte: BC, auj: '2031-12-16' };

test('BLOQUANT D372 : versement de novembre attendu jusqu\'au 10/12, relevés lus au 01/12 → lecture en ligne demandée depuis le 02/12', () => {
  assert.equal(attenduJusquAu('2031-11'), '2031-12-10');
  const out = aLireEnLigne({ ...base, attendus: [{ date: '2031-11', libelle: 'Plateforme novembre' }], releves: [R('BANQX', '2031-12-01'), R('BANQY', '2031-11-30'), R('BANQZ', '2031-12-15')] });
  assert.deepEqual(out.map((x) => [x.compte, x.luJusquAu, x.depuis, x.jusqua]), [['BANQX', '2031-12-01', '2031-12-02', '2031-12-16'], ['BANQY', '2031-11-30', '2031-12-01', '2031-12-16']]);
  assert.match(out[0].pour[0], /Plateforme novembre/);
});

test('BLOQUANT D372 : compte du bien déjà lu au-delà de l\'attente → rien pour lui ; l\'autre compte, lu moins loin, demandé (relecture)', () => {
  assert.deepEqual(aLireEnLigne({ ...base, attendus: [{ date: '2031-11', libelle: 'x' }], releves: [R('BANQX', '2031-12-11'), R('BANQY', '2031-11-30')] }).map((x) => x.compte), ['BANQY']);
  assert.deepEqual(aLireEnLigne({ ...base, attendus: [{ date: '2031-11-02', libelle: 'x' }], releves: [R('BANQX', '2031-12-01')] }), []);
});

test('relecture D372 : compte d\'un autre bien, relevé partiel (couvre), date illisible → ignorés', () => {
  assert.deepEqual(aLireEnLigne({ ...base, attendus: [{ date: '2031-11' }], releves: [R('BANQZ', '2031-11-30')] }), []);
  assert.deepEqual(aLireEnLigne({ ...base, attendus: [{ date: '2031-11' }], releves: [{ ...R('BANQX', '2031-11-30'), couvre: true }] }), []);
  assert.deepEqual(aLireEnLigne({ ...base, attendus: [{ date: 'novembre' }], releves: [R('BANQX', '2031-11-30')] }), []);
});

test('BLOQUANT D372 : l\'écran « À jour au » ne demande plus de déposer le relevé suivant', () => {
  const f = fraicheur({ pointage: { maj: '2031-12-16T00:00:00Z', releves: [R('BANQX', '2031-10-01')] }, runs: {}, regles: { robots: [] }, maintenant: Date.parse('2031-12-16T12:00:00Z') });
  const l = f.groupes.flatMap((g) => g.lignes).find((x) => x.nom === 'BANQX');
  assert.match(l.action, /robot du PC lit les opérations en ligne, en lecture seule/);
  assert.doesNotMatch(l.action, /dépose/);
});
