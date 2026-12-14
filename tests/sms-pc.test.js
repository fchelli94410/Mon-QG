// 14/12/2026 (décision de Franck) : code SMS lu sur le PC dans les notifications de Lien avec Windows (pc/sms-pc.mjs).
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileTimeVersMs, texteNotification, codeDans, codeRecent, attendreCodeSms } from '../pc/sms-pc.mjs';
import { validerConfig } from '../pc/sites.mjs';
import fs from 'node:fs';

const toast = (exp, corps) => `<toast><visual><binding template="ToastGeneric"><text>${exp}</text><text>${corps}</text></binding></visual></toast>`;
const BK = /booking/i;

test('heure Windows (FILETIME) convertie en heure normale', () => {
  assert.equal(fileTimeVersMs(116444736000000000n), 0);
  assert.equal(new Date(fileTimeVersMs(133523438246040786n)).getUTCFullYear(), 2024);
});

test('texte d’une notification : balises <text> et entités', () => {
  assert.equal(texteNotification(toast('Booking.com', 'Votre code : 123456 &amp; merci')), 'Booking.com\nVotre code : 123456 & merci');
  assert.equal(texteNotification(Buffer.from(toast('A', 'B'))), 'A\nB');
});

test('code trouvé seulement si le SMS nomme le site', () => {
  assert.equal(codeDans('Booking.com : votre code de vérification est 482913', BK), '482913');
  assert.equal(codeDans('482913 is your Booking.com verification code', BK), '482913');
  assert.equal(codeDans('Airbnb : votre code est 482913', BK), null);
  assert.equal(codeDans('Booking : RDV 1230, chambre 4521', BK), null, 'plusieurs nombres sans « code » : on ne devine pas');
  assert.equal(codeDans('Booking.com PIN 7781', BK), '7781');
  assert.equal(codeDans('38015\nVotre code de sécurité Airbnb est 482913', /\bairbnb\b/i), '482913', 'expéditeur numéro court ignoré');
  const red = new RegExp(JSON.parse(fs.readFileSync(new URL('../pc/sites-factures.json', import.meta.url))).sites.find((x) => x.id === 'redsfr').sms, 'i');
  assert.equal(codeDans('Banque\nYour verification code is 123456. Required for Credit login', red), null, '« red » dans « credit » ne compte pas');
  assert.equal(codeDans('SFR\nRED by SFR : votre code est 551177', red), '551177');
});

test('le code le plus récent arrivé après la demande, seulement de Lien avec Windows', () => {
  const n = [
    { appli: 'Microsoft.YourPhone_8wekyb3d8bbwe!App', arrivee: 1000, payload: toast('Booking', 'code 111111') },
    { appli: 'Microsoft.YourPhone_8wekyb3d8bbwe!App', arrivee: 3000, payload: toast('Booking', 'code 222222') },
    { appli: 'Autre.Appli!App', arrivee: 4000, payload: toast('Booking', 'code 333333') }
  ];
  assert.equal(codeRecent(n, BK, 2000), '222222');
  assert.equal(codeRecent(n, BK, 5000), null);
});

test('attente : code rendu dès qu’il arrive, null après le délai', async () => {
  let tour = 0;
  const lire = async () => (++tour < 2 ? [] : [{ appli: 'Microsoft.YourPhone!App', arrivee: Date.now(), payload: toast('Booking', 'code 654321') }]);
  assert.equal(await attendreCodeSms(BK, { lire, pause: 5, attente: 1000 }), '654321');
  assert.equal(await attendreCodeSms(BK, { lire: async () => [], pause: 5, attente: 20 }), null);
});

test('config : sms permis pour Booking, Airbnb, RED, jamais pour une banque', () => {
  const conf = JSON.parse(fs.readFileSync(new URL('../pc/sites-factures.json', import.meta.url)));
  assert.deepEqual(validerConfig(conf), []);
  for (const id of ['booking', 'airbnb', 'redsfr']) assert.ok(conf.sites.find((s) => s.id === id).sms, id);
  const banque = { sites: [{ id: 'x', n: 99, nom: 'X', type: 'banque', connexion: 'https://x.fr/', source: 's', sms: 'x' }] };
  assert.ok(validerConfig(banque).some((p) => /sms/.test(p)));
});

test('le robot ne journalise jamais le code SMS', () => {
  const src = fs.readFileSync(new URL('../pc/factures.mjs', import.meta.url), 'utf8');
  const bloc = src.slice(src.indexOf('async function codeParSmsPc'), src.indexOf('// Renvoie { resultat, mode }'));
  assert.ok(bloc.includes('attendreCodeSms'));
  assert.ok(!/log\([^)]*code\b/.test(bloc) && !/mode:[^}]*\$\{code\}/.test(bloc));
});
