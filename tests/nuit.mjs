// Rangement de nuit (décision du 05/11) : ne reste dans la Réception que ce qui est À TRAITER.
import { aTraiter } from '../api/_tri.js';
const m = (de, extra = {}) => ({ from: { emailAddress: { address: de } }, receivedDateTime: '2026-11-04T10:00:00Z', conversationId: 'C1', ...extra });
const cas = [
  ['vraie personne, pas répondu', m('c.buscaiolo@parisattitudevente.com'), {}, true],
  ['vraie personne, déjà répondu', m('c.buscaiolo@parisattitudevente.com'), { C1: '2026-11-04T12:00:00Z' }, false],
  ['drapeau terminé (glissé ou marqué par Claude)', m('x@y.fr', { flag: { flagStatus: 'complete' } }), {}, false],
  ['drapeau posé', m('no-reply@amadeus.com', { flag: { flagStatus: 'flagged' } }), {}, true],
  ['notification no-reply', m('no-reply@doctolib.fr'), {}, false],
  ['facture Free', m('info-abonne@freetelecom.fr'), {}, false],
  ['mail de Franck à lui-même', m('fchelli@altedis.com'), {}, false],
  ['envoi en masse', m('as.lequinio@getmucho.fr', { internetMessageHeaders: [{ name: 'List-Unsubscribe', value: '<x>' }] }), {}, false]
];
let ko = 0;
for (const [nom, mail, envoi, attendu] of cas) { const r = aTraiter(mail, envoi); if (r !== attendu) { ko++; console.log('ÉCHEC :', nom); } }
console.log(ko ? `ÉCHEC : rangement de nuit (${ko})` : `OK : rangement de nuit (${cas.length} cas)`);
if (ko) process.exit(1);
// 14/11 : un mail devenu tâche (catégorie « Tâche Mon QG ») reste dans la boîte, même terminé, le jour comme la nuit
{
  const { resteDansBoite } = await import('../api/_tri.js');
  const t = { receivedDateTime: '2026-11-12T13:21:19Z', isRead: true, flag: { flagStatus: 'complete' }, categories: ['Tâche Mon QG'], from: { emailAddress: { address: 'x@ag2rlamondiale.fr' } } };
  if (resteDansBoite(t, { nuit: true }) !== true || resteDansBoite(t, { nuit: false }) !== true) { console.log('ÉCHEC : mail devenu tâche rangé'); process.exit(1); }
  console.log('OK : mail devenu tâche gardé dans la boîte');
}
