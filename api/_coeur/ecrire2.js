// Refonte agenda (lot 1a) — les éléments d'une attente gardés dans la base (qg_relances.elements), plus dans les Notes Notion.
// Spécifications techniques § 2.1 (migration des attentes Notion vers `elements`) ; cahier des charges REL4 ; règles F1 à F6
// de api/_fermeture.js. Test : tests/migration-elements.test.js (fausse base, faux Notion, aucune vraie donnée).
//
// Un élément stocké : { libelle, mots, type, etat: 'ouvert' | 'coche' | 'tache' | 'a_envoyer', preuve: texte | null, le: AAAA-MM-JJ | null }.
// Étapes de la migration (§ 2.1) : 1 copie de la base de moins de 26 h (porte d'écriture donnée par l'appelant) ; 2 lecture des
// attentes Notion ouvertes (titre et Notes) ; 3 rapprochement par notion_id ; 4 essai à blanc = rapport seul ; 5 écriture par
// paquets de 20, relançable sans dégât, drapeau qg_etat « migration-elements » posé à la fin ; 6 bascule (api/_fermeture.js lit
// et écrit `elements`) ; 7 comparaison avant / après ; 8 retour arrière (retourElements).
// Écart assumé avec le § 2.1 (relecture du 07/12) : « n'écrit que si elements est vide » devient « n'écrit que pour AJOUTER » :
// une attente déjà remplie (créée après la mise en ligne) reçoit aussi les éléments réglés que ses Notes disent (coche à la main
// par Claude, modifier_relance) et les éléments d'un titre changé ; jamais un élément réglé ne redevient ouvert, jamais rien
// n'est retiré. La fusion (fusionner) sert aussi à chaque passage de la fermeture : un titre changé ou une coche écrite dans
// les Notes après la bascule n'est jamais perdue, et un élément ajouté au titre empêche la fermeture tant qu'il n'est pas réglé.
// NON COUVERT ICI : les attentes présentes d'un seul côté sont listées dans le rapport (la fermeture continue de les traiter
// comme avant, par leurs Notes) ; la question « rang 2, étalée » du § 4.5 attend la file des questions (QUE2 à QUE5, lot 1a) ;
// REL10 (documents attendus d'un dossier) est au lot 1b ; un libellé qui contient « — » est coupé par les Notes (déjà avant).
import { elementsDe, reglesDansNotes } from '../_fermeture.js';

export const DRAPEAU = 'migration-elements';
export const PAQUET = 20;
const REGLES = new Set(['coche', 'tache', 'a_envoyer']);
const sansAcc = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ouvert = (e) => ({ libelle: e.libelle, mots: e.mots, type: e.type, etat: 'ouvert', preuve: null, le: null });
const vide = (els) => !Array.isArray(els) || !els.length;
// drapeau posé par la migration (et pas par un retour arrière)
export const migre = (d) => !!(d && !d.retour);

// Éléments d'une nouvelle attente : « Qui : A, B et C » → A, B, C ; sinon un seul élément = l'objet entier (§ 2.1).
export function elementsInitiaux(objet) {
  return elementsDe(objet).elements.map(ouvert);
}

// Preuve écrite dans une ligne de Notes (« ☑ libellé — preuve (jj/mm) » ; « ➜ libellé — tâche : … »).
function preuvesDansNotes(notes) {
  const out = new Map();
  for (const l of String(notes || '').split('\n')) {
    const x = l.trim().match(/^(☑|➜)\s*(.+?)\s+—\s+(.*)$/);
    if (x) out.set(sansAcc(x[2]), x[3].trim().slice(0, 200));
  }
  return out;
}

// Étape 2 : une attente Notion (titre + Notes) → ses éléments, déjà réglés si les Notes le disent.
// Une ligne des Notes qui ne correspond à aucun élément du titre est comptée à part (orphelines), jamais perdue en silence.
export function elementsDepuisNotion(r) {
  const etats = reglesDansNotes(r.notes), preuves = preuvesDansNotes(r.notes);
  const elements = elementsInitiaux(r.dossier).map((e) => {
    const k = sansAcc(e.libelle), etat = etats.get(k);
    return etat ? { ...e, etat, preuve: preuves.get(k) || null } : e;
  });
  const vus = new Set(elements.map((e) => sansAcc(e.libelle)));
  return { elements, orphelines: [...etats.keys()].filter((k) => !vus.has(k)).length };
}

