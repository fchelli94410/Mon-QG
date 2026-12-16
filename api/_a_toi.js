// D225 (15/12/2026) : « À toi de faire », le seul canal de l'appli vers l'utilisateur (Franck, 15/12 12 h 37 : « tu ne me
// demandes jamais ce que tu peux faire ; si tu ne peux pas, tu me sollicites seulement au moment où tu as besoin de moi, et
// seulement par l'application, comme pour un utilisateur lambda »).
// Règles (cahier COL24) :
//  1. Avant une demande d'information, les 5 voies sont essayées et notées (VOIES) : ce qui est rangé (OneDrive, fiches,
//     mémoire), les mails, les relevés lus, les sites par le robot du PC et le coffre, puis une règle d'expert-comptable sourcée.
//  2. Cause en liste fermée (CAUSES) : toute autre cause est refusée (test bloquant tests/a-toi.test.js).
//  3. Jamais deux fois la même demande (même sujet), jamais sur une information déjà donnée.
//  4. Alerte tout de suite seulement si un robot attend en direct (code SMS, validation) ; sinon une alerte groupée par jour.
//  5. 3 lignes par demande (quoi ; pourquoi et temps ; voies essayées) et un bouton vers l'endroit exact de l'appli.
//  6. Une seule relance, le lendemain. 7. Compteur des demandes du mois.

export const CAUSES = Object.freeze(['validation_telephone', 'sms', 'captcha', 'info_utilisateur', 'approbation_paiement', 'approbation_envoi', 'approbation_suppression', 'mot_de_passe_refuse']); // mot_de_passe_refuse (15/12) : seul l'utilisateur corrige le coffre de Windows
export const VOIES = Object.freeze(['range', 'mails', 'releves', 'sites_pc', 'regle_expert']);
const NOMS_VOIES = { range: 'papiers rangés', mails: 'mails', releves: 'relevés', sites_pc: 'sites (robot du PC)', regle_expert: 'règle d’expert-comptable' };
export const CLE_A_TOI = 'atoi:demandes';
const RELANCE_MS = 20 * 3600e3;
const jourParis = (/** @type {number} */ t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(t));

/** Défauts d'une demande ([] = acceptable). @param {any} d */
export function validerDemande(d) {
  const e = [];
  if (!d || typeof d !== 'object') return ['demande illisible'];
  if (!CAUSES.includes(d.cause)) e.push(`cause « ${d.cause} » refusée : seules ${CAUSES.join(', ')} justifient de solliciter l'utilisateur`);
  if (!String(d.sujet || '').trim()) e.push('sujet manquant (sert à ne jamais redemander)');
  if (!String(d.quoi || '').trim()) e.push('quoi manquant');
  if (!String(d.pourquoi || '').trim()) e.push('pourquoi manquant');
  if (!(Number(d.minutes) > 0)) e.push('temps estimé manquant (minutes)');
  if (!/^\/[^\s/\\][^\s\\]*$/.test(String(d.lien || ''))) e.push('bouton manquant : lien vers l’endroit exact de l’appli (« /page… »)');
  const notees = new Set((Array.isArray(d.voies) ? d.voies : []).filter((v) => v && VOIES.includes(v.voie) && String(v.resultat || '').trim()).map((v) => v.voie));
  const exigees = d.cause === 'info_utilisateur' ? VOIES : ['sms', 'captcha', 'validation_telephone', 'mot_de_passe_refuse'].includes(d.cause) ? ['sites_pc'] : [];
  for (const v of exigees) if (!notees.has(v)) e.push(`voie non essayée ou non notée : ${v}`);
  return e;
}

/** Texte de la demande, 3 lignes au plus. @param {any} d */
export function texteDemande(d) {
  const v = (d.voies || []).filter((x) => x && VOIES.includes(x.voie));
  return [String(d.quoi).trim().slice(0, 120), `${String(d.pourquoi).trim().slice(0, 140)} (environ ${Number(d.minutes)} min)`,
    v.length ? `${v.length} voie${v.length > 1 ? 's' : ''} essayée${v.length > 1 ? 's' : ''} : ${v.map((x) => NOMS_VOIES[/** @type {keyof typeof NOMS_VOIES} */ (x.voie)]).join(', ')}` : 'aucune autre voie possible (geste de l’utilisateur seul)'].join('\n');
}

/**
 * Ajoute une demande si elle est permise et nouvelle. @param {any[]} liste @param {any} d
 * @param {{ maintenant?: number, dejaDonnees?: string[] }} [o] sujets dont l'information a déjà été donnée
 */
