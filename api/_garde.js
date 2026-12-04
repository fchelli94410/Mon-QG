// Garde de l'appli (04/12, bonnes pratiques 6.5 et 6.3) : sauvegarde de la base et alerte quand un robot échoue.
// Appelé seulement par les robots GitHub (jeton signé, vérifié dans home.js par vientDeGithub), op=garde.
//  - quoi=sauvegarde : une page (1 000 lignes) d'une table du cœur ; le robot `sauvegarde` les met bout à bout
//    et garde le fichier 90 jours dans GitHub (gratuit). Aucun secret n'en sort (jetons et mots de passe retirés).
//  - quoi=alerte : un robot a échoué (ou l'appli ne répond plus après une mise en ligne) → une tâche du jour pour
//    Franck, une seule par robot et par jour, avec le lien du passage raté, + une ligne de journal.
export const TABLES_SAUVEGARDE = ['qg_taches', 'qg_relances', 'qg_questions', 'qg_dossiers', 'qg_historique', 'qg_mails_suivis', 'qg_etat'];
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

// Texte de la tâche d'alerte (pur, testé).
export function texteAlerte({ robot, lien, quand }) {
  const nom = String(robot || 'robot').slice(0, 60);
  return {
    titre: `Robot « ${nom} » en panne : le faire réparer par Claude`,
    detail: `Passage raté le ${quand || '?'}${lien ? ' · ' + lien : ''}. Dire à Claude : « répare le robot ${nom} ».`.slice(0, 200),
    source_id: `alerte:${nom}:${String(quand || '').slice(0, 10)}`
  };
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
