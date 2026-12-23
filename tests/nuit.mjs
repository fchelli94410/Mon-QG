// Rangement de nuit (décision du 05/11) : ne reste dans la Réception que ce qui est À TRAITER.
import { aTraiter } from '../api/_tri.js';
import { MOI } from './aide-adresses.js';
const m = (de, extra = {}) => ({ from: { emailAddress: { address: de } }, receivedDateTime: '2026-11-04T10:00:00Z', conversationId: 'C1', ...extra });
const cas = [
  ['vraie personne, pas répondu', m('c.barbacelli@parisattitudevente.com'), {}, true],
  ['vraie personne, déjà répondu', m('c.barbacelli@parisattitudevente.com'), { C1: '2026-11-04T12:00:00Z' }, false],
  ['drapeau terminé (glissé ou marqué par Claude)', m('x@y.fr', { flag: { flagStatus: 'complete' } }), {}, false],
  ['drapeau posé', m('no-reply@amadeus.com', { flag: { flagStatus: 'flagged' } }), {}, true],
  ['notification no-reply', m('no-reply@doctolib.fr'), {}, false],
  ['facture Free', m('info-abonne@freetelecom.fr'), {}, false],
  ['mail de Franck à lui-même', m(MOI), {}, false],
  ['envoi en masse', m('as.lerouvel@getmucho.fr', { internetMessageHeaders: [{ name: 'List-Unsubscribe', value: '<x>' }] }), {}, false]
];
let ko = 0;
for (const [nom, mail, envoi, attendu] of cas) { const r = aTraiter(mail, envoi); if (r !== attendu) { ko++; console.log('ÉCHEC :', nom); } }
console.log(ko ? `ÉCHEC : rangement de nuit (${ko})` : `OK : rangement de nuit (${cas.length} cas)`);
if (ko) process.exit(1);
// 16/11 22 h 15 : plus d'exception « Tâche Mon QG » : la boîte se range, la liste reste dans l'appli
{
  const { avecCategorie } = await import('../api/_mailtache.js');
  const c = avecCategorie(['Rouge', 'Retiré Mon QG'], 'Tâche Mon QG', ['Retiré Mon QG']);
  if (c.join('|') !== 'Rouge|Tâche Mon QG') { console.log('ÉCHEC : catégories', c); process.exit(1); }
  console.log('OK : catégories du mail devenu tâche');
}
