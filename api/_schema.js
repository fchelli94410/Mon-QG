// Schéma attendu de la base (04/12, bonne pratique 2.5) : copie exacte de docs/schema-coeur.sql et docs/schema-memoire.sql
// (tests/schema.test.js vérifie que les deux disent la même chose). Après chaque mise en ligne et chaque nuit, le robot
// compare la vraie base à ce schéma (api/_garde.js, contrôle « schéma de la base ») : une colonne ou une fonction
// en plus ou en moins = contrôle raté = tâche « Robot en panne » pour Franck.
export const TABLES = {
  qg_taches: ['id', 'cle', 'source_id', 'titre', 'detail', 'date', 'un_jour_depuis', 'statut', 'fait_le', 'source', 'mail_lien', 'groupe', 'nb_groupe', 'ordre', 'dossier_id', 'notion_id', 'version', 'cree_le', 'maj'],
  qg_relances: ['id', 'cle', 'source_id', 'genre', 'objet', 'contact', 'destinataires', 'envoye_le', 'envoye_a_instant', 'prochaine', 'nb_relances', 'statut', 'ferme_raison', 'ferme_par', 'ferme_le', 'mail_internet_id', 'conversation_id', 'mail_lien', 'dossier_id', 'source', 'notion_id', 'version', 'cree_le', 'maj', 'elements'], // 07/12 (refonte agenda, spec technique § 2.1) : elements
  qg_questions: ['id', 'cle', 'texte', 'choix', 'action', 'contexte', 'statut', 'reponse', 'posee_le', 'repondu_le', 'version', 'cree_le', 'maj'],
  qg_dossiers: ['id', 'cle', 'titre', 'objectif_fin', 'statut', 'avancement', 'ou_on_en_est', 'attend_quoi', 'attend_qui', 'clos_le', 'notion_id', 'version', 'cree_le', 'maj'],
  qg_mails_suivis: ['id', 'internet_id', 'sens', 'conversation_id', 'decision', 'version', 'cree_le', 'maj'],
  qg_historique: ['id', 'table_nom', 'element_id', 'action', 'avant', 'apres', 'par', 'quand', 'version', 'cree_le', 'maj'],
  qg_etat: ['cle', 'valeur', 'maj'],
  qg_pieces: ['id', 'nom', 'dossier', 'modifie', 'fournisseur', 'type_doc', 'periode', 'montant_centimes', 'bien', 'confiance', 'source', 'lu_le', 'erreur', 'date_piece'], // 05/12 : fiches des pièces (api/_pieces.js) ; 07/12 (COL19) : date_piece
  qg_memoire: ['id', 'source', 'titre', 'personnes', 'texte', 'quand', 'lien', 'meta', 'refs', 'fiche_id', 'lien_score', 'maj', 'tsv'],
  qg_discussions: ['id', 'titre', 'resume', 'faits', 'echanges', 'sujets', 'debut', 'maj', 'origine'],
  // 18/12 (plan de reconstruction, étape 2B) : journal de banque en ajout seul, docs/schema-compta-journal.sql
  compta_releves: ['empreinte', 'version_lecteur', 'version_code', 'compte', 'banque', 'fichier', 'du', 'au', 'ancien', 'nouveau', 'total_debit', 'total_credit', 'operations', 'charge_le'],
  compta_lignes: ['id', 'releve', 'version_lecteur', 'version_code', 'compte', 'rang', 'date_op', 'montant', 'libelle', 'charge_le', 'page']
};
// Lot schema-garde-1 (28/12/2026) : tables de la base hors de l'appli, gardées à la demande de l'utilisateur → pourquoi. Nom exact seulement, jamais
// une table de TABLES ; présente ou effacée, ce n'est pas un écart. L'appli ne les lit pas, ne les sauvegarde pas et ne les efface pas.
export const GARDEES = { qg_serrer_avant: 'copie faite avant le ménage de la base ; à retirer d\'ici le jour où elle est effacée' };
// 07/12 (COL19) : colonnes attendues plus tard : écrites dans le dépôt (et dans TABLES) mais pas encore créées dans la vraie base.
// Absentes : pas un écart (le contrôle « schéma de la base » reste vert), mais UNE tâche Mon QG avec la ligne SQL à coller dans le
// SQL Editor de Supabase (api/_garde.js › suivreColonnes : mise à jour, jamais en double, fermée seule quand la colonne existe).
export const PLUS_TARD = {
  qg_pieces: { date_piece: 'alter table qg_pieces add column if not exists date_piece date;' },
  qg_relances: { elements: 'alter table qg_relances add column if not exists elements jsonb;' }
};
// Colonnes « plus tard » absentes de la vraie base → [{ table, colonne, sql }]
export function colonnesPlusTard(vu, plusTard = PLUS_TARD) {
  const out = [];
  for (const [t, cols] of Object.entries(plusTard)) for (const [c, sql] of Object.entries(cols)) {
    const v = (vu && vu.tables && vu.tables[t]) || null;
    if (v && !v.includes(c)) out.push({ table: t, colonne: c, sql });
  }
  return out;
}
// Tâche pour une colonne à ajouter (pure, testée) : même source_id à chaque nuit = jamais en double
export const tacheColonne = ({ table, colonne, sql }) => ({
  titre: `Ajouter la colonne ${colonne}`,
  detail: `Supabase › SQL Editor : coller puis lancer « ${sql} » (table ${table}). La tâche se ferme seule quand la colonne existe.`.slice(0, 200),
  source_id: `colonne:${table}.${colonne}`
});

