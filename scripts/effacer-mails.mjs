// Effacement des vieilles copies de mails sans dossier dans la VRAIE base (lot mails-vieux-1, 23/12/2026), par Mon QG (api/_mails_effacement.js).
// Appelé par scripts/retrait-mails.mjs, choix « effacement » du robot de sauvegarde : liste des citations → essai sur la base jetable → retrait du
// texte → compte à blanc dans la vraie base, comparé à l'essai sorte par sorte → effacement, page par page, chaque mail relu dans Outlook → nouveau
// compte. Le moindre doute arrête ; un arrêt en route laisse une base juste. Journal public : des nombres seulement.
const MORCEAUX = 13, SORTES = ['lies', 'envoyes', 'sans_marque', 'attente', 'cites', 'jumelles'], COMPTES = ['trouves', ...SORTES, 'effaces', 'base'];
const mo = (/** @type {number} */ n) => (n / 1e6).toFixed(1) + ' Mo';
const nombres = (/** @type {any} */ r, /** @type {string[]} */ champs) => { if (!r || !champs.every((k) => Number.isInteger(r[k]))) throw new Error('réponse sans nombres'); return r; };
const textes = (/** @type {any} */ l) => { if (!Array.isArray(l) || !l.every((x) => typeof x === 'string')) throw new Error('citations illisibles'); return l; };

export const ARRETS = /^(Outlook : citations non lues( \(\d{3}(, \d{3})*\))?|Outlook : citation illisible|Outlook (\d{3}|muet)|base : (\d{1,5}|muette|citations illisibles)|connexion Outlook à refaire)$/;
/** Phrase d'arrêt donnée par Mon QG, montrée seulement si elle est entière dans la liste fermée (la même que ARRETS, api/_mails_effacement.js : un test les compare). @param {string} sortie */
export function raisonArret(sortie) { try { const r = JSON.parse(sortie); return r && r.ok === false && typeof r.arret === 'string' && ARRETS.test(r.arret) ? /** @type {string} */ (r.arret) : null; } catch { return null; } }

/** Un morceau ; arrêt dit par Mon QG (Outlook occupé) : redemandé deux fois. Une autre erreur a déjà été redemandée par lire-qg.sh. */
async function lireMorceau(/** @type {any} */ corps, /** @type {(etape: string, corps: any) => Promise<any>} */ demander, /** @type {number} */ pause) {
  for (let essai = 1; ; essai++) {
    try { return await demander('citations', corps); } catch (e) {
      if (!(/** @type {any} */ (e).arret) || essai >= 3) throw new Error(`partie ${corps.morceau + 1} sur ${MORCEAUX} : ${e instanceof Error ? e.message : 'erreur'}`);
      await new Promise((ok) => setTimeout(ok, pause));
    }
  }
}