// Fusion (pure) : éléments de la base + éléments lus dans Notion. Seulement des ajouts : un élément absent est ajouté ouvert
// (ou réglé si les Notes le disent) ; un élément ouvert que les Notes disent réglé devient réglé ; un réglé ne redevient jamais ouvert.
export function fusionner(stock, depuisNotion) {
  const out = (Array.isArray(stock) ? stock : []).map((e) => ({ ...e }));
  const parLib = new Map(out.map((e, i) => [sansAcc(e.libelle), i]));
  for (const n of depuisNotion || []) {
    const i = parLib.get(sansAcc(n.libelle));
    if (i == null) { parLib.set(sansAcc(n.libelle), out.length); out.push({ ...n }); }
    else if (!REGLES.has(out[i].etat) && REGLES.has(n.etat)) out[i] = { ...out[i], etat: n.etat, preuve: n.preuve || null };
  }
  return out;
}
const pareil = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const compter = (els) => ({ elements: els.length, regles: els.filter((e) => REGLES.has(e.etat)).length });

// Étapes 3 et 4 (pure) : rapprochement par notion_id et rapport. notion = attentes Notion ouvertes ; base = qg_relances ouvertes.
// cible = ce que la base doit contenir ; a_ecrire = la base n'a pas encore tout (vide, ou un élément / une coche manque).
/** @param {{ notion?: any[], base?: any[] }} o */
export function planMigration({ notion = [], base = [] }) {
  const parNotion = new Map(base.filter((x) => x.notion_id).map((x) => [x.notion_id, x]));
  const ids = new Set(notion.map((r) => r.id));
  const paires = [], seulNotion = [], sansElement = [];
  for (const r of notion) {
    const rc = parNotion.get(r.id);
    if (!rc) { seulNotion.push({ notion_id: r.id, objet: r.dossier || '' }); continue; }
    const { elements, orphelines } = elementsDepuisNotion(r);
    const cible = fusionner(rc.elements, elements);
    if (!cible.length) { sansElement.push({ id: rc.id, objet: rc.objet }); continue; } // titre sans mot utile : rien à écrire
    paires.push({ id: rc.id, notion_id: r.id, objet: rc.objet, notion: elements, cible, orphelines, a_ecrire: !pareil(cible, rc.elements) });
  }
  const seulBase = base.filter((x) => !x.notion_id || !ids.has(x.notion_id)).map((x) => ({ id: x.id, objet: x.objet }));
  return {
    paires, seulNotion, seulBase, sansElement,
    rapport: {
      attentes: paires.length, a_ecrire: paires.filter((p) => p.a_ecrire).length, deja_a_jour: paires.filter((p) => !p.a_ecrire).length,
      ...compter(paires.flatMap((p) => p.cible)), orphelines: paires.reduce((n, p) => n + p.orphelines, 0),
      seul_notion: seulNotion.length, seul_base: seulBase.length, sans_element: sansElement.length
    }
  };
}

// Étape 7 (pure) : après l'écriture, chaque attente de la base contient tout ce que Notion dit (mêmes éléments, mêmes réglés au
// moins) : relue dans la base, la fusion avec Notion n'ajoute plus rien. Une coche faite depuis par la fermeture n'est pas un écart.
export function comparerMigration(paires, baseApres) {
  const parId = new Map(baseApres.map((x) => [x.id, x]));
  const ecarts = [];
  for (const p of paires) {
    const rc = parId.get(p.id);
    if (!rc) { ecarts.push(`${p.objet} : absente de la base après l'écriture`); continue; }
    const stock = Array.isArray(rc.elements) ? rc.elements : [];
    if (!pareil(fusionner(stock, p.notion), stock)) {
      const a = compter(p.notion), b = compter(stock);
      ecarts.push(`${p.objet} : ${a.elements} élément(s) dont ${a.regles} réglé(s) dans Notion, ${b.elements} dont ${b.regles} dans la base`);
    }
  }
  return { ok: !ecarts.length, ecarts };
}

