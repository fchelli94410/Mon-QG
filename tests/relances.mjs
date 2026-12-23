// Vérifie qu'un mail reçu est bien reconnu comme réponse à une relance (règles fixes du 05/11).
import { reponsePour } from '../api/_tri.js';
import { MOI } from './aide-adresses.js';
const r = { contact: 'Cabinet Poulet (D. Bataille, S. Auzou)', envoye_le: '2026-10-28', notes: 'envoi:2026-10-28T13:17:24Z cid:CONV1' };
const m = (de, nom, quand, conv = 'X') => ({ from: { emailAddress: { address: de, name: nom } }, receivedDateTime: quand, conversationId: conv });
const cas = [
  ['même conversation', [m('x@autre.fr', 'X', '2026-10-28T13:57:48Z', 'CONV1')], [], true],
  ['même adresse', [m('dba@pouletimmobilier.fr', 'Delphine', '2026-11-01T10:00:00Z')], ['dba@pouletimmobilier.fr'], true],
  ['même domaine', [m('sa@pouletimmobilier.fr', 'Wendy', '2026-11-01T10:00:00Z')], ['dba@pouletimmobilier.fr'], true],
  ['nom du contact (Youtrust)', [m('notifications@yousign.app', 'Youtrust pour Cabinet POULET Immobilier', '2026-11-04T08:04:57Z')], [], true],
  ['avant l’envoi', [m('dba@pouletimmobilier.fr', 'Delphine', '2026-10-28T10:16:40Z')], ['dba@pouletimmobilier.fr'], false],
  ['mail de Franck lui-même', [m(MOI, 'Franck Chelli', '2026-11-04T08:45:11Z', 'CONV1')], [], false],
  ['autre expéditeur', [m('promo@decathlon.fr', 'Decathlon', '2026-11-02T10:00:00Z')], ['dba@pouletimmobilier.fr'], false],
  ['Gmail générique', [m('jean@gmail.com', 'Jean', '2026-11-02T10:00:00Z')], ['paul@gmail.com'], false],
  ['mot vide seul (« Cabinet »)', [m('a@x.fr', 'Cabinet Dupont', '2026-11-02T10:00:00Z')], [], false]
];
// Ratés réels du 05/11 07 h 10 : ces mails ne sont PAS des réponses
const rc = { contact: 'Cécilia Chelli (Conciergerie Arlésienne)', envoye_le: '2026-11-04', notes: '' };
const rf = { contact: 'Franck', envoye_le: '2026-11-04', notes: '' };
const rz = { contact: 'Firmin Avey (f.avey@cleerz.com)', envoye_le: '2026-11-05', notes: '' };
const rg = { contact: 'Ernestine Guimard (Ernestine.GUIMARD@ag2rlamondiale.fr)', envoye_le: '2026-11-03', notes: '' };
const X500 = '/o=exchangelabs/ou=exchange administrative group (fydibohf23spdlt)/cn=recipients/cn=250cda-franck';
const cas2 = [
  ['Cécilia : mail de Franck (adresse interne)', rc, [m(X500, 'Franck Chelli', '2026-11-04T10:00:00Z')], false],
  ['RDV Franck : mail de Franck (adresse interne)', rf, [m(X500, 'Franck Chelli', '2026-11-04T10:00:00Z')], false],
  ['RDV Franck : autre Franck qui écrit', rf, [m('franck@banque.fr', 'Franck Martin', '2026-11-04T10:00:00Z')], false],
  ['Cleerz : facture Pennylane', rz, [m('cleerz@invoicing.pennylane.com', 'Facturation CLEERZ', '2026-11-05T07:09:06Z')], false],
  ['Cleerz : vraie réponse de Firmin', rz, [m('f.avey@cleerz.com', 'Firmin Avey', '2026-11-06T10:00:00Z')], true],
  ['Guimard : vraie réponse (adresse écrite dans la fiche)', rg, [m('ernestine.guimard@ag2rlamondiale.fr', 'GUIMARD Ernestine', '2026-11-06T10:00:00Z')], true],
  ['Guimard : mail du Crédit Agricole', rg, [m('contact@ca-paris.fr', 'Crédit Agricole', '2026-11-05T07:23:50Z')], false]
];
// 10/11 : relance créée par Claude, adresse seulement dans les notes (EDF)
const re = { contact: 'EDF service client', envoye_le: '2026-11-10', notes: 'Mail envoyé le 10/11 à serviceclient@edf.fr, objet « Demande facture ».' };
cas2.push(['EDF : réponse d’une adresse @edf.fr (adresse dans les notes)', re, [m('noreply@edf.fr', 'EDF', '2026-11-12T10:00:00Z')], true]);
cas2.push(['EDF : autre organisme', re, [m('contact@engie.fr', 'Engie', '2026-11-12T10:00:00Z')], false]);
for (const [nom, rr, recus, attendu] of cas2) cas.push([nom, recus, [], attendu, rr]);
let ko = 0;
for (const [nom, recus, adr, attendu, rr] of cas) {
  const ok = !!reponsePour(rr || r, recus, adr) === attendu;
  if (!ok) { ko++; console.log('ÉCHEC :', nom); }
}
console.log(ko ? `ÉCHEC : ${ko} cas` : `OK : relances (${cas.length} cas)`);
process.exit(ko ? 1 : 0);
