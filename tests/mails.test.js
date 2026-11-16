// Mails (10/11) : rangement de nuit, limite des 25, liste « À lire », apprentissage par le drapeau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { creerMonde, installer, JOURNAL, LISTE, RELANCES } from './faux.js';

process.env.NOTION_TOKEN = 'faux'; process.env.APP_PASSWORD = 'mdp';
process.env.NOTION_DATA_SOURCE_ID = LISTE; process.env.NOTION_RELANCES_ID = RELANCES; process.env.NOTION_JOURNAL_ID = JOURNAL;
const M = creerMonde(); installer(M);
const { resteDansBoite, aClasserCePassage, consigneTri, apprendreImportant, importantsAppris } = await import('../api/_tri.js');
const { mailsALire } = await import('../api/home.js');

const H = 3600000, now = Date.now();
const mail = (o = {}) => ({ id: o.id || 'm', receivedDateTime: new Date(now - (o.age || 5) * H).toISOString(), isRead: !!o.lu, flag: o.flag ? { flagStatus: o.flag } : { flagStatus: 'notFlagged' },
  from: { emailAddress: { address: o.de || 'jean.dupont@exemple.fr' } }, conversationId: o.conv || 'c1', internetMessageHeaders: [] });

test('nuit : un mail NON LU ne part jamais (règle de Franck)', () => {
  const nonLu = mail({ lu: false });
  assert.equal(resteDansBoite(nonLu, { nuit: true, debut: now }), true);
  assert.equal(resteDansBoite(nonLu, { nuit: true, debut: now, rienAFaire: new Set(['m']) }), true, 'même si l’IA dit « rien à faire »');
});

test('nuit : un mail lu « rien à faire » part ; lu et à traiter reste ; terminé part ; drapeau reste', () => {
  assert.equal(resteDansBoite(mail({ lu: true }), { nuit: true, debut: now, rienAFaire: new Set(['m']) }), false);
  assert.equal(resteDansBoite(mail({ lu: true }), { nuit: true, debut: now }), true);
  assert.equal(resteDansBoite(mail({ lu: true, flag: 'complete' }), { nuit: true, debut: now }), false);
  assert.equal(resteDansBoite(mail({ lu: false, flag: 'complete' }), { nuit: true, debut: now }), false, 'terminé par Franck : rangé même non lu');
  assert.equal(resteDansBoite(mail({ lu: true, flag: 'flagged' }), { nuit: true, debut: now, rienAFaire: new Set(['m']) }), true);
  assert.equal(resteDansBoite(mail({ lu: true, de: 'no-reply@banque.fr' }), { nuit: true, debut: now }), false, 'notification lue');
});

test('jour : on ne touche qu’aux mails terminés ; arrivé il y a moins de 30 min : jamais', () => {
  assert.equal(resteDansBoite(mail({ lu: true }), { nuit: false, debut: now }), 'jour');
  assert.equal(resteDansBoite(mail({ flag: 'complete' }), { nuit: false, debut: now }), false);
  assert.equal(resteDansBoite(mail({ lu: true, age: 0.2 }), { nuit: true, debut: now, rienAFaire: new Set(['m']) }), 'jour');
});

test('limite des 25 : les plus anciens d’abord, la suite au passage suivant, aucun perdu', () => {
  const boite = Array.from({ length: 40 }, (_, i) => mail({ id: 'm' + i, age: i + 1 })); // m0 = le plus récent
  let depuis = new Date(now - 100 * H), vus = [];
  for (let passage = 0; passage < 3; passage++) {
    const lot = aClasserCePassage(boite, depuis);
    if (!lot.length) break;
    vus.push(...lot.map((m) => m.id));
    depuis = new Date(lot[lot.length - 1].receivedDateTime); // comme classeJusqua
  }
  assert.equal(vus.length, 40);
  assert.equal(new Set(vus).size, 40);
  assert.equal(vus[0], 'm39', 'le plus ancien en premier');
});

test('À lire : non lus, sans drapeau, dans la boîte seulement', () => {
  const brut = [
    { id: 'a', lu: false, dossier: 'INBOX', de: 'Dr Martin', sujet: 'Résultats' },
    { id: 'b', lu: true, dossier: 'INBOX', de: 'X', sujet: 'lu' },
    { id: 'c', lu: false, dossier: 'IMMO', de: 'Y', sujet: 'rangé ailleurs' },
    { id: 'd', lu: false, dossier: 'INBOX', de: 'Z', sujet: 'avec drapeau' }
  ];
  assert.deepEqual(mailsALire(brut, new Set(['d']), 'INBOX').map((m) => m.id), ['a']);
  assert.deepEqual(mailsALire(brut, new Set(), null), [], 'boîte inconnue : rien (jamais de faux)');
});

test('consigne du tri : les expéditeurs appris passent avant tout', () => {
  assert.ok(!consigneTri([]).includes('jugés importants'));
  const c = consigneTri(['dr.martin@clinique.fr']);
  assert.match(c, /jugés importants.*dr\.martin@clinique\.fr/s);
  assert.ok(c.indexOf('dr.martin') < c.indexOf('Réponds UNIQUEMENT'));
});

test('apprentissage : un drapeau sur un mail « À lire » note l’expéditeur une seule fois ; jamais Franck lui-même', async () => {
  assert.deepEqual(await importantsAppris(), []);
  await apprendreImportant('Dr.Martin@Clinique.fr', 'Résultats');
  await apprendreImportant('dr.martin@clinique.fr', 'Autre');
  assert.deepEqual(await importantsAppris(), ['dr.martin@clinique.fr']);
  const r = await apprendreImportant('fchelli@altedis.com', 'moi');
  assert.equal(r.ok, false);
  const regles = [...M.pages.values()].filter((p) => p.parent.data_source_id === JOURNAL && p.properties.Type.select.name === 'Règle');
  assert.equal(regles.length, 1);
});

// 16/11 (flux Mails, étape 1) : journal de bord, une ligne par mail traité (reçu, rangé, reste à faire)
test('journal : ligne « Mail traité » courte, sans « RE : », avec la date de réception', async () => {
  const { ligneMailTraite } = await import('../api/home.js');
  const l = ligneMailTraite({ de: 'GASPARD Elisabeth', sujet: 'RE: TR: Prévoyance - baisse', recu: '2026-11-16T10:48:00Z' });
  assert.equal(l.titre, 'Mail traité : GASPARD Elisabeth · Prévoyance - baisse');
  assert.match(l.resume, /^Reçu le 16\/11 à 11:48\. /);
  assert.match(l.resume, /Reste à faire : rien\.$/);
  assert.equal(ligneMailTraite({}).titre, 'Mail traité : Mail');
});
