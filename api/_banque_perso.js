// Banque perso, fin de COL5 (06/12/2026) : PayPal perso, comptes non repris, ligne de la feuille de contrôle perso.
// - PayPal n'est pas lu par le robot du pointage : un relevé PayPal de l'année est cherché dans OneDrive
//   (config/perso.json › releves.paypal.dossier) et lu. Sans relevé : « relevé PayPal à fournir ». OneDrive en panne ou relevé
//   illisible : « non vérifié ». Jamais « lu » sans un relevé dont on a lu des opérations datées de l'année.
// - La feuille de contrôle perso porte une ligne « banque » : débits perso jugés, « à justifier » de plus de 45 jours,
//   sans statut, PayPal, comptes non repris (LCL, bunq) avec leur raison. Bloquante si un point n'est pas vert.
import { PERSO } from './_config.js';

const G = 'https://graph.microsoft.com/v1.0';
const LISIBLE = /\.(pdf|csv|xlsx|txt)$/i;

/** Opérations datées de l'année `an` dans le texte d'un relevé PayPal (une ligne = une date et un montant) ; débits = montants négatifs. */
export function operationsPaypal(texte, an) {
  let operations = 0, debits = 0;
  const date = new RegExp(`(?:\\b\\d{1,2}[/.]\\d{1,2}[/.]${an}\\b|\\b${an}-\\d{2}-\\d{2}\\b)`);
  for (const l of String(texte || '').split('\n')) {
    if (!date.test(l)) continue;
    const m = /(-|−)?\s?\d{1,3}(?:[  .]\d{3})*,\d{2}\b/.exec(l.replace(date, ''));
    if (!m) continue;
    operations++;
    if (m[1]) debits++;
  }
  return { operations, debits };
}

/**
 * État du relevé PayPal perso de l'année.
 * @param {number} an
 * @param {{ lister: () => Promise<{ nom: string, dossier: string }[]>, lire: (f: { nom: string, dossier: string }) => Promise<string> }} deps
 */
export async function etatPaypal(an, { lister, lire }) {
  let fichiers;
  try { fichiers = await lister(); } catch (e) { return { etat: 'non vérifié', erreur: `relevé PayPal non vérifié : ${/** @type {any} */ (e).message}` }; }
  const de = (fichiers || []).filter((f) => LISIBLE.test(f.nom) && /paypal/i.test(`${f.dossier}/${f.nom}`) && String(f.nom).includes(String(an)));
  if (!de.length) return { etat: 'à fournir', alerte: `relevé PayPal à fournir : aucun relevé ${an} dans « ${(PERSO.releves && PERSO.releves.paypal && PERSO.releves.paypal.dossier) || 'PayPal'} » (PayPal › Activité › Relevés)` };
  const erreurs = [];
  for (const f of de) {
    try {
      const { operations, debits } = operationsPaypal(await lire(f), an);
      if (operations) return { etat: 'lu', releve: `${f.dossier}/${f.nom}`, operations, debits };
      erreurs.push(`${f.nom} : aucune opération ${an} lue`);
    } catch (e) { erreurs.push(`${f.nom} : ${/** @type {any} */ (e).message}`); }
  }
  return { etat: 'non vérifié', erreur: `relevé PayPal illisible (${erreurs.join(' ; ')})` };
}

/** Lecture réelle dans OneDrive : dossier PayPal et ses sous-dossiers de l'année (et de l'année suivante). */
export function paypalOneDrive(at, an) {
  const dossier = PERSO.releves && PERSO.releves.paypal && PERSO.releves.paypal.dossier;
  const enfants = async (chemin) => {
    const r = await fetch(`${G}/me/drive/root:/${chemin.split('/').map(encodeURIComponent).join('/')}:/children?$top=999&$select=name,folder,file`, { headers: { Authorization: 'Bearer ' + at } });
    if (r.status === 404) return null;
    if (r.status === 401 || r.status === 403) throw Object.assign(new Error('accès OneDrive refusé'), { reconnect: true });
    if (!r.ok) throw new Error('OneDrive a répondu ' + r.status);
    return /** @type {{ name: string, folder?: any, file?: any }[]} */ ((await r.json()).value || []);
  };
  return {
    lister: async () => {
      if (!dossier) throw new Error('dossier PayPal absent de config/perso.json › releves.paypal');
      const haut = await enfants(dossier);
      if (!haut) return [];
      const out = haut.filter((x) => x.file).map((x) => ({ nom: x.name, dossier }));
      for (const d of haut.filter((x) => x.folder && [String(an), String(an + 1)].includes(x.name))) out.push(...((await enfants(`${dossier}/${d.name}`)) || []).filter((x) => x.file).map((x) => ({ nom: x.name, dossier: `${dossier}/${d.name}` })));
      return out;
    },
    lire: async (f) => (await import('./_compta.js')).texteDe(at, f)
  };
}

const s = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;

/**
 * Ligne « banque » de la feuille de contrôle perso, depuis le résultat de debitsSociete (perso).
 * @param {{ juge: any, erreurs?: string[] } | null | undefined} banque
 * @returns {{ texte: string, bloquant: boolean, paypal: any, nonRepris: any[] }}
 */
export function ligneBanquePerso(banque) {
  const j = banque && banque.juge;
  if (!j) {
    const err = (banque && banque.erreurs && banque.erreurs.length) ? banque.erreurs.join(' ; ') : 'banque perso non lue';
    return { texte: `Banque perso non vérifiée : ${err}`, bloquant: true, paypal: null, nonRepris: [] };
  }
  const retard = j.enRetard.length + ((j.voirLmnp && j.voirLmnp.enRetard) || 0), p = j.paypal || { etat: 'non vérifié', erreur: 'PayPal non cherché' };
  const morceaux = [
    `${s(j.total, 'débit')} perso jugé${j.total > 1 ? 's' : ''}`,
    `${retard} « à justifier » de plus de 45 jours`,
    ...(j.sansStatut.length ? [`${j.sansStatut.length} sans statut`] : []),
    p.etat === 'lu' ? `PayPal : relevé lu (${s(p.operations, 'opération')} en ${p.releve ? p.releve.split('/').at(-1) : '?'}, dont ${s(p.debits, 'débit')})` : `PayPal : ${p.alerte || p.erreur || p.etat}`,
    ...((j.nonRepris || []).length ? [`non repris : ${j.nonRepris.map((n) => `${n.compte} (${n.raison})`).join(', ')}`] : [])
  ];
  return { texte: `Banque perso : ${morceaux.join(' ; ')}`, bloquant: !!j.bloquant || p.etat !== 'lu', paypal: p, nonRepris: j.nonRepris || [] };
}

/** Banque perso pour la feuille de contrôle : pointage LMNP + PayPal ; OneDrive absent = non vérifiée. */
export async function banquePersoFeuille(an, jeton) {
  const at = await Promise.resolve().then(jeton).catch(() => null);
  if (!at) return { juge: null, erreurs: ['OneDrive indisponible : débits perso non jugés'] };
  const { debitsSociete, SOCIETES } = await import('./_gestion.js');
  return debitsSociete(at, Object.values(SOCIETES).find((x) => x.id === 'perso'), an, new Map(), {});
}
