// Vérifie qu'un mail reçu est bien reconnu comme réponse à une relance (règles fixes du 05/11).
import { reponsePour } from '../api/_tri.js';
const r = { contact: 'Cabinet Poulet (D. Bataille, S. Auzou)', envoye_le: '2026-10-28', notes: 'envoi:2026-10-28T13:17:24Z cid:CONV1' };
const m = (de, nom, quand, conv = 'X') => ({ from: { emailAddress: { address: de, name: nom } }, receivedDateTime: quand, conversationId: conv });
const cas = [
  ['même conversation', [m('x@autre.fr', 'X', '2026-10-28T13:57:48Z', 'CONV1')], [], true],
  ['même adresse', [m('dba@pouletimmobilier.fr', 'Delphine', '2026-11-01T10:00:00Z')], ['dba@pouletimmobilier.fr'], true],
  ['même domaine', [m('sa@pouletimmobilier.fr', 'Sarah', '2026-11-01T10:00:00Z')], ['dba@pouletimmobilier.fr'], true],
  ['nom du contact (Youtrust)', [m('notifications@yousign.app', 'Youtrust pour Cabinet POULET Immobilier', '2026-11-04T08:04:57Z')], [], true],
  ['avant l’envoi', [m('dba@pouletimmobilier.fr', 'Delphine', '2026-10-28T10:16:40Z')], ['dba@pouletimmobilier.fr'], false],
  ['mail de Franck lui-même', [m('fchelli@altedis.com', 'Franck Chelli', '2026-11-04T08:45:11Z', 'CONV1')], [], false],
  ['autre expéditeur', [m('promo@decathlon.fr', 'Decathlon', '2026-11-02T10:00:00Z')], ['dba@pouletimmobilier.fr'], false],
  ['Gmail générique', [m('jean@gmail.com', 'Jean', '2026-11-02T10:00:00Z')], ['paul@gmail.com'], false],
  ['mot vide seul (« Cabinet »)', [m('a@x.fr', 'Cabinet Dupont', '2026-11-02T10:00:00Z')], [], false]
];
let ko = 0;
for (const [nom, recus, adr, attendu] of cas) {
  const ok = !!reponsePour(r, recus, adr) === attendu;
  if (!ok) { ko++; console.log('ÉCHEC :', nom); }
}
console.log(ko ? `ÉCHEC : ${ko} cas` : `OK : relances (${cas.length} cas)`);
process.exit(ko ? 1 : 0);
