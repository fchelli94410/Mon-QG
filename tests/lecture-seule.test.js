// 04/12 (accord de Franck) : la session robot « lecture seule » lit les écrans mais ne modifie rien et ne voit ni clés ni coffre.
import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

process.env.ROBOT_LECTURE = 'x'.repeat(40);
process.env.APP_PASSWORD = 'mot-de-passe-de-test';
process.env.NOTION_TOKEN = 'jeton-de-test';
const { guard, lectureSeule, checkRobot } = await import('../api/_lib.js');
const cookie = 'qg_lecture=' + crypto.createHmac('sha256', process.env.ROBOT_LECTURE).update('mon-qg-lecture-v1').digest('hex');
const rep = () => { const r = { statusCode: 0, headers: {}, setHeader(k, v) { this.headers[k] = v; }, end(b) { this.body = b; } }; return r; };

test('lecture seule : GET permis, écriture refusée, ops sensibles refusées, faux cookie refusé', () => {
  assert.ok(checkRobot('x'.repeat(40)));
  assert.ok(!checkRobot('y'.repeat(40)));
  assert.ok(lectureSeule({ headers: { cookie } }));
  assert.equal(guard({ method: 'GET', url: '/api/home?op=lmnp&an=2025', headers: { cookie } }, rep()), true);
  for (const [method, url] of [['POST', '/api/home?op=coeur'], ['PATCH', '/api/journal'], ['GET', '/api/home?op=siri-cle'], ['GET', '/api/home?op=lmnp-coffre'], ['GET', '/api/home?op=lmnp-identifiants']]) {
    const r = rep();
    assert.equal(guard({ method, url, headers: { cookie } }, r), false, method + ' ' + url);
    assert.equal(r.statusCode, 403);
  }
  const r = rep();
  assert.equal(guard({ method: 'GET', url: '/api/home?op=lmnp', headers: { cookie: 'qg_lecture=faux' } }, r), false);
  assert.equal(r.statusCode, 401);
});

test('lecture seule : sans secret ou secret trop court, rien ne passe', () => {
  const avant = process.env.ROBOT_LECTURE;
  process.env.ROBOT_LECTURE = 'court';
  assert.ok(!lectureSeule({ headers: { cookie } }));
  assert.ok(!checkRobot('court'));
  process.env.ROBOT_LECTURE = avant;
});

test('COL14 (relecture du 06/12) : la session lecture seule ne lit pas le tableau des sites (identifiants), même en GET', () => {
  for (const url of ['/api/home?op=sites', '/api/home?op=sites&vue=word', '/api/home?op=sites&vue=chercher']) {
    const r = rep();
    assert.equal(guard({ method: 'GET', url, headers: { cookie } }, r), false, url);
    assert.equal(r.statusCode, 403);
  }
});
