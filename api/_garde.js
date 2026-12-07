// Garde de l'appli (04/12, bonnes pratiques 6.5 et 6.3) : sauvegarde de la base et alerte quand un robot échoue.
// Appelé seulement par les robots GitHub (jeton signé, vérifié dans home.js par vientDeGithub), op=garde.
//  - quoi=sauvegarde : une page (1 000 lignes) d'une table du cœur ; le robot `sauvegarde` les met bout à bout
//    et garde le fichier 90 jours dans GitHub (gratuit). Aucun secret n'en sort (jetons et mots de passe retirés).
//  - quoi=alerte : un robot a échoué (ou l'appli ne répond plus après une mise en ligne) → une tâche du jour pour
//    Franck, une seule par robot et par jour, avec le lien du passage raté, + une ligne de journal.
import { DEMANDES } from './_config.js';
export const TABLES_SAUVEGARDE = ['qg_taches', 'qg_relances', 'qg_questions', 'qg_dossiers', 'qg_historique', 'qg_mails_suivis', 'qg_etat', 'qg_pieces']; // 05/12 : + fiches des pièces (choix de Franck dedans)
export const PAGE = 1000;
const SECRET = /token|jeton|secret|password|mot_?de_?passe|refresh|access|cle_?api|apikey|authorization|cookie/i;