export function ajouterDemande(liste, d, { maintenant = Date.now(), dejaDonnees = [] } = {}) {
  const l = Array.isArray(liste) ? liste : [];
  const e = validerDemande(d);
  if (e.length) return { ok: false, erreur: e.join(' ; '), liste: l };
  const sujet = String(d.sujet).trim();
  if (dejaDonnees.includes(sujet)) return { ok: false, erreur: `information déjà donnée (${sujet}) : ne pas la redemander`, liste: l };
  const deja = l.find((x) => x.sujet === sujet);
  if (deja) return { ok: false, erreur: `demande déjà faite le ${String(deja.creeLe).slice(0, 10)} (${deja.statut}) : jamais deux fois`, liste: l };
  const n = { id: `at-${maintenant.toString(36)}-${l.length}`, sujet, cause: d.cause, quoi: String(d.quoi).trim(), pourquoi: String(d.pourquoi).trim(), minutes: Number(d.minutes), lien: String(d.lien),
    voies: (d.voies || []).filter((x) => x && VOIES.includes(x.voie)).map((x) => ({ voie: x.voie, resultat: String(x.resultat).slice(0, 200) })),
    enDirect: !!d.enDirect, source: String(d.source || '').slice(0, 60), statut: 'ouverte', creeLe: new Date(maintenant).toISOString() };
  return { ok: true, demande: n, liste: [...l, n] };
}

/** Réponse de l'utilisateur (fait, refusé…) : la demande est close et jamais redemandée. @param {any[]} liste @param {string} id */
export function repondre(liste, id, { reponse = 'fait', maintenant = Date.now() } = {}) {
  return (liste || []).map((x) => (x.id === id ? { ...x, statut: 'faite', reponse: String(reponse).slice(0, 300), reponduLe: new Date(maintenant).toISOString() } : x));
}

/** Alertes à envoyer maintenant ; la liste rendue garde la trace des alertes. @param {any[]} liste */
export function alertesDues(liste, { maintenant = Date.now(), heureGroupee = 9 } = {}) {
  const jour = jourParis(maintenant), iso = new Date(maintenant).toISOString();
  const heure = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: '2-digit', hourCycle: 'h23' }).format(new Date(maintenant)));
  const ouvertes = (liste || []).filter((x) => x.statut === 'ouverte');
  const immediates = ouvertes.filter((x) => x.enDirect && !x.alerteLe);
  const groupeeDuJour = (liste || []).some((x) => x.alerteGroupeeLe && jourParis(Date.parse(x.alerteGroupeeLe)) === jour);
  const groupee = groupeeDuJour || heure < heureGroupee ? [] : ouvertes.filter((x) => !x.enDirect && !x.alerteLe);
  const relances = heure < heureGroupee ? [] : ouvertes.filter((x) => x.alerteLe && !x.relanceLe && maintenant - Date.parse(x.alerteLe) >= RELANCE_MS && jourParis(Date.parse(x.alerteLe)) !== jour);
  const ids = (/** @type {any[]} */ l) => new Set(l.map((x) => x.id));
  const im = ids(immediates), gr = ids(groupee), re = ids(relances);
  const nouvelle = (liste || []).map((x) => (im.has(x.id) ? { ...x, alerteLe: iso } : gr.has(x.id) ? { ...x, alerteLe: iso, alerteGroupeeLe: iso } : re.has(x.id) ? { ...x, relanceLe: iso } : x));
  return { immediates, groupee, relances, liste: nouvelle };
}

/** Compteur des demandes créées dans le mois (« AAAA-MM »). @param {any[]} liste @param {string} mois */
export function compteurMois(liste, mois) {
  const l = (liste || []).filter((x) => jourParis(Date.parse(x.creeLe)).startsWith(mois));
  return { mois, total: l.length, ouvertes: l.filter((x) => x.statut === 'ouverte').length, faites: l.filter((x) => x.statut === 'faite').length };
}

/** Texte de la notification (titre + corps courts) pour les alertes dues. @param {{ immediates: any[], groupee: any[], relances: any[] }} a */
export function texteAlerte(a) {
  const n = a.immediates.length + a.groupee.length + a.relances.length;
  if (!n) return null;
  const premiere = (a.immediates[0] || a.groupee[0] || a.relances[0]);
  const titre = a.immediates.length ? 'Mon QG : à faire tout de suite' : `Mon QG : ${n} chose${n > 1 ? 's' : ''} à faire`;
  return { titre, corps: `${premiere.quoi}${n > 1 ? ` (et ${n - 1} autre${n > 2 ? 's' : ''})` : ''}`.slice(0, 200), lien: a.immediates.length ? premiere.lien : '/a-toi' }; // alerte groupée ou relance : l'écran « À toi de faire »
}
