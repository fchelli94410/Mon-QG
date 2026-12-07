// Brief du matin fabriqué par Mon QG (Franck, 28/11 : « je n'y comprends rien » au brief écrit par Claude en 3 lignes
// d'abréviations, avec une date Binance et une heure Uncode fausses). Les faits viennent du cœur et de l'agenda,
// heures de Paris : rien n'est réécrit par une IA. Phrases simples, une idée par ligne, 8 lignes au plus, sans émoji.
import { ajouterJours, ecartJours } from './dates.js';
import { PRENOM } from '../_config.js';

const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const jourDe = (j) => JOURS[new Date(j + 'T12:00:00Z').getUTCDay()];
const court = (s, n = 55) => { s = String(s || '').replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n - 1).trim() + '…' : s; };
const h = (iso) => { const x = String(iso || '').slice(11, 16); return x ? x.replace(':', 'h').replace(/h00$/, 'h') : ''; };
const quand = (j, auj) => (j === auj ? 'aujourd’hui' : j === ajouterJours(auj, 1) ? 'demain' : `${jourDe(j)} ${Number(j.slice(8, 10))}/${j.slice(5, 7)}`);
const liste = (xs) => (xs.length <= 1 ? xs.join('') : `${xs.slice(0, -1).join(', ')} et ${xs[xs.length - 1]}`);

// Les 7 jours à venir (Franck, 28/11 : une ligne « Cette semaine » sous les compteurs de l'accueil, et dans le brief) :
// dates butoirs et rendez-vous, du plus proche au plus lointain. sansRdvDemain : l'accueil montre déjà ceux de demain.
export function semaineAVenir(d, auj, { sansRdvDemain = false } = {}) {
  const fin = ajouterJours(auj, 7), demain = ajouterJours(auj, 1);
  const evs = (d.evenements || []).filter((e) => e.debut && !/^⏰|^(Fait|Retiré|Annulé|ANNULÉ)\b/.test(e.titre || ''));
  const rel = (d.relances || []).filter((r) => r.statut === 'ouverte' && r.prochaine);
  return [
    ...rel.filter((r) => r.genre === 'echeance' && r.prochaine >= auj && r.prochaine <= fin).map((r) => ({ jour: r.prochaine, heure: '', texte: `${court(r.objet, 40)}, dernier délai ${quand(r.prochaine, auj)}`, court: `${court(r.objet, 30)} ${quand(r.prochaine, auj)}` })),
    ...evs.filter((e) => { const j = e.debut.slice(0, 10); return j > auj && j <= fin && !(sansRdvDemain && j === demain); })
      .map((e) => { const j = e.debut.slice(0, 10), hh = e.journee ? '' : h(e.debut); return { jour: j, heure: hh, texte: `${court(e.titre, 40)} ${quand(j, auj)}${hh ? ` à ${hh}` : ''}`, court: `${court(e.titre, 30)} ${quand(j, auj)}${hh ? ` ${hh}` : ''}` }; })
  ].sort((x, y) => (x.jour + x.heure).localeCompare(y.jour + y.heure));
}

// d = { taches, relances, evenements (7 jours, debut 'AAAA-MM-JJTHH:MM' Paris), questions }
export function fabriquerBrief(d, auj) {
  const L = [];
  const [a, m, j] = auj.split('-').map(Number);
  L.push(`Bonjour ${PRENOM}, nous sommes ${jourDe(auj)} ${j} ${MOIS[m - 1]}.`);
  const evs = (d.evenements || []).filter((e) => e.debut && !/^⏰|^(Fait|Retiré|Annulé|ANNULÉ)\b/.test(e.titre || ''));
  const duJour = evs.filter((e) => e.debut.slice(0, 10) === auj && !e.journee).sort((x, y) => x.debut.localeCompare(y.debut));
  L.push(duJour.length ? `Rendez-vous aujourd’hui : ${liste(duJour.slice(0, 4).map((e) => `${h(e.debut)} ${court(e.titre, 45)}`))}.` : 'Aucun rendez-vous aujourd’hui.');
  const ouvertes = (d.taches || []).filter((t) => t.statut === 'ouverte' && t.date && t.date <= auj)
    .sort((x, y) => (x.ordre ?? 999) - (y.ordre ?? 999) || String(x.date).localeCompare(String(y.date)));
  if (ouvertes.length) {
    const retard = ouvertes.filter((t) => t.date < auj).length;
    L.push(`À faire (${ouvertes.length}${retard ? `, dont ${retard} en retard` : ''}) : ${liste(ouvertes.slice(0, 4).map((t) => court(t.titre, 70)))}${ouvertes.length > 4 ? ', etc.' : ''}.`);
  } else L.push('Rien à faire de prévu aujourd’hui.');
  const rel = (d.relances || []).filter((r) => r.statut === 'ouverte' && r.prochaine);
  const aRelancer = rel.filter((r) => r.genre !== 'echeance' && r.prochaine <= auj);
  if (aRelancer.length) L.push(`À relancer : ${liste(aRelancer.slice(0, 3).map((r) => `${court(String(r.contact || '').replace(/\s*[(<;–,].*$/, ''), 25) || 'contact'} (${court(r.objet, 35)})`))}.`);
  const aVenir = semaineAVenir(d, auj);
  if (aVenir.length) L.push(`Cette semaine : ${liste(aVenir.slice(0, 4).map((x) => x.texte))}.`);
  const nq = (d.questions || []).length;
  if (nq) L.push(`${nq} question${nq > 1 ? 's' : ''} t’attend${nq > 1 ? 'ent' : ''} sur l’accueil de Mon QG.`);
  return { texte: L.slice(0, 8).join('\n'), lignes: L.slice(0, 8) };
}
