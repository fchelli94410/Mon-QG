// Cœur de Mon QG — la file des questions de la journée (QUE5, spec § 4.5) et ce qui ne revient jamais (QUE3, spec § 4.10).
// Au plus 5 questions par jour de Paris (G58), toutes sources, compta comprise. Ordre du § 4.5 :
//   1) ce qui touche aujourd'hui ou demain (rendez-vous à confirmer, doute sur une relance due) ;
//   2) mail envoyé sans savoir s'il attend une réponse, attente qui ressemble à une autre ; 3) « Tu appelles X ? » ;
//   4) tâches qui se ressemblent ; 5) rangement dans un dossier (et les autres questions) ; 6) expéditeur à ranger ;
//   7) 30 jours dans « Un jour » ; 8) dossier sans étape ; 9) compta.
// Une question du rang 1 n'est jamais repoussée par le plafond : elle prend la place de la dernière question non urgente
// de la journée, qui passe au lendemain ; sans place à prendre, elle passe quand même (jamais repoussée). Les doutes de la mise
// en ligne (REL4, source « mise-en-ligne ») ne sont pas du rang 1 : doutes de reprise, un jour de retard ne rate rien, ils suivent
// la file normale, 5 par jour (C86, décision du chef de projet du 09/12). Fonctions pures : le guichet lit et écrit (guichet.js, planifier).

import { ajouterJours } from './dates.js';

export const MAX_PAR_JOUR = 5;
export const VIEILLE_JOURS = 3; // D170 : une question jamais montrée depuis 3 jours passe en tête (une par jour)
export const PAS_CLAIRE = 'pas claire'; // QUE4 : réponse facultative, la question est retirée, puis reposée une seule fois au passage suivant (guichet.poser)

const AGENDA = new Set(['creer_rdv', 'rdv_ajoute', 'creneau_deplace', 'conflit_agenda']);
const RANGS = {
  creer_relance: 2, meme_relance: 2, reunir_relances: 2, envoi_regle_tache: 2, adresse_relance: 2,
  decider_relance: 3,
  reunir_taches: 4, meme_tache: 4,
  rattacher: 5, coach_lien: 5,
  regle_expediteur: 6,
  un_jour: 7,
  etape_dossier: 8,
  boite_quoi: 9, rien_en_trop: 9
};
const COMPTA = new Set(['compta', 'boite']);

/** Rang § 4.5 d'une question (1 = le plus urgent). jour = AAAA-MM-JJ de Paris. */
export function rangFile(q, jour) {
  const a = q.action || {}, ctx = q.contexte || {};
  const demain = ajouterJours(jour, 1);
  const proche = (d) => !!d && String(d).slice(0, 10) <= demain;
  if (AGENDA.has(a.type)) return proche((a.rdv && a.rdv.jour) || a.jour || ctx.echeance) ? 1 : 5;
  // REL3, F5 : rang 1 si la relance est due aujourd'hui ou demain, sinon rang 2 ; doutes de la mise en ligne (REL4) : rang 2,
  // toujours (C86) : sinon plus de 5 urgents le même jour, tous passés au-delà du plafond
  if (a.type === 'fermer_relance') return ctx.source !== 'mise-en-ligne' && proche(ctx.echeance) ? 1 : 2;
  if (RANGS[a.type]) return RANGS[a.type];
  if (COMPTA.has(ctx.source)) return 9;
  return 5;
}

const poseeLe = (q) => (q.contexte || {}).posee_jour || null;

/**
 * La file du jour. ouvertes : questions ouvertes (déjà vérifiées par le guichet) ; toutes : toutes les questions (pour
 * compter celles déjà posées aujourd'hui) ; ordre : départage dans un même rang (échéance puis ancienneté).
 * Renvoie { file (≤ 5 posées aujourd'hui, sauf rang 1 sans place à prendre), demain, changements: [{ id, posee_jour, reportee_le? }] }.
 * @param {{ ouvertes: any[], toutes: any[], jour: string, max?: number, ordre?: (a: any, b: any) => number }} o
 */
