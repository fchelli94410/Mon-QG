// 06/12 (COL20, DC13) : la case générique « Factures et justificatifs du mois » (FCI, config/gestion.json › frais › note,
// mots « . ») n'est jamais verte seule. Avant : n'importe quel fichier du mois la rendait verte. Maintenant elle suit les
// débits du mois sur les relevés de la société (jugés par jugerDebitsSociete, api/_banque_societe.js) :
// - un débit du mois « à justifier » depuis plus de 45 jours (délai de COL5) → rouge (manque), même avec des tickets rangés ;
//   plus récent → « à vérifier » (pas encore rouge) ;
// - relevé du compte principal (le 1er de config/fci.json › releves › comptes) qui ne couvre pas le mois, ou débits non lus → « à vérifier » ;
//   les autres comptes (excédent, titres) n'ont un relevé que s'il y a des mouvements : couverts par un relevé (même un relevé
//   plus tard qui reprend un ancien solde antérieur au mois), sinon « présumé sans mouvement » si aucun de leurs virements
//   (comptes[].virements) n'apparaît ce mois sur le compte principal, sinon « à vérifier » ;
// - tous les débits du mois jugés (papier, règle sans facture, décision) → verte, avec la preuve du pointage (autocontrôle).
// Et tout débit qui revient 2 mois de suite (même marchand, nom de la veille de la banque) sans case de collecte dédiée pose
// « nouveau papier à suivre ? » au guichet (clé veille:banque:<marchand> : jamais reposée, la réponse de Franck est gardée ;
// quota du jour de la veille). Règles pures (tests/case-generique.test.js) ; branchées dans api/_gestion.js (debitsSociete,
// etatGestion) et api/_papiers_demandes.js (demandesSeules, chaque nuit, année en cours seulement).
import { fournisseurDuLibelle, questionVeille, resteQuota, MAX_QUESTIONS } from './_papiers_demandes.js';
import { couvert } from './_banque_entrees.js';
import { DELAI_JUSTIFIER, statutJuge, A_CONFIRMER, A_VERIFIER_CONTROLE } from './_banque_juge.js';

export const estGenerique = (doc) => !!doc && /^\/\.\/i?$/.test(String(doc.mots));
const finDuMois = (m) => { const [a, n] = m.split('-').map(Number); return `${m}-${String(new Date(Date.UTC(a, n, 0)).getUTCDate()).padStart(2, '0')}`; };
const fr = (d) => String(d).split('-').reverse().join('/');
const euros = (m) => Number(m).toFixed(2).replace('.', ',') + ' €';
const re = (x) => (x instanceof RegExp ? x : new RegExp(x, 'i'));
// marchand d'un débit : le même nom que la veille de la banque (une seule question pour les deux)
export const marchand = fournisseurDuLibelle;
// débit qui n'appelle pas de question : règle « sans facture », décision de Franck, papier annuel ou contrat (déjà suivis), PayPal
// (pas un marchand : COL5, COL16) ; et tout débit dont la règle du relevé porte piece: false, annuel, contrat ou sansQuestion
// (virements au gérant : loyer du bureau, notes de frais, config/fci.json › releves › regles)
const horsCollecte = (l) => l.statut === 'sans facture' || l.statut === 'décidé' || l.annuel || l.contrat || /paypal/i.test(String(l.libelle || ''));
const regleDe = (l, regles) => (regles || []).find((r) => r && r.re && (!r.comptes || r.comptes.includes(l.compte)) && (!r.sens || r.sens === 'debit') && re(r.re).test(String(l.libelle || '')));
const regleSansQuestion = (r) => !!r && (r.piece === false || !!r.annuel || !!r.contrat || !!r.sansQuestion);
const enRetard = (l, maintenant) => { const t = Date.parse(String(l.date || '') + 'T12:00:00Z'); return Number.isNaN(t) || (maintenant - t) / 86400000 > DELAI_JUSTIFIER + 0.5; };

/** Résumé par mois des débits d'une société (gardé dans etat.banque.generique, compact) et débits récurrents sans case.
 * rcfg = releves de la config de la société ({ comptes: [{ compte, virements? }] }) ; operations = toutes les opérations lues (débits et crédits).
 * precedent = débits de décembre de l'année d'avant (api/_gestion.js › debitsSociete) : seulement pour la paire décembre → janvier.
 * @param {{ lignes: any[], operations?: any[], couverture: { compte: string, du: string, au: string }[], rcfg: any, docs?: any[], an: number|string, societe?: string, maintenant?: number, regles?: any[] | null, precedent?: { debits: any[], lu: boolean, erreur?: string } | null }} o */
