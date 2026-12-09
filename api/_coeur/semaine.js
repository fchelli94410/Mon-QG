// Ligne « Cette semaine » de l'accueil (AGE4) : dates butoirs et rendez-vous des 7 jours à venir. Sortie de l'ancien brief
// du matin (api/_coeur/brief.js, retiré par RET1 le 09/12, décision C76 : plus de brief) ; l'accueil la garde.
import { ajouterJours } from './dates.js';

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const jourDe = (j) => JOURS[new Date(j + 'T12:00:00Z').getUTCDay()];
const court = (s, n = 55) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const h = (iso) => { const x = String(iso || '').slice(11, 16); return x ? x.replace(':', 'h').replace(/h00$/, 'h') : ''; };
const quand = (j, auj) => (j === auj ? 'aujourd’hui' : j === ajouterJours(auj, 1) ? 'demain' : `${jourDe(j)} ${Number(j.slice(8, 10))}/${j.slice(5, 7)}`);
// rappel « ⏰ » ou rendez-vous fait, retiré, annulé : jamais dans la ligne (le mot suivi d'une espace, de « : » ou de rien ;
// « \b » ne marchait pas après une lettre accentuée : « Retiré : … » et « Annulé : … » passaient). Sans la casse, au masculin
// ou au féminin, en anglais (« Canceled: », « Cancelled: »), « é » composé ou décomposé (NFC) ; « Retirer le colis » reste.
const ECARTE = /^⏰|^(fait|retirée?|annulée?|cancell?ed)(?=[\s:.,;!-]|$)/iu;
const ecarte = (titre) => ECARTE.test(String(titre || '').normalize('NFC').trim());

// Du plus proche au plus lointain. sansRdvDemain : l'accueil montre déjà les rendez-vous de demain.
export function semaineAVenir(d, auj, { sansRdvDemain = false } = {}) {
  const fin = ajouterJours(auj, 7), demain = ajouterJours(auj, 1);
  const evs = (d.evenements || []).filter((e) => e.debut && !ecarte(e.titre));
  const rel = (d.relances || []).filter((r) => r.statut === 'ouverte' && r.prochaine);
  return [
    ...rel.filter((r) => r.genre === 'echeance' && r.prochaine >= auj && r.prochaine <= fin).map((r) => ({ jour: r.prochaine, heure: '', texte: `${court(r.objet, 40)}, dernier délai ${quand(r.prochaine, auj)}`, court: `${court(r.objet, 30)} ${quand(r.prochaine, auj)}` })),
    ...evs.filter((e) => { const j = e.debut.slice(0, 10); return j > auj && j <= fin && !(sansRdvDemain && j === demain); })
      .map((e) => { const j = e.debut.slice(0, 10), hh = e.journee ? '' : h(e.debut); return { jour: j, heure: hh, texte: `${court(e.titre, 40)} ${quand(j, auj)}${hh ? ` à ${hh}` : ''}`, court: `${court(e.titre, 30)} ${quand(j, auj)}${hh ? ` ${hh}` : ''}` }; })
  ].sort((x, y) => (x.jour + x.heure).localeCompare(y.jour + y.heure));
}