export function planDuJour({ ouvertes, toutes, jour, max = MAX_PAR_JOUR, ordre = () => 0 }) {
  const cmp = (a, b) => rangFile(a, jour) - rangFile(b, jour) || ordre(a, b);
  const ids = new Set(ouvertes.map((x) => x.id));
  // déjà posées aujourd'hui et finies (répondues par l'utilisateur ; une question fermée seule ou expirée ne compte pas)
  let compte = toutes.filter((x) => !ids.has(x.id) && poseeLe(x) === jour && x.statut === 'repondue' && x.reponse !== 'Traité').length;
  const file = ouvertes.filter((x) => poseeLe(x) === jour).sort(cmp);
  compte += file.length;
  const attente = ouvertes.filter((x) => poseeLe(x) !== jour).sort(cmp);
  // D170 (14/12, point 2) : anti-oubli. Les questions de compta (rang 9) passaient toujours après les autres : 11 questions de la
  // boîte, posées du 07 au 09/12, jamais montrées. Une place par jour (dans le plafond de 5) va à la plus ancienne question
  // jamais montrée qui attend depuis 3 jours ou plus.
  const vieux = ajouterJours(jour, -VIEILLE_JOURS), cree = (x) => String(x.cree_le || '').slice(0, 10);
  const ancienne = (x) => !!cree(x) && cree(x) <= vieux, vieille = (x) => !poseeLe(x) && ancienne(x);
  // D171 (14/12) : la place est gardée même si une autre question ancienne est déjà dans la journée (le 14/12, une question
  // du 08/12 déjà montrée bloquait la place : la question de la boîte du 07/12 ne sortait jamais).
  // La place prise est notée (contexte.reservee_jour) : une seule par jour, même sur plusieurs passages.
  let reservee = null;
  /** @type {{ id: any, posee_jour: string | null, reportee_le?: string, reservee_jour?: string }[]} */
  const changements = [];
  // D210 (15/12, Franck « fais-le », point 2) : la place anti-oubli existe même quand le plafond de 5 est déjà atteint (une
  // question de plus ce jour-là, au plus) et elle passe juste après les urgentes (rang 1) : avant, la question de la boîte restait
  // en 9e rang derrière les autres et n'était jamais la question du moment.
  if (!toutes.some((x) => (x.contexte || {}).reservee_jour === jour)) {
    const v = attente.filter(vieille).sort((a, b) => cree(a).localeCompare(cree(b)))[0];
    if (v && compte >= max) { attente.splice(attente.indexOf(v), 1); file.push(v); compte++; reservee = v.id; changements.push({ id: v.id, posee_jour: jour, reservee_jour: jour }); }
    else if (v && attente.indexOf(v) >= max - compte) { attente.splice(attente.indexOf(v), 1); attente.unshift(v); reservee = v.id; }
  }
  for (const q of attente) {
    if (compte < max) { file.push(q); compte++; changements.push({ id: q.id, posee_jour: jour, ...(q.id === reservee ? { reservee_jour: jour } : {}) }); continue; }
    if (rangFile(q, jour) !== 1) continue;
    const place = [...file].sort(cmp).reverse().find((x) => rangFile(x, jour) > 1 && x.id !== reservee && (x.contexte || {}).reservee_jour !== jour); // D210 : la question gardée du jour ne cède pas sa place
    if (place) { file.splice(file.indexOf(place), 1); changements.push({ id: place.id, posee_jour: null, reportee_le: jour }); }
    else compte++; // aucune place à prendre : la question urgente passe quand même
    file.push(q); changements.push({ id: q.id, posee_jour: jour });
  }
  file.sort(cmp);
  // D210 : la question gardée du jour passe juste après les urgentes (rang 1)
  const r = file.findIndex((x) => x.id === reservee || (x.contexte || {}).reservee_jour === jour);
  if (r > 0) { const [x] = file.splice(r, 1); const i = file.findIndex((y) => rangFile(y, jour) > 1); file.splice(i < 0 ? file.length : i, 0, x); }
  return { file, demain: attente.filter((x) => !file.includes(x)).sort(cmp), changements };
}

/**
 * QUE3 : le sujet d'une question qui ne revient jamais (spec § 4.10, colonne « Revient ? »), quelle que soit sa clé :
 * même tâche « Un jour » (une seule fois), même dossier sans étape (une fois), même paire (jamais), même attente
 * relancée 2 fois (pas avant 14 jours : depuis = premier jour où une réponse bloque encore). null = pas de règle de sujet.
 * @returns {{ cle: string, depuis?: string } | null}
 */
export function sujetUnique(q, jour) {
  const a = q.action || {};
  switch (a.type) {
    case 'un_jour': return a.tache ? { cle: 'un_jour:' + a.tache } : null;
    case 'etape_dossier': return a.dossier ? { cle: 'etape:' + a.dossier } : null;
    case 'reunir_taches': case 'reunir_relances':
      return a.garder && a.retirer ? { cle: a.type + ':' + [String(a.garder), String(a.retirer)].sort().join(':') } : null;
    case 'decider_relance': return a.relance ? { cle: 'decider:' + a.relance, depuis: ajouterJours(jour, -13) } : null;
    default: return null;
  }
}