// Étapes 1 à 7. ecrire = false : essai à blanc (rapport seul, rien écrit, aucune porte). ecrire = true : au plus `paquet`
// attentes écrites par appel (moins de 60 s), à relancer tant que `restantes` > 0 ; drapeau posé seulement quand tout est
// écrit ET que la comparaison est bonne. lireNotion() = attentes Notion ouvertes (api/_relances.js openRelances) ;
// colonne() = la base a-t-elle la colonne `elements` (sinon : rien écrit, ligne SQL à coller, api/_schema.js PLUS_TARD).
/** @param {{ base: any, lireNotion: () => Promise<any[]>, ecrire?: boolean, paquet?: number, porte?: (() => Promise<any>) | null, colonne?: (() => Promise<boolean>) | null, aujourdhui?: string | null }} o */
export async function migrerElements({ base, lireNotion, ecrire = false, paquet = PAQUET, porte = null, colonne = null, aujourdhui = null }) {
  const aLaColonne = colonne ? await colonne() : null;
  if (ecrire) {
    if (typeof porte !== 'function') throw new Error('écriture refusée : porte de la sauvegarde (26 h) non donnée');
    if (aLaColonne === false) throw new Error('écriture refusée : la base n’a pas la colonne qg_relances.elements (ligne SQL à coller, tâche « Ajouter la colonne elements »)');
    await porte(); // étape 1 : sauvegarde de moins de 26 h, sinon erreur 423 et rien n'est écrit
  }
  const notion = await lireNotion();
  const plan = planMigration({ notion, base: await base.lire('qg_relances', { statut: 'ouverte' }) });
  const drapeau = ((await base.etats(DRAPEAU))[''] || null);
  if (!ecrire) return { essai: true, colonne: aLaColonne, drapeau, ...plan.rapport, seul_notion: plan.seulNotion, seul_base: plan.seulBase, sans_element: plan.sansElement };
  const a = plan.paires.filter((p) => p.a_ecrire), erreurs = [];
  let ecrites = 0;
  for (const p of a.slice(0, paquet)) {
    try {
      const rc = await base.un('qg_relances', 'id', p.id); // relue juste avant : une coche faite entre-temps est gardée
      if (!rc) continue;
      const cible = fusionner(rc.elements, p.notion);
      if (!pareil(cible, rc.elements)) { await base.modifier('qg_relances', p.id, { elements: cible }, rc.version); ecrites++; }
    } catch (e) { erreurs.push(`${p.objet} : ${String(e.message).slice(0, 120)}`); }
  }
  const restantes = Math.max(0, a.length - paquet) + erreurs.length;
  if (restantes) return { essai: false, ecrites, restantes, erreurs, drapeau };
  const cmp = comparerMigration(plan.paires, await base.lire('qg_relances', { statut: 'ouverte' }));
  if (!cmp.ok) return { essai: false, ecrites, restantes: 0, drapeau, arret: true, ecarts: cmp.ecarts };
  const nouveau = { le: aujourdhui, ...plan.rapport };
  if (!migre(drapeau)) await base.etatEcrire(DRAPEAU, nouveau);
  return { essai: false, ecrites, restantes: 0, drapeau: migre(drapeau) ? drapeau : nouveau, ok: true };
}

// Étape 8 : retour arrière. Les éléments réglés depuis la bascule sont recopiés dans les Notes Notion (même format « ☑ » / « ➜ »,
// relu par reglesDansNotes : rien n'est perdu), puis `elements` est vidé. Le drapeau devient { retour } : dès cet instant, la
// fermeture repasse entièrement par les Notes (attentesAVoir), même avant que l'ancien api/_fermeture.js soit remis (retour du
// commit, à faire ensuite). Une attente sans fiche Notion garde ses éléments (listée dans sans_notion) : rien n'est effacé
// sans copie. Écriture refusée sans sauvegarde de moins de 26 h. ecrire = false : liste seulement ce qui serait recopié.
/** @param {{ base: any, lireNotion: () => Promise<any[]>, ecrireNotes: (notionId: string, lignes: string[]) => Promise<any>, ecrire?: boolean, porte?: (() => Promise<any>) | null, aujourdhui?: string | null }} o */
export async function retourElements({ base, lireNotion, ecrireNotes, ecrire = false, porte = null, aujourdhui = null }) {
  if (ecrire) { if (typeof porte !== 'function') throw new Error('retour refusé : porte de la sauvegarde (26 h) non donnée'); await porte(); }
  const notes = new Map((await lireNotion()).map((r) => [r.id, reglesDansNotes(r.notes)]));
  if (ecrire) await base.etatEcrire(DRAPEAU, { retour: aujourdhui || true }); // la fermeture repasse par les Notes tout de suite
  const lignes = [];
  for (const rc of await base.lire('qg_relances', { statut: 'ouverte' })) {
    if (vide(rc.elements)) continue;
    const deja = (rc.notion_id && notes.get(rc.notion_id)) || new Map();
    const a = rc.elements.filter((e) => REGLES.has(e.etat) && !deja.has(sansAcc(e.libelle)))
      .map((e) => `${e.etat === 'coche' ? '☑' : '➜'} ${e.libelle} — ${e.preuve || (e.etat === 'coche' ? 'réglé' : 'tâche')}`);
    lignes.push({ id: rc.id, notion_id: rc.notion_id || null, objet: rc.objet, lignes: a });
    if (!ecrire || !rc.notion_id) continue;
    if (a.length) await ecrireNotes(rc.notion_id, a);
    await base.modifier('qg_relances', rc.id, { elements: null }, rc.version);
  }
  return { essai: !ecrire, attentes: lignes.length, recopiees: lignes.reduce((n, x) => n + (x.notion_id ? x.lignes.length : 0), 0), sans_notion: lignes.filter((x) => !x.notion_id && x.lignes.length).map((x) => x.objet), detail: lignes };
}