export function resumeGenerique({ lignes, operations = [], couverture, rcfg, docs = [], an, societe = '', maintenant = Date.now(), regles = null, precedent = null }) {
  // règles du relevé : celles de chaque compte (limitées à ce compte), puis celles de la société
  const rg = regles || [...((rcfg && rcfg.comptes) || []).flatMap((c) => (c.regles || []).map((r) => ({ ...r, comptes: [c.compte] }))), ...((rcfg && rcfg.regles) || [])];
  const comptes = (rcfg && (rcfg.comptes || (rcfg.compte ? [{ compte: rcfg.compte }] : []))) || [];
  const principal = comptes[0] ? comptes[0].compte : null;
  const mois = /** @type {Record<string, any>} */ ({});
  const debits = (lignes || []).filter((l) => l && l.sens !== 'credit');
  for (let n = 1; n <= 12; n++) {
    const m = `${an}-${String(n).padStart(2, '0')}`, fin = finDuMois(m);
    const etatCompte = (c) => {
      if (couvert((couverture || []).filter((x) => x && x.compte === c.compte && x.du && x.au), `${m}-01`, fin)) return 'couvert';
      if (c.compte === principal || !c.virements) return 'non couvert';
      const v = (operations || []).filter((o) => o && o.compte === principal && String(o.date).slice(0, 7) === m && re(c.virements).test(String(o.libelle || '')));
      return v.length ? `non couvert (${v.length} virement${v.length > 1 ? 's' : ''} avec ce compte sur le ${principal})` : 'présumé sans mouvement';
    };
    const etats = comptes.map((c) => [c.compte, etatCompte(c)]);
    const pc = etats.find(([c]) => c === principal);
    const okPrincipal = !!pc && pc[1] === 'couvert';
    const nonCouverts = !okPrincipal ? [principal || '?'] : etats.filter(([, e]) => /^non couvert/.test(e)).map(([c, e]) => (e === 'non couvert' ? c : `${c} ${e.slice(12)}`));
    const presumes = okPrincipal ? etats.filter(([, e]) => e === 'présumé sans mouvement').map(([c]) => c) : [];
    const ici = debits.filter((l) => String(l.date).slice(0, 7) === m);
    const aj = ici.filter((l) => statutJuge(l) === 'à justifier'), vieux = aj.filter((l) => enRetard(l, maintenant));
    mois[m] = { couvert: okPrincipal && !nonCouverts.length, ...(nonCouverts.length ? { nonCouverts } : {}), ...(presumes.length ? { presumes } : {}), total: ici.length, aJustifier: vieux.length, recents: aj.length - vieux.length, aConfirmer: ici.filter((l) => l.statut === A_CONFIRMER).length, aVerifierControle: ici.filter((l) => l.statut === A_VERIFIER_CONTROLE).length, // 07/12 (COL21) : taux estimé, jamais vert
     
      ...(aj.length ? { exemples: (vieux.length ? vieux : aj).slice(0, 3).map((l) => `${l.libelle} ${euros(l.montant)} le ${fr(l.date)}`) } : {}) };
  }
  // décembre d'avant : seuls ses débits du mois de décembre de l'année précédente comptent (jamais ses mois dans le résumé)
  const dec = ((precedent && precedent.debits) || []).filter((l) => l && l.sens !== 'credit' && String(l.date).startsWith(`${Number(an) - 1}-12`));
  const decembre = precedent ? { decembre: { lu: !!precedent.lu, debits: dec.length, ...(precedent.erreur ? { erreur: precedent.erreur } : {}) } } : {};
  return { mois, maj: new Date(maintenant).toISOString(), recurrents: debitsRecurrents([...dec, ...debits], docs, societe, rg), ...decembre };
}

/** Débits du même marchand sur 2 mois consécutifs, sans case de collecte dédiée (mots d'un document autre que la case générique).
 * Marchands regroupés quand un nom est le début de l'autre (« mondiale » et « mondiale retraite supplementa ») ; la question porte le nom de la
 * veille du dernier débit. @param {any[]} debits @param {any[]} docs @param {string} [societe] @param {any[]} [regles] */