// Fonctions de la base (rpc/…) et leurs paramètres, dans l'ordre alphabétique ('' = paramètre sans nom).
export const FONCTIONS = {
  qg_chercher: ['depuis', 'jusqua', 'limite', 'q', 'sources'], qg_sujet: ['fid', 'q'],
  qg_immutable_unaccent: [''], qg_enregistrer_discussion: ['j'], qg_compte: [], qg_definitions: [],
  qg_alleger_mails: ['ecrire', 'envoyes_depuis', 'ids', 'limite'],
  qg_mails_cites: ['morceau'], qg_effacer_mails: ['cites', 'ecrire', 'envoyes_depuis', 'ids', 'limite', 'titres']
};

// Lit le vrai schéma : la description OpenAPI que la base publie (tables, colonnes, fonctions et paramètres).
export function schemaDepuisOpenapi(doc) {
  const tables = {}, fonctions = {};
  for (const [nom, d] of Object.entries((doc && doc.definitions) || {})) if (/^(qg|compta)_/.test(nom)) /* 18/12 : + journal compta (plan de reconstruction) */ tables[nom] = Object.keys(d.properties || {});
  for (const [chemin, p] of Object.entries((doc && doc.paths) || {})) {
    const m = /^\/rpc\/(qg_\w+)$/.exec(chemin);
    if (!m) continue;
    const corps = ((p.post && p.post.parameters) || []).find((x) => x.in === 'body');
    fonctions[m[1]] = Object.keys((corps && corps.schema && corps.schema.properties) || {}).sort();
  }
  return { tables, fonctions };
}

// Écarts entre le schéma attendu (dépôt) et le vrai (base). Une table de la base absente du dépôt est un écart aussi.
export function ecartsSchema(vu, attendu = { tables: TABLES, fonctions: FONCTIONS }, plusTard = PLUS_TARD) {
  const e = [];
  const noms = new Set([...Object.keys(attendu.tables), ...Object.keys(vu.tables || {})]);
  for (const t of noms) {
    const a = attendu.tables[t], v = (vu.tables || {})[t];
    if (!v) { e.push(`table ${t} absente de la base`); continue; }
    if (!a && Object.hasOwn(GARDEES, t)) continue;
    if (!a) { e.push(`table ${t} pas décrite dans le dépôt`); continue; }
    const manque = a.filter((c) => !v.includes(c) && !(plusTard[t] && plusTard[t][c])), plus = v.filter((c) => !a.includes(c));
    if (manque.length) e.push(`${t} : colonnes absentes de la base (${manque.join(', ')})`);
    if (plus.length) e.push(`${t} : colonnes pas décrites dans le dépôt (${plus.join(', ')})`);
  }
  for (const f of new Set([...Object.keys(attendu.fonctions), ...Object.keys(vu.fonctions || {})])) {
    const a = attendu.fonctions[f], v = (vu.fonctions || {})[f];
    if (!v) e.push(`fonction ${f} absente de la base`);
    else if (!a) e.push(`fonction ${f} pas décrite dans le dépôt`);
    else if (a.join() !== [...v].sort().join()) e.push(`fonction ${f} : paramètres ${v.join(', ')} au lieu de ${a.join(', ')}`);
  }
  return e;
}

// Texte complet des fonctions (04/12) : blocs « CREATE OR REPLACE FUNCTION public.nom(…) … $function$ » d'un fichier SQL,
// comparés au texte renvoyé par la base (qg_definitions). Espaces de fin de ligne et « ; » final ignorés.
const normal = (t) => String(t).replace(/\r/g, '').split('\n').map((l) => l.replace(/\s+$/, '')).join('\n').replace(/;\s*$/, '').trim();
export function blocsFonctions(sql) {
  const out = {};
  for (const m of String(sql).matchAll(/CREATE OR REPLACE FUNCTION public\.(\w+)\([\s\S]*?\$function\$[\s\S]*?\$function\$;?/g)) out[m[1]] = normal(m[0]);
  return out;
}
/** Procédures (29/12, lot boite-lue-1) : à part, le schéma ne décrit que les fonctions ; qg_definitions rend les deux ensemble. @param {string} sql */
export function blocsProcedures(sql) {
  /** @type {Record<string, string>} */ const out = {};
  for (const m of String(sql).matchAll(/CREATE OR REPLACE PROCEDURE public\.(\w+)\([\s\S]*?\$procedure\$[\s\S]*?\$procedure\$;?/g)) out[m[1]] = normal(m[0]);
  return out;
}
export function ecartsFonctions(vu, sql) {
  const a = { ...blocsFonctions(sql), ...blocsProcedures(sql) }, e = [];
  for (const f of new Set([...Object.keys(a), ...Object.keys(vu || {})])) {
    if (!(vu || {})[f]) e.push(`fonction ${f} absente de la base`);
    else if (!a[f]) e.push(`fonction ${f} : texte pas recopié dans docs/fonctions-memoire.sql`);
    else if (normal(vu[f]) !== a[f]) e.push(`fonction ${f} : texte différent entre la base et docs/fonctions-memoire.sql`);
  }
  return e;
}