// Retire de la sauvegarde toute valeur qui ressemble à un secret (clé ou nom de champ).
export function sansSecrets(v, profondeur = 0) {
  if (profondeur > 8 || v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map((x) => sansSecrets(x, profondeur + 1));
  const o = {};
  for (const [k, x] of Object.entries(v)) o[k] = SECRET.test(k) ? '[retiré]' : sansSecrets(x, profondeur + 1);
  return o;
}
// qg_etat : une ligne dont la clé parle d'un jeton est retirée entière.
export const ligneGardee = (table, l) => !(table === 'qg_etat' && SECRET.test(String(l.cle || '')));

export async function pageSauvegarde(table, page = 0, lire = lireSupabase) {
  if (!TABLES_SAUVEGARDE.includes(table)) throw new Error('table inconnue : ' + table);
  const n = Math.max(0, Math.floor(Number(page) || 0));
  const lignes = await lire(table, n * PAGE, PAGE);
  return { table, page: n, lignes: lignes.filter((l) => ligneGardee(table, l)).map((l) => sansSecrets(l)), fin: lignes.length < PAGE };
}

async function lireSupabase(table, debut, nombre) {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const cle = (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  if (!url || !cle) throw new Error('base pas branchée');
  const r = await fetch(`${url}/rest/v1/${table}?select=*&order=${table === 'qg_etat' ? 'cle' : 'id'}.asc`, {
    headers: { apikey: cle, Authorization: 'Bearer ' + cle, Range: `${debut}-${debut + nombre - 1}`, 'Range-Unit': 'items' }
  });
  if (!r.ok && r.status !== 206 && r.status !== 416) throw new Error(`base ${r.status}`);
  return r.status === 416 ? [] : r.json();
}

// Vrai schéma de la base (tables qg_*, colonnes, fonctions rpc et paramètres), lu dans la description OpenAPI publiée par la base.
export async function schemaEnLigne(lire = lireOpenapi) {
  const { schemaDepuisOpenapi } = await import('./_schema.js');
  return schemaDepuisOpenapi(await lire());
}
async function lireOpenapi() {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const cle = (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  if (!url || !cle) throw new Error('base pas branchée');
  const r = await fetch(`${url}/rest/v1/`, { headers: { apikey: cle, Authorization: 'Bearer ' + cle, Accept: 'application/openapi+json' } });
  if (!r.ok) throw new Error(`schéma ${r.status}`);
  return r.json();
}

// Texte complet des fonctions qg_* de la vraie base (fonction qg_definitions, créée le 04/12) : comparé chaque nuit
// à docs/fonctions-memoire.sql par le robot de sauvegarde (scripts/comparer-fonctions.mjs).
export async function definitionsEnLigne() {
  const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const cle = (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
  if (!url || !cle) throw new Error('base pas branchée');
  const r = await fetch(`${url}/rest/v1/rpc/qg_definitions`, { method: 'POST', headers: { apikey: cle, Authorization: 'Bearer ' + cle, 'Content-Type': 'application/json' }, body: '{}' });
  if (!r.ok) throw new Error(`définitions ${r.status}`);
  return r.json();
}

// Texte de la tâche d'alerte (pur, testé).
export function texteAlerte({ robot, lien, quand }) {
  const nom = String(robot || 'robot').slice(0, 60);
  return {
    titre: `Robot « ${nom} » en panne : le faire réparer par Claude`,
    detail: `Passage raté le ${String(quand || '?').replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$3/$2/$1')}${lien ? ' · ' + lien : ''}. Dire à Claude : « répare le robot ${nom} ».`.slice(0, 200),
    source_id: `alerte:${nom}:${String(quand || '').slice(0, 10)}`
  };
}

// 04/12 : l'alerte se ferme toute seule quand le robot remarche (avant : la tâche « en panne » restait après un passage réussi)
export function alertesAFermer(taches, robot) {
  const titre = texteAlerte({ robot, lien: '', quand: '' }).titre;
  return (taches || []).filter((t) => t.statut === 'ouverte' && t.source === 'garde' && t.titre === titre);
}
export async function retabli({ robot }) {
  const { coeurActif } = await import('./_coeur/robots.js');
  if (!coeurActif()) return { ok: true, fermees: 0 };
  const k = (await import('./_coeur/index.js')).coeur({ qui: 'garde' });
  const { copierTache } = await import('./_coeur/miroir.js');
  const a = alertesAFermer(await k.base.lire('qg_taches', { statut: 'ouverte' }), robot);
  for (const t of a) { const r = await k.terminerTache(t.id); await copierTache(r && r.tache, 'faite').catch(() => {}); }
  return { ok: true, fermees: a.length };
}

export async function alerte({ robot, lien }) {
  const quand = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const t = texteAlerte({ robot, lien, quand });
  const { coeurActif } = await import('./_coeur/robots.js');
  if (coeurActif()) try {
    const k = (await import('./_coeur/index.js')).coeur({ qui: 'garde' });
    const r = await k.creerTache({ titre: t.titre, detail: t.detail, date: quand, source: 'garde', source_id: t.source_id, forcer: true });
    if (r && r.action === 'cree' && r.tache) {
      const { copierTache } = await import('./_coeur/miroir.js');
      const n = await copierTache(r.tache, 'creee').catch(() => null);
      if (n && n.id) await k.base.modifier('qg_taches', r.tache.id, { notion_id: n.id }).catch(() => {});
    }
  } catch (e) { console.warn('alerte robot', e.message); } // déjà créée aujourd'hui (clé unique) : rien de plus
  const { noterJournal } = await import('./_coeur/guichetProd.js');
  await noterJournal({ type: 'Activité', titre: `⚠ ${t.titre}`, resume: t.detail }).catch(() => {});
  return { ok: true, ...t };
}

// 07/12 (COL19) : colonnes « plus tard » (api/_schema.js › PLUS_TARD) : une tâche par colonne absente, avec la ligne SQL ;
// tâche déjà ouverte : texte mis à jour (jamais une 2e) ; colonne créée : tâche fermée. k : { taches, creer, modifier, terminer }.
/** @param {Array<{ table: string, colonne: string, sql: string }>} manques @param {any} [k] */
export async function suivreColonnes(manques, k = null) {
  const { PLUS_TARD, tacheColonne } = await import('./_schema.js');
  if (!k) {
    const { coeurActif } = await import('./_coeur/robots.js');
    if (!coeurActif()) return { creees: 0, maj: 0, fermees: 0 };
    const c = (await import('./_coeur/index.js')).coeur({ qui: 'garde' });
    k = { taches: () => c.base.lire('qg_taches', { statut: 'ouverte' }), creer: (t) => c.creerTache({ ...t, date: new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date()), source: 'garde', forcer: true }), modifier: (id, x) => c.base.modifier('qg_taches', id, x), terminer: (id) => c.terminerTache(id) };
  }
  const ouvertes = ((await k.taches()) || []).filter((t) => t.statut === 'ouverte' && t.source === 'garde' && /^colonne:/.test(String(t.source_id || '')));
  const n = { creees: 0, maj: 0, fermees: 0 };
  const voulues = manques.map(tacheColonne);
  for (const t of voulues) {
    const deja = ouvertes.filter((o) => o.source_id === t.source_id);
    if (!deja.length) { await k.creer(t); n.creees++; continue; }
    if (deja[0].detail !== t.detail || deja[0].titre !== t.titre) { await k.modifier(deja[0].id, { titre: t.titre, detail: t.detail }); n.maj++; }
    for (const x of deja.slice(1)) { await k.terminer(x.id); n.fermees++; } // une 2e venue d'ailleurs : fermée
  }
  const suivies = new Set(Object.entries(PLUS_TARD).flatMap(([t, cols]) => Object.keys(cols).map((c) => `colonne:${t}.${c}`)));
  for (const o of ouvertes) if (suivies.has(o.source_id) && !voulues.some((t) => t.source_id === o.source_id)) { await k.terminer(o.id); n.fermees++; }
  return n;
}

// 04/12 (récépissé du greffe jamais demandé pendant 1 mois) : chaque nuit, les papiers attendus qu'on n'a jamais
// demandés (aucun mail envoyé qui en parle) deviennent UNE tâche du jour pour Franck, avec la liste.
/** @param {any[]} etats états etatGestion @returns {string[]} */
// 04/12 : aussi les papiers demandés il y a plus de 30 jours et toujours pas reçus (compte courant Freeriders demandé le 27/10)
// 04/12 (audit) : les états ont « societe » (pas « id ») ; une ligne par document (les mois regroupés) ;
// un papier des SCI de Chelsy aussi suivi dans « Sociétés (contrôle) » (doc.memeQue) n'est listé qu'une fois
export function papiersJamaisDemandes(etats, auj = new Date().toISOString().slice(0, 10)) {
  const NON_SUIVIS = new Set((DEMANDES.sci2072 || []).filter((s) => s.suivi === false).map((s) => s.groupe));
  const entrees = [], limite = new Date(Date.parse(auj) - 30 * 864e5).toISOString().slice(0, 10);
  const jj = (x) => String(x).split('-').reverse().join('/');
  for (const d of etats || []) {
    const sid = d && (d.societe || d.id);
    for (const g of (d && d.groupes) || []) for (const doc of g.docs || []) {
      if (sid === 'participations' && NON_SUIVIS.has(g.id)) continue; // 06/12 : société plus suivie (Boost Invest, config/demandes.json)
      const base = `${d.nom} · ${sid === 'participations' ? g.nom + ' · ' : ''}${doc.nom}`;
      const parSuite = new Map(); // même suite (« à récupérer toi-même… ») → périodes regroupées
      for (const c of doc.cases || []) {
        let suite = null;
        if (c.aDemander) suite = doc.collecte === 'toi' ? ` : à récupérer toi-même (${doc.ou || '?'})` : '';
        else if (c.malAdresse) suite = ` : demandé à ${c.demande.a || '?'} le ${jj(c.demande.date)}, mais ${c.malAdresse}`;
        else if ((c.etat === 'manque' || c.etat === 'introuvable') && c.demande && String(c.demande.date) < limite) suite = ` : demandé le ${jj(c.demande.date)}, pas reçu → relancer`;
        if (suite === null) continue;
        if (!parSuite.has(suite)) parSuite.set(suite, []);
        if (c.periode && !/^\d{4}$/.test(c.periode)) parSuite.get(suite).push(c.periode);
      }
      for (const [suite, periodes] of parSuite) entrees.push({ texte: `${base}${periodes.length ? ' (' + periodes.join(', ') + ')' : ''}${suite}`, sid, cle: `${g.id}|${doc.id}`, memeQue: doc.memeQue });
    }
  }
  const dansControle = new Set(entrees.filter((e) => e.sid === 'participations').map((e) => e.cle));
  return entrees.filter((e) => !(e.sid !== 'participations' && e.memeQue && dansControle.has(e.memeQue))).map((e) => e.texte);
}
/** @param {string[]} liste @param {string} quand @param {string | number} [an] */
export function textePapiers(liste, quand, an = '') {
  // 04/12 (audit) : plus de coupure au milieu d'une ligne : on s'arrête à une ligne entière et on dit « … et N autres »
  const fin = '. Dire à Claude : « prépare les demandes des papiers manquants ».', MAX = 1000, pris = [];
  for (let i = 0; i < liste.length; i++) {
    const reste = liste.length - i - 1;
    if (([...pris, liste[i]].join(' ; ') + (reste ? ` ; … et ${reste} autres` : '') + fin).length > MAX) break;
    pris.push(liste[i]);
  }
  const n = liste.length - pris.length;
  return {
    titre: `${an ? an + ' : ' : ''}${liste.length} papier${liste.length > 1 ? 's' : ''} à demander, relancer ou récupérer (brouillons par Claude)`,
    detail: pris.join(' ; ') + (n ? `${pris.length ? ' ; ' : ''}… et ${n} autre${n > 1 ? 's' : ''}` : '') + fin,
    source_id: `papiers:${an ? an + ':' : ''}${String(quand || '').slice(0, 10)}`
  };
}
// 04/12 (audit) : lecture incomplète (OneDrive, décisions, mails envoyés, recherche partout) → pas de tâche (sinon tout « à demander » à tort)
export function lecturesIncompletes(etats) {
  const l = [];
  for (const d of etats || []) {
    const nom = (d && (d.nom || d.societe)) || '?';
    if (!d || d.erreur) { l.push(`${nom} : ${(d && d.erreur) || 'illisible'}`); continue; }
    for (const e of d.erreursLecture || []) l.push(`${nom} : ${e}`);
    if (d.verifDemandes && d.verifDemandes.erreur) l.push(`${nom} : mails envoyés illisibles (${d.verifDemandes.erreur})`);
    if (d.verifPartout && d.verifPartout.erreur) l.push(`${nom} : recherche dans tout OneDrive en échec (${d.verifPartout.erreur})`);
  }
  return l;
}
// 05/12 (COL4, faille : 11 fichiers perso non classés depuis mai, jamais signalés ; cases « à vérifier » FCI laissées
//   à deviner) : chaque nuit, les fichiers « à classer » et les cases « à vérifier » des 4 deviennent UNE tâche
//   « à trancher » pour Claude (preuve sur le relevé ou le fichier, puis decider_gestion). Une ligne par document.
/** @param {any[]} etats états etatGestion @returns {string[]} */
export function aTrancherGestion(etats) {
  const l = [];
  for (const d of etats || []) {
    // 05/12 (COL5) : débits de la banque sans papier ni décision (FCI, Chelsy)
    const aj = (d && d.banque && d.banque.aJustifier) || [];
    if (aj.length) l.push(`${d.nom} · banque : ${aj.length} débit${aj.length > 1 ? 's' : ''} à justifier (${aj.slice(0, 3).map((x) => `${x.date.split('-').reverse().join('/')} ${x.libelle.slice(0, 30)} ${x.montant} €`).join(', ')}${aj.length > 3 ? ', …' : ''})`);
    // 06/12 (COL12) : entrées d'argent inconnues = question obligatoire
    const eq = (d && d.banque && d.banque.entrees && d.banque.entrees.questions) || [];
    if (eq.length) l.push(`${d.nom} · banque : ${eq.length} entrée${eq.length > 1 ? 's' : ''} d'argent inconnue${eq.length > 1 ? 's' : ''}, question obligatoire (${eq.slice(0, 3).map((x) => `${x.date.split('-').reverse().join('/')} ${x.libelle.slice(0, 30)} ${x.montant} €`).join(', ')}${eq.length > 3 ? ', …' : ''})`);
  }
  for (const d of etats || []) for (const g of (d && d.groupes) || []) {
    const n = (g.aClasser || []).length;
    if (n) l.push(`${d.nom} · ${g.nom} : ${n} fichier${n > 1 ? 's' : ''} à classer (${g.aClasser.slice(0, 3).map((f) => f.nom).join(', ')}${n > 3 ? ', …' : ''})`);
    for (const doc of g.docs || []) {
      const p = (doc.cases || []).filter((c) => c.etat === 'a_verifier').map((c) => c.libelle || c.periode);
      if (p.length) l.push(`${d.nom} · ${doc.nom} : à vérifier (${p.join(', ')})`);
    }
  }
  return l;
}
/** @param {string[]} liste @param {string} quand @param {string | number} [an] */
export function texteATrancher(liste, quand, an = '') {
  const t = textePapiers(liste, quand, an), n = liste.length;
  return {
    titre: `${an ? an + ' : ' : ''}${n} point${n > 1 ? 's' : ''} à trancher (fichiers à classer, cases à vérifier, débits à justifier)`,
    detail: t.detail.replace(/\. Dire à Claude : .*$/, '. Dire à Claude : « tranche les points de la collecte » (preuve sur le relevé ou le fichier, puis decider_gestion).'),
    source_id: `trancher:${an ? an + ':' : ''}${String(quand || '').slice(0, 10)}`
  };
}
export async function tacheGarde(t, quand) {
  const { coeurActif } = await import('./_coeur/robots.js');
  if (!coeurActif()) return;
  try {
    const k = (await import('./_coeur/index.js')).coeur({ qui: 'garde' });
    const r = await k.creerTache({ titre: t.titre, detail: t.detail, date: quand, source: 'garde', source_id: t.source_id, forcer: true });
    if (r && r.action === 'cree' && r.tache) {
      const { copierTache } = await import('./_coeur/miroir.js');
      const n = await copierTache(r.tache, 'creee').catch(() => null);
      if (n && n.id) await k.base.modifier('qg_taches', r.tache.id, { notion_id: n.id }).catch(() => {});
    }
  } catch (e) { console.warn('tâche garde', e.message); }
}
/** @param {{ annee?: string | number | null }} [o] */
export async function papiers({ annee } = {}) {
  const quand = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
  const { jetonServeur } = await import('./_tri.js');
  const at = await jetonServeur('Files.Read.All offline_access').catch(() => null);
  if (!at) return { ok: false, erreur: 'connexion OneDrive indisponible' };
  const { etatGestion, SOCIETES } = await import('./_gestion.js');
  // 04/12 : le robot appelle l'année passée puis l'année en cours (les papiers pas encore dus restent « à venir », hors liste)
  const y = Number(quand.slice(0, 4)), an = Number(annee) === y ? y : y - 1, etats = [];
  // 06/12 (V6) : AVANT tout le reste (une lecture incomplète plus bas ne l'empêche plus) : versions « en attente », « à confirmer »
  // ou « divergentes » comparées aux fichiers de décisions et au registre réels, alertes « année validée » réessayées
  const versions = an === y ? await (await import('./_porte.js')).reconcilierNuit(at, y).catch((e) => ({ erreur: e.message })) : null;
  for (const s of Object.keys(SOCIETES)) etats.push(await etatGestion(at, { societe: s, an }));
  const incomplet = lecturesIncompletes(etats);
  if (incomplet.length) return { ok: false, erreur: 'lecture incomplète : tâche non créée', incomplet, versions };
  const liste = papiersJamaisDemandes(etats, quand).map((x) => `${an} · ${x}`);
  const trancher = aTrancherGestion(etats).map((x) => `${an} · ${x}`);
  if (liste.length) await tacheGarde(textePapiers(liste, quand, an), quand);
  if (trancher.length) await tacheGarde(texteATrancher(trancher, quand, an), quand);
  // 06/12 (S1, S7) : tâches manuelles (Test Compta Demat du FEC de l'exercice clos l'an dernier, créée seulement après la
  // clôture et à partir du premier FEC produit par Mon QG ; SIE pour Chelsy) : une seule fois chacune (source_id unique),
  // jamais cochées par l'outil
  for (const t of (await import('./_societes_annuel.js')).tachesAnnuelles(y - 1, { aujourdhui: quand })) await tacheGarde(t, t.date || quand);
  const seules = await demandesSeules(etats, quand, an === y - 1).catch((e) => ({ erreur: e.message }));
  // 06/12 (COL4) : fichier à classer depuis plus de 7 jours (FCI, Chelsy, perso) = question « c'est quoi ? » (api/_boite_question.js)
  const boite = await questionsBoiteNuit(etats, an).catch((e) => ({ erreur: e.message }));
  // 06/12 (COL18) : rien en trop : facture rangée de l'année en cours sans paiement (ou payée de ta poche hors note de frais) = question
  const rien = an === y ? await (await import('./_rien_en_trop.js')).rienEnTropNuit(an, { at }).catch((e) => ({ erreur: e.message })) : null;
  return { ok: true, papiers: liste.length, liste, a_trancher: trancher.length, trancher, demandes: seules, boite, rien_en_trop: rien, versions };
}
async function questionsBoiteNuit(etats, an) {
  const { coeurActif } = await import('./_coeur/robots.js');
  const k = coeurActif() ? (await import('./_coeur/index.js')).coeur({ qui: 'garde' }) : null;
  // question encore ouverte du même fournisseur et du même type : ses pièces en attente remplacent la liste (5 au plus, toutes nommées)
  const ajouter = (anc, q) => /** @type {any} */ (k).base.modifier('qg_questions', anc.id, { texte: q.texte, action: { ...anc.action, fichiers: q.action.fichiers }, contexte: { ...anc.contexte, titre: q.contexte.titre, sous: q.contexte.sous, oui: q.contexte.oui, non: q.contexte.non } }, anc.version);
  return (await import('./_boite_question.js')).poserQuestionsBoite(etats, an, { poser: k ? (q) => k.poserQuestion(q) : null, ajouter });
}

// 06/12 (COL6, COL8, COL11) : brouillons de demande prêts dans Outlook (jamais envoyés), un seul par papier (clés gardées
// dans qg_etat « brouillons-papiers », écrites à chaque brouillon) ; alerte 2072 au 30 avril ; questions « nouveau papier à suivre ? »
// et « IR ou IS ? » (guichet, clé unique). Logique et tests : api/_papiers_demandes.js.
/** @param {any[]} etats @param {string} quand @param {boolean} anneePassee */
async function demandesSeules(etats, quand, anneePassee) {
  const P = await import('./_papiers_demandes.js');
  const { etatLire, etatEcrire } = await import('./_souvenirs.js');
  const { jetonServeur } = await import('./_tri.js');
  const { coeurActif } = await import('./_coeur/robots.js');
  let poser = null;
  if (coeurActif()) { const k = (await import('./_coeur/index.js')).coeur({ qui: 'garde' }); poser = (q) => k.poserQuestion(q); }
  const { GESTION } = await import('./_config.js');
  const connusBanque = Object.values(GESTION.societes).flatMap((s) => s.groupes.flatMap((g) => g.docs.map((d) => d.mots)));
  return P.demandesSeules(etats, quand, anneePassee, {
    etatLire, etatEcrire, poser, connusBanque,
    jeton: () => jetonServeur('Mail.ReadWrite offline_access'),
    tache: (t) => tacheGarde(t, quand)
  });
}

// Contrôle de bout en bout sur les vraies données (après chaque mise en ligne et chaque nuit) : chaque écran du cœur,
// les calculs des 4 outils et « ce qui manque » (LMNP 2025 et 2026, sociétés) répondent sans erreur et en temps réel.
export const TEMPS_REEL_MS = 20000;
export function bilanControle(controles) {
  const rates = controles.filter((c) => !c.ok || c.ms > TEMPS_REEL_MS);
  return { ok: !rates.length, rates: rates.map((c) => `${c.nom} : ${c.ok ? `trop lent (${Math.round(c.ms / 1000)} s)` : c.erreur}`), controles };
}
// 04/12 : une étape lente (OneDrive) démarrée à 49 s faisait couper la fonction à 60 s (réponse illisible, robot rouge) :
// chaque étape est bornée au temps qui reste avant finA (45 s), la réponse part toujours avant la coupure de Vercel.
export const borne = (p, ms) => Promise.race([p, new Promise((_, ko) => { const t = setTimeout(() => ko(new Error(`trop lent (coupé à ${Math.round(ms / 1000)} s)`)), ms); t.unref?.(); })]);
// 05/12 soir : en 3 parties (1 : écrans, calculs, LMNP ; 2 et 3 : sociétés), chacune dans ses 60 s Vercel ; sans partie = tout
export async function controle({ finA = Date.now() + 45000, partie = 0 } = {}) {
  const controles = [];
  const essai = async (nom, fn) => {
    if (Date.now() > finA - 1000) return controles.push({ nom, ok: false, ms: 0, erreur: 'pas eu le temps (sauté)' });
    const a = Date.now();
    try { const r = await borne(Promise.resolve().then(fn), Math.min(TEMPS_REEL_MS, finA - a)); controles.push({ nom, ok: !(r && (r.erreur || r.error)), ms: Date.now() - a, ...(r && (r.erreur || r.error) ? { erreur: String(r.erreur || r.message || r.error).slice(0, 120) } : {}) }); }
    catch (e) { controles.push({ nom, ok: false, ms: Date.now() - a, erreur: String(e.message).slice(0, 120) }); }
  };
  // 04/12 : la liste des fichiers OneDrive (recherche partout) se charge pendant les autres contrôles (sinon 60 s dépassées)
  import('./_souvenirs.js').then((m) => { const y = new Date().getFullYear(); for (const a of [y - 1, y, y + 1]) m.fichiersDesAnnees([a]).catch(() => {}); }).catch(() => {});
  if (partie < 2) await essai('schéma de la base', async () => {
    const { ecartsSchema, colonnesPlusTard } = await import('./_schema.js');
    const vu = await schemaEnLigne();
    await suivreColonnes(colonnesPlusTard(vu)).catch((x) => console.warn('colonnes plus tard', x.message)); // 07/12 (COL19) : tâche, pas un rouge
    const e = ecartsSchema(vu); return e.length ? { erreur: e.join(' ; ') } : {};
  });
  const { lireVue } = await import('./_coeur/api.js');
  if (partie < 2) for (const vue of ['jour', 'programme', 'projets', 'idees', 'metriques']) await essai(`écran ${vue}`, () => lireVue(vue, {}));
  const { jetonServeur } = await import('./_tri.js');
  const at = await jetonServeur('Files.Read.All offline_access').catch(() => null);
  if (!at) controles.push({ nom: 'OneDrive', ok: false, ms: 0, erreur: 'connexion OneDrive indisponible' });
  const { BASE, lireCommun } = await import('./_commun.js');
  let base = BASE;
  if (at) await essai('base commune', async () => { const r = await lireCommun(at); base = r.base; return r.incomplet ? { erreur: 'corrections non lues' } : r; });
  if (partie < 2) await essai('calculs perso', async () => (await import('./_perso.js')).etatPerso(base));
  if (partie < 2) await essai('calculs FCI', async () => (await import('./_fci.js')).etatFci(base));
  if (partie < 2) await essai('calculs Chelsy', async () => (await import('./_chelsy.js')).etatChelsy(base));
  if (at) {
    const { etatLMNP, resumeEtatLMNP, registreLMNP } = await import('./_lmnp.js');
    const { correspond } = await import('./_reglees.js');
    const an = new Date().getFullYear();
    // 04/12 (Cleerz redemandé pendant 1 mois) : sur les vraies données, un point réglé ne doit jamais ressortir dans ce que Claude lit
    if (partie < 2) for (const a of [an - 1, an]) await essai(`ce qui manque LMNP ${a}`, async () => {
      const r = resumeEtatLMNP(await etatLMNP(at, { an: a }));
      const ressort = r.manquants.filter((m) => registreLMNP().some((e) => correspond(m, e)));
      if (ressort.length) return { erreur: 'point réglé redemandé : ' + ressort.map((m) => m.document).join(', ') };
      // 04/12 : la vérification « partout dans OneDrive » lisait 0 fichier sans le dire (cases rouges pour des documents rangés ailleurs)
      return r.verification_partout && !r.verification_partout.fichiers ? { erreur: 'vérification partout : 0 fichier lu ' + (r.verification_partout.erreur || '') } : r;
    });
    const { etatGestion, SOCIETES } = await import('./_gestion.js');
    const { CHRONO } = await import('./_gestion.js');
    const socs = Object.keys(SOCIETES); // 05/12 soir : partie 2 = 2 premières sociétés, partie 3 = les autres (chacune jusqu'à 20 s)
    if (partie !== 1) for (const s of partie === 2 ? socs.slice(0, 2) : partie === 3 ? socs.slice(2) : socs) {
      await essai(`ce qui manque ${s}`, () => etatGestion(at, { societe: s, an: an - 1 }));
      const c = controles[controles.length - 1]; // 05/12 soir : chronomètre de l'écran (où passe le temps), même s'il a été coupé
      if (c && CHRONO[s]) c.erreur = `${c.erreur || ''} [chrono ${Object.entries(CHRONO[s]).map(([k, v]) => `${k} ${v} ms`).join(', ')}]`.trim();
    }
  }
  return bilanControle(controles);
}

// 05/12 (SEC1, ST2) : la sauvegarde de nuit, restauration vérifiée, note sa date : la porte d'écriture compta (api/_porte.js)
// refuse toute écriture si cette date a plus de 26 h.
/** @param {{ ecrire?: (k: string, v: any) => Promise<any> }} [o] */
export async function sauvegardeFaite({ ecrire } = {}) {
  const quand = new Date().toISOString();
  await (ecrire || (async (k, v) => (await import('./_souvenirs.js')).etatEcrire(k, v)))('sauvegarde', { quand });
  return { ok: true, quand };
}