export function debitsRecurrents(debits, docs = [], societe = '', regles = []) {
  const dedies = (docs || []).filter((d) => d && d.mots && typeof d.mots.test === 'function' && !estGenerique(d));
  const parMarchand = new Map();
  for (const l of debits || []) {
    if (!l || l.sens === 'credit' || horsCollecte(l) || !/^\d{4}-\d{2}/.test(String(l.date))) continue;
    if (dedies.some((d) => d.mots.test(l.libelle)) || regleSansQuestion(regleDe(l, regles))) continue;
    const n = marchand(l.libelle);
    if (!n) continue;
    const k = [...parMarchand.keys()].find((x) => n === x || n.startsWith(x + ' ') || x.startsWith(n + ' ')) || n; // « mondiale » et « mondiale retraite … » ensemble, jamais « google cloud » et « google workspace »
    (parMarchand.get(k) || parMarchand.set(k, []).get(k)).push(l);
  }
  const l = [];
  for (const ls of parMarchand.values()) {
    const ms = [...new Set(ls.map((x) => String(x.date).slice(0, 7)))].sort();
    let paire = null;
    for (let i = 1; i < ms.length; i++) { const [a, b] = ms[i - 1].split('-').map(Number); const suiv = b === 12 ? `${a + 1}-01` : `${a}-${String(b + 1).padStart(2, '0')}`; if (ms[i] === suiv) paire = [ms[i - 1], ms[i]]; }
    if (!paire) continue;
    const dernier = ls.filter((x) => String(x.date).slice(0, 7) === paire[1]).pop();
    const n = /** @type {string} */ (marchand(dernier.libelle));
    const qui = societe ? ` sur un compte ${societe}` : '';
    l.push({ cle: `veille:banque:${n}`, fournisseur: n, mois: paire,
      texte: `Débit qui revient chaque mois${qui} : « ${n} » (${paire.map((m) => m.split('-').reverse().join('/')).join(' et ')} ; dernier : ${String(dernier.libelle).slice(0, 60)}, ${euros(dernier.montant)}), sans case de collecte. Nouveau papier à suivre ?` });
  }
  return l.sort((a, b) => b.mois[1].localeCompare(a.mois[1]) || a.fournisseur.localeCompare(b.fournisseur));
}

// Cases génériques d'une société de la config : « groupe|document »
/** @param {any} soc */
export const idsGeneriques = (soc) => new Set(((soc && soc.groupes) || []).flatMap((gr) => (gr.docs || []).filter(estGenerique).map((d) => `${gr.id}|${d.id}`)));

/** Juge les cases mensuelles de la case générique d'après les débits du mois. Pur : renvoie un nouvel état (compte et total recomptés).
 * generique = etat.banque.generique (null : débits non jugés → jamais verte) ; ids = idsGeneriques(soc).
 * @param {any} etat @param {any} generique @param {Set<string>} ids */