/** Tout ce qui cite un mail, morceau par morceau ; un seul morceau non lu = arrêt. @param {string} debut @param {(etape: string, corps: any) => Promise<any>} demander @param {(t: string) => void} dire @param {number} [pause] */
export async function lireCitations(debut, demander, dire, pause = 60000) {
  const cites = new Set(), titres = new Set(), n = { lignes: 0, non_resolus: 0, sans_titre: 0, sans_titre_suivi: 0 };
  for (let morceau = 0; morceau < MORCEAUX; morceau++) {
    const r = nombres(await lireMorceau({ debut, morceau }, demander, pause), Object.keys(n));
    for (const x of textes(r.jetons)) cites.add(x);
    for (const x of textes(r.titres)) titres.add(x);
    for (const k of Object.keys(n)) /** @type {any} */ (n)[k] += r[k];
  }
  dire(`citations : ${n.lignes} lignes citent un mail, ${cites.size} identifiants ou conversations gardés ; ${n.non_resolus} pas retrouvées dans Outlook, gardées par leur titre (${titres.size} titres), dont ${n.sans_titre} sans titre utilisable`);
  if (!cites.size) throw new Error('aucune citation lue : pas normal, rien n’est effacé');
  if (n.sans_titre_suivi > 5) throw new Error(`${n.sans_titre_suivi} tâches, relances ou questions citent un mail introuvable et sans titre : rien n’est effacé`);
  return { cites: [...cites], titres: [...titres] };
}
/** @param {string[]} ids @param {string} debut @param {{ cites: string[], titres: string[] }} c @param {(etape: string, corps: any) => Promise<any>} demander */
export async function compterCopies(ids, debut, c, demander) {
  const n = /** @type {Record<string, number>} */ (Object.fromEntries(COMPTES.map((k) => [k, 0]))), l = [...new Set(ids)];
  for (let i = 0; i < l.length; i += 1000) {
    const r = nombres(await demander('compter-copies', { debut, ...c, ids: l.slice(i, i + 1000) }), COMPTES);
    for (const k of COMPTES) n[k] = k === 'base' ? r[k] : n[k] + r[k];
  }
  return n;
}
/** @param {{ presents: string[], efface: { fait: Record<string, number> } | null }} e ce que l'essai a fait @param {string} debut @param {{ cites: string[], titres: string[] }} citations */
export async function effacement(e, debut, citations, { demander, dire = (/** @type {string} */ t) => console.log(t), pause = 1000 } = /** @type {any} */ ({})) {
  const essai = e.efface && e.efface.fait;
  if (!essai || !(essai.trouves > 0)) throw new Error('essai de l’effacement absent : rien n’est effacé');
  let c = citations;
  const avant = await compterCopies(e.presents, debut, c, demander), sortes = (/** @type {any} */ n) => SORTES.map((k) => `${k.replace('_', ' ')} ${n[k]}`).join(', ');
  dire(`vraie base, compte à blanc : ${avant.trouves} vieilles copies, ${avant.effaces} à effacer (essai : ${essai.effaces}) ; gardées : ${sortes(avant)} (essai : ${sortes(essai)}) ; base ${mo(avant.base)}`);
  if (['trouves', 'effaces'].some((k) => Math.abs(avant[k] - essai[k]) > essai.trouves * 0.01) || SORTES.some((k) => Math.abs(avant[k] - essai[k]) > 20)) throw new Error('la vraie base diffère de l’essai : rien n’est effacé');
  const n = { pages: 0, lus: 0, ordinaires: 0, effaces: 0 };
  let suite = '';
  try {
    do {
      if (n.pages >= 2000) throw new Error('Outlook : trop de pages');
      if (n.pages % 20 === 0) { // avant la première page aussi : ce qui a été cité depuis le début ; jamais moins que la première liste
        const neuf = await lireCitations(debut, demander, () => {});
        c = { cites: [...new Set([...c.cites, ...neuf.cites])], titres: [...new Set([...c.titres, ...neuf.titres])] };
      }
      const r = nombres(await demander('effacer', { debut, ...c, suite }), ['lus', 'ordinaires', ...COMPTES]);
      n.pages++; n.lus += r.lus; n.ordinaires += r.ordinaires; n.effaces += r.effaces;
      if (n.effaces > avant.effaces + Math.max(20, essai.trouves * 0.01)) throw new Error('plus de copies effacées que prévu : arrêt');
      if (n.pages % 20 === 0) dire(`page ${n.pages} : ${n.effaces} copies effacées, base ${mo(r.base)}`);
      suite = r.suite || '';
      if (suite && pause) await new Promise((ok) => setTimeout(ok, pause));
    } while (suite);
  } finally { dire(`effacement dans la vraie base : ${n.effaces} copies ; ${n.lus} mails lus dans Outlook (${n.pages} pages), ${n.ordinaires} dans un dossier ordinaire`); }
  const apres = await compterCopies(e.presents, debut, c, demander);
  dire(`vraie base, nouveau compte : ${apres.trouves} vieilles copies, ${apres.effaces} encore à effacer ; gardées : ${sortes(apres)} ; base ${mo(apres.base)} (place rendue seulement après réécriture de la table)`);
  if (apres.effaces > Math.max(20, avant.effaces * 0.01)) throw new Error('effacement incomplet : relancer le passage');
  return { avant, n, apres };
}