// Nouvelle attente (creerRelance) : `elements` rempli à la création, quelle que soit l'entrée. Une base qui n'a pas encore la
// colonne (ligne SQL à coller, api/_schema.js PLUS_TARD) refuse : l'attente reste créée, `elements` vide, et la migration la
// remplira. Jamais d'erreur rendue à l'appelant.
export async function remplirElements(base, r) {
  if (!r || !vide(r.elements)) return r;
  try { return await base.modifier('qg_relances', r.id, { elements: elementsInitiaux(r.objet) }); } catch (e) { console.error('éléments de l’attente non écrits', e.message); return r; }
}

// Bascule (étape 6) : élément évalué par api/_fermeture.js → forme stockée. Une preuve partielle (« probable ») reste ouverte.
export function versStocke(e, aujourdhui) {
  const regle = REGLES.has(e.etat);
  return { libelle: e.libelle, mots: e.mots, type: e.type, etat: regle ? e.etat : 'ouvert',
    preuve: regle ? String((e.preuve && e.preuve.texte) || e.preuve || e.titre || 'noté dans les Notes').slice(0, 200) : null,
    le: regle ? (e.le || aujourdhui || null) : null };
}

// Garde de la bascule (pure, utilisée par api/_fermeture.js passerAttentes) : attentes Notion ouvertes → celles que la fermeture
// regarde, et comment.
//  - retour arrière en cours (drapeau { retour }) ou attente sans copie dans la base : comme avant, par ses Notes (pas de rc_id) ;
//  - copie dans la base à `elements` vide et pas encore de drapeau : sautée (rien coché, aucun brouillon préparé à tort) ;
//  - sinon : éléments = base + Notion fusionnés (titre changé, coche écrite dans les Notes : jamais perdues), rc_id pour l'écriture ;
//    un élément encore ouvert que le titre ne cite plus est laissé de côté (titre corrigé ou raccourci : le titre fait foi, comme avant).
// RET3 (G54, C91) : organisation lue dans le cœur = la liste des attentes à revoir vient du cœur, sous la forme d'une ligne de la base Notion
// (api/_relances.js relance()) pour garder la fermeture telle quelle ; id = l'ancien id Notion s'il existe (marques « vues »,
// preuves refusées et lignes « Fait seul » d'avant gardées), sinon l'id du cœur. @param {any} rc ligne qg_relances ouverte
export function ligneDuCoeur(rc) {
  return { id: rc.notion_id || rc.id, dossier: rc.objet || '', contact: rc.contact || null, statut: (rc.nb_relances || 0) > 0 ? 'Relancé' : 'En attente', canal: null,
    envoye_le: rc.envoye_le || null, prochaine_relance: rc.prochaine || null, nombre_relances: rc.nb_relances || 0, projet: null, notes: '', lien: null, lienQG: '',
    cree_le: rc.cree_le ? String(rc.cree_le).slice(0, 10) : null, rc_id: rc.id, notion_id: rc.notion_id || null };
}
export function attentesAVoir(ouvertes, baseOuvertes, drapeau) {
  if (drapeau && drapeau.retour) return ouvertes;
  const parNotion = new Map(baseOuvertes.filter((x) => x.notion_id).map((x) => [x.notion_id, x]));
  const parId = new Map(baseOuvertes.map((x) => [String(x.id), x])); // RET3 (G3 de la relecture) : attente née dans le cœur, sans copie Notion
  return ouvertes.flatMap((r) => {
    const rc = (r.rc_id && parId.get(String(r.rc_id))) || parNotion.get(r.id) || parId.get(String(r.id));
    if (!rc) return [r];
    if (vide(rc.elements) && !migre(drapeau)) return [];
    const titre = elementsDepuisNotion(r).elements, cites = new Set(titre.map((e) => sansAcc(e.libelle)));
    const els = fusionner((rc.elements || []).filter((e) => REGLES.has(e.etat) || cites.has(sansAcc(e.libelle))), titre);
    return [{ ...r, elements: els.length ? els : null, elements_base: Array.isArray(rc.elements) ? rc.elements : null, rc_id: rc.id, conversation_id: rc.conversation_id || null }]; // fil : étape 1 de REL1
  });
}