export function appliquerCaseGenerique(etat, generique, ids) {
  if (!etat || !Array.isArray(etat.groupes) || !ids || !ids.size) return etat;
  const preuve = (m) => ({ type: 'pointage', lignes: m.total, a_justifier: m.aJustifier + (m.recents || 0), maj: generique.maj || null, ...(m.total ? {} : { releveSansDebit: true }) });
  const juger = (c) => {
    if (!/^\d{4}-\d{2}$/.test(String(c.periode))) return c;
    const m = generique && generique.mois ? generique.mois[c.periode] : null;
    if (m && m.aJustifier) return { ...c, etat: 'manque', generique: true, preuve: preuve(m), motif: `${m.aJustifier} débit${m.aJustifier > 1 ? 's' : ''} du mois à justifier depuis plus de ${DELAI_JUSTIFIER} jours : ${m.exemples.join(' ; ')}${m.aJustifier > 3 ? ' ; …' : ''}` };
    if (c.etat === 'a_venir') return c;
    if (!m) return { ...c, etat: 'a_verifier', generique: true, motif: 'débits du mois non jugés (relevés de la société non lus) : case jamais verte sur un simple fichier' };
    if (!m.couvert) return { ...c, etat: 'a_verifier', generique: true, motif: `débits du mois pas tous lus : relevé du mois manquant (compte${(m.nonCouverts || []).length > 1 ? 's' : ''} ${(m.nonCouverts || []).join(', ') || '?'})` };
    if (m.aConfirmer) return { ...c, etat: 'a_verifier', generique: true, motif: `${m.aConfirmer} débit${m.aConfirmer > 1 ? 's' : ''} rapproché${m.aConfirmer > 1 ? 's' : ''} d'une facture en devise au taux estimé : à confirmer quand la moyenne BCE de l'année sera publiée` };
    if (m.aVerifierControle) return { ...c, etat: 'a_verifier', generique: true, motif: `${m.aVerifierControle} débit${m.aVerifierControle > 1 ? 's' : ''} pris par le nom d'un papier dont le contrôle n'est pas lu (montant non vérifié)` };
    if (m.recents) return { ...c, etat: 'a_verifier', generique: true, motif: `${m.recents} débit${m.recents > 1 ? 's' : ''} à justifier depuis moins de ${DELAI_JUSTIFIER} jours (pas encore rouge) : ${m.exemples.join(' ; ')}` };
    const pres = m.presumes ? ` ; compte${m.presumes.length > 1 ? 's' : ''} ${m.presumes.join(', ')} : présumé sans mouvement (pas de relevé, aucun virement avec ce compte ce mois)` : '';
    return { ...c, etat: 'ok', generique: true, preuve: preuve(m), ...(m.presumes && m.presumes.length ? { presume: true } : {}), motif: (m.total ? `${m.total} débit${m.total > 1 ? 's' : ''} du mois, tous jugés (papier, règle ou décision)` : 'aucun débit ce mois sur les relevés') + pres };
  };
  let change = false;
  const groupes = etat.groupes.map((gr) => {
    const gen = (d) => ids.has(`${gr.id}|${d.id}`);
    if (!(gr.docs || []).some(gen)) return gr;
    const docs = gr.docs.map((d) => (gen(d) ? { ...d, cases: d.cases.map(juger) } : d));
    change = true;
    const compte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 };
    for (const d of docs) for (const c of d.cases) compte[c.etat] = (compte[c.etat] || 0) + 1;
    return { ...gr, docs, compte };
  });
  if (!change) return etat;
  const total = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_classer: 0 };
  for (const gr of groupes) { for (const k of Object.keys(gr.compte)) total[k] = (total[k] || 0) + gr.compte[k]; total.a_classer += (gr.aClasser || []).length; }
  return { ...etat, groupes, total };
}

/** Pose au guichet les questions « nouveau papier à suivre ? » des débits récurrents (clé de la veille : jamais reposée).
 * Quota du jour partagé avec la veille (qg_etat « veille-quota ») ; marchands posés ajoutés à la mémoire de la veille (« veille-banque »).
 * @param {any[]} etats états etatGestion
 * @param {{ poser: (q: any) => Promise<any>, etatLire?: (k: string) => Promise<any>, etatEcrire?: (k: string, v: any) => Promise<any>, quand?: string, max?: number }} o */
export async function poserRecurrents(etats, { poser, etatLire = async () => null, etatEcrire = async () => {}, quand = '', max = MAX_QUESTIONS }) {
  const vus = new Set(), qs = [];
  for (const e of etats || []) for (const r of ((e && e.banque && e.banque.generique && e.banque.generique.recurrents) || [])) if (!vus.has(r.cle)) { vus.add(r.cle); qs.push(r); }
  const bilan = { questions: 0, reste: 0, erreurs: /** @type {string[]} */ ([]) };
  if (!qs.length) return bilan;
  const q = (await etatLire('veille-quota')) || {};
  const permis = resteQuota(q, quand, max), vues = [];
  for (const r of qs.slice(0, permis)) {
    try {
      const x = await poser(questionVeille(r));
      if (x && x.question) vues.push(r.fournisseur); // posée ou déjà là (réponse gardée) ; réponse nulle du guichet : rien
      if (x && x.nouvelle === true) bilan.questions++;
    } catch (e) { bilan.erreurs.push(`question ${r.fournisseur} : ${/** @type {any} */ (e).message}`); }
  }
  bilan.reste = qs.length - Math.min(qs.length, permis);
  // 07/12 (4e relecture) : quota et mémoire écrits APRÈS la dernière question, même si l'heure est passée entre-temps :
  // ils comptent des questions déjà posées ; sans eux, la nuit suivante les reposerait (doublons).
  if (bilan.questions) await etatEcrire('veille-quota', { jour: quand, n: (q.jour === quand ? Number(q.n) || 0 : 0) + bilan.questions });
  const mv = (await etatLire('veille-banque')) || {};
  if (vues.length && Array.isArray(mv.fournisseurs)) await etatEcrire('veille-banque', { ...mv, fournisseurs: [...new Set([...mv.fournisseurs, ...vues])].slice(-20000) });
  return bilan;
}