// Branchement réel (GET /api/home?op=garde&quoi=migration-elements&mode=…, robot retiré le 22/12/2026, travail fini le 08/12) :
// essai (rapport seul) | ecrire (un paquet par appel) | retour-essai (liste) | retour (étape 8). Notes Notion écrites par
// api/_cascade.js changerRelance (jamais un PATCH direct), sans dominos ; une ligne vide en tête : chaque ligne commence par ☑ / ➜.
// La porte des 26 h (api/_porte.js) est donnée par api/home.js. La colonne se voit sur une ligne lue (PostgREST rend toutes les colonnes).
/** @param {{ mode?: string, porte?: (() => Promise<any>) | null }} [o] */
export async function migrationServeur({ mode = 'essai', porte = null } = {}) {
  const { coeurActif } = await import('./robots.js');
  if (!coeurActif()) return { ok: false, message: 'cœur non branché : rien à migrer' };
  // RET3 (C91, M-a de la 2e relecture) : permise en temps 1 (Notion encore écrit) ; refusée en temps 2 seulement (copie coupée)
  if ((await import('./copieNotion.js')).sansNotion()) return { ok: false, message: 'copie Notion coupée (RET3, C91, temps 2) : les Notes Notion ne sont plus lues ni écrites ; les éléments vivent dans le cœur' };
  const k = (await import('./index.js')).coeur({ qui: 'migration' });
  const { openRelances } = await import('../_relances.js');
  const { jourParis } = await import('./dates.js');
  const colonne = async () => { const l = await k.base.lire('qg_relances', {}); return l.length ? 'elements' in l[0] : false; }; // aucune ligne : on ne sait pas = refus
  if (mode === 'essai' || mode === 'ecrire') return { ok: true, mode, ...(await migrerElements({ base: k.base, lireNotion: openRelances, ecrire: mode === 'ecrire', porte, colonne, aujourdhui: jourParis() })) };
  if (mode === 'retour-essai' || mode === 'retour') {
    const { changerRelance } = await import('../_cascade.js');
    const ecrireNotes = (id, lignes) => changerRelance(id, 'notes', { notes: '\n' + lignes.join('\n'), dominos: false });
    return { ok: true, mode, ...(await retourElements({ base: k.base, lireNotion: openRelances, ecrireNotes, ecrire: mode === 'retour', porte, aujourdhui: jourParis() })) };
  }
  throw Object.assign(new Error('mode inconnu : essai, ecrire, retour-essai ou retour'), { status: 400 });
}

// REL3 (spec § 4.10) : « Oui » à la question sur UN élément d'une attente qui en a plusieurs → cet élément seul est coché
// (preuve « confirmé à la question ») ; l'attente se ferme (fermer) seulement quand tous ses éléments sont réglés.
// Relecture du 07/12 : jamais « Oui sur A » = toute l'attente fermée. Base sans éléments (retour arrière, remplissage raté) :
// les éléments sont repris du titre ; un élément absent de la base (titre changé) y est ajouté, coché : le Oui n'est jamais perdu.
export async function cocherElement({ base, action, jour, fermer }) {
  const rc = await base.un('qg_relances', 'id', action.relance);
  if (!rc || rc.statut !== 'ouverte') return { rien: true };
  const els = Array.isArray(rc.elements) && rc.elements.length ? rc.elements : elementsInitiaux(rc.objet || '');
  const cle = sansAcc(action.element).trim();
  const coche = (e) => ({ ...e, etat: 'coche', preuve: 'confirmé à la question', le: jour || null });
  const trouve = els.some((e) => sansAcc(e.libelle).trim() === cle);
  const neufs = trouve ? els.map((e) => (sansAcc(e.libelle).trim() === cle ? coche(e) : e))
    : [...els, coche({ libelle: String(action.element), mots: [], type: 'reponse' })];
  await base.modifier('qg_relances', rc.id, { elements: neufs }, rc.version);
  return neufs.every((e) => REGLES.has(e.etat)) ? fermer() : { coche: action.element };
}
