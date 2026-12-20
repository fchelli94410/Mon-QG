// Cœur de Mon QG — accès à la base (Supabase/Postgres). Une seule porte d'entrée pour lire et écrire.
// La base refuse physiquement deux éléments ouverts avec la même clé (index unique) : c'est la garantie anti-doublon,
// même si deux appareils ou deux robots écrivent à la même seconde.
// Deux versions de la même porte : `baseSupabase()` (production) et `baseMemoire()` (tests, mêmes règles d'unicité).

export const TABLES = ['qg_taches', 'qg_relances', 'qg_questions', 'qg_dossiers', 'qg_historique', 'qg_mails_suivis'];

// Champs dont l'unicité est garantie par la base (voir docs/schema-coeur.sql).
// `toujours` : unique même une fois fait (ex. un mail ne crée jamais deux tâches, même après l'avoir cochée).
// `ouverts` : unique parmi les éléments ouverts seulement (on peut recréer « Appeler Fabien » le mois prochain).
export const UNICITE = {
  qg_taches: { toujours: ['source_id'], ouverts: ['cle', 'groupe'] },
  qg_relances: { toujours: ['source_id'], ouverts: ['cle'] },
  qg_questions: { toujours: ['cle'], ouverts: [] },
  qg_dossiers: { toujours: [], ouverts: ['cle'] },
  qg_mails_suivis: { toujours: ['internet_id'], ouverts: [] },
  qg_historique: { toujours: [], ouverts: [] }
};

export class Conflit extends Error {
  constructor(table, champ, valeur) {
    super(`déjà présent : ${table}.${champ}=${valeur}`);
    this.conflit = true;
    this.table = table;
    this.champ = champ;
    this.valeur = valeur;
  }
}

const estOuvert = (r) => !r.statut || r.statut === 'ouverte';

// ---------- Version tests : en mémoire, mêmes règles que la vraie base ----------
export function baseMemoire(depart = {}) {
  const t = Object.fromEntries(TABLES.map((n) => [n, (depart[n] || []).map((x) => ({ ...x }))]));
  let seq = 1;
  const verifier = (table, ligne, sauf) => {
    const u = UNICITE[table] || { toujours: [], ouverts: [] };
    for (const champ of u.toujours) {
      if (ligne[champ] == null) continue;
      if (t[table].some((r) => r !== sauf && r[champ] === ligne[champ])) throw new Conflit(table, champ, ligne[champ]);
    }
    if (estOuvert(ligne)) for (const champ of u.ouverts) {
      if (ligne[champ] == null) continue;
      if (t[table].some((r) => r !== sauf && estOuvert(r) && r[champ] === ligne[champ])) throw new Conflit(table, champ, ligne[champ]);
    }
  };
  const kv = new Map();
  const verrous = new Map();
  return {
    tables: t,
    kv,
    async etatEcrire(cle, valeur) { kv.set(cle, valeur); },
    // 03/12 : verrou (un seul tri à la fois) : pris si libre ou périmé (plus vieux que dureeMs)
    async prendreVerrou(cle, dureeMs, maintenant = Date.now()) {
      if (/^(doc|fait|jeu|fin):/.test(String(cle))) throw new Error('clé réservée à api/_faits.js (ajout seul)');
      const v = verrous.get(cle);
      if (v != null && maintenant - v < dureeMs) return false;
      verrous.set(cle, maintenant); return true;
    },
    async lacherVerrou(cle, pris = /** @type {string | number | null} */ (null)) { if (/^(doc|fait|jeu|fin):/.test(String(cle))) throw new Error('clé réservée à api/_faits.js (ajout seul)'); const v = verrous.get(cle); if (pris == null || (v != null && new Date(v).toISOString() === new Date(pris).toISOString())) verrous.delete(cle); }, // C119 : pris = seulement ce verrou
    async etats(prefixe) { return Object.fromEntries([...kv].filter(([k]) => k.startsWith(prefixe)).map(([k, v]) => [k.slice(prefixe.length), v])); },
    // filtre : valeur exacte, liste de valeurs, ou { gte: v } (à partir de v ; MES2 lit l'historique des 31 derniers jours)
    async lire(table, filtre = {}) {
      return t[table].filter((r) => Object.entries(filtre).every(([k, v]) => (Array.isArray(v) ? v.includes(r[k]) : v && typeof v === 'object' && 'gte' in v ? r[k] != null && String(r[k]) >= String(v.gte) : r[k] === v))).map((r) => ({ ...r }));
    },
    async un(table, champ, valeur) {
      const r = t[table].find((x) => x[champ] === valeur);
      return r ? { ...r } : null;
    },
    async inserer(table, ligne) {
      const l = { id: ligne.id || `${table}-${seq++}`, cree_le: new Date().toISOString(), version: 1, ...ligne };
      verifier(table, l, null);
      t[table].push(l);
      return { ...l };
    },
    async modifier(table, id, patch, versionAttendue) {
      const r = t[table].find((x) => x.id === id);
      if (!r) throw new Error(`introuvable : ${table} ${id}`);
      if (versionAttendue != null && r.version !== versionAttendue) throw Object.assign(new Error('modifié entre-temps'), { concurrence: true });
      const apres = { ...r, ...patch, version: (r.version || 1) + 1, maj: new Date().toISOString() };
      verifier(table, apres, r);
      Object.assign(r, apres);
      return { ...r };
    }
  };
}

// ---------- Version production : Supabase (API REST PostgREST) ----------
const url = () => (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const cle = () => (process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim();
export const baseActive = () => !!(url() && cle());

/**
 * @param {string} chemin
 * @param {{ method?: string, body?: any, prefer?: string }} [opts]
 */
async function rest(chemin, { method = 'GET', body, prefer } = {}) {
  if (!baseActive()) throw new Error('base pas branchée (SUPABASE_URL / SUPABASE_SERVICE_KEY)');
  let dernier;
  for (let essai = 0; essai < 3; essai++) {
    const r = await fetch(url() + '/rest/v1/' + chemin, {
      method,
      headers: { apikey: cle(), Authorization: 'Bearer ' + cle(), 'Content-Type': 'application/json', ...(prefer ? { Prefer: prefer } : {}) },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {})
    });
    const texte = await r.text();
    if (r.ok) return texte ? JSON.parse(texte) : null;
    if (r.status === 409) {
      // 23505 = valeur déjà présente (index unique) : jamais d'erreur muette, l'appelant met à jour au lieu de recréer
      let detail = {};
      try { detail = JSON.parse(texte); } catch {}
      const champ = (String(detail.details || detail.message || '').match(/\((\w+)\)=/) || [])[1] || 'cle';
      const valeur = (String(detail.details || '').match(/\)=\((.*)\)/) || [])[1] || '';
      throw new Conflit(chemin.split('?')[0], champ, valeur);
    }
    dernier = new Error(`base ${r.status} ${texte.slice(0, 200)}`);
    // On ne refait une écriture que si on est sûr qu'elle n'a pas eu lieu (5xx avant traitement / trop de requêtes).
    // Une insertion refaite est sans danger : la clé unique empêche le doublon.
    if (r.status < 500 && r.status !== 429) break;
    await new Promise((ok) => setTimeout(ok, 300 * (essai + 1)));
  }
  throw dernier;
}

const enc = (v) => encodeURIComponent(String(v));

export function baseSupabase() {
  return {
    async etatEcrire(cle, valeur) {
      // lot base 1 (20/12/2026) : clés des faits prouvés réservées à api/_faits.js (ajout seul)
      if (/^(doc|fait|jeu|fin):/.test(String(cle))) throw new Error(`clé ${String(cle).slice(0, 40)} : réservée à api/_faits.js (ajout seul)`);
      await rest('qg_etat?on_conflict=cle', { method: 'POST', body: [{ cle, valeur, maj: new Date().toISOString() }], prefer: 'resolution=merge-duplicates,return=minimal' });
    },
    // 03/12 : verrou atomique dans qg_etat (clé unique) : insertion si absent, sinon reprise seulement s'il est périmé
    // (mise à jour conditionnelle : un seul appel gagne, même lancé à la même milliseconde).
    async prendreVerrou(cle, dureeMs, maintenant = Date.now()) {
      if (/^(doc|fait|jeu|fin):/.test(String(cle))) throw new Error('clé réservée à api/_faits.js (ajout seul)'); 
      const maj = new Date(maintenant).toISOString();
      try { await rest('qg_etat', { method: 'POST', body: [{ cle, valeur: { pris: maj }, maj }], prefer: 'return=minimal' }); return true; }
      catch (e) { if (!(e instanceof Conflit)) throw e; }
      const avant = new Date(maintenant - dureeMs).toISOString();
      const r = await rest(`qg_etat?cle=eq.${enc(cle)}&maj=lt.${enc(avant)}`, { method: 'PATCH', body: { valeur: { pris: maj }, maj }, prefer: 'return=representation' });
      return !!(r && r.length);
    },
    async lacherVerrou(cle, pris = /** @type {string | number | null} */ (null)) { if (/^(doc|fait|jeu|fin):/.test(String(cle))) throw new Error('clé réservée à api/_faits.js (ajout seul)'); const filtre = pris ? '&valeur->>pris=eq.' + enc(new Date(pris).toISOString()) : ''; await rest(`qg_etat?cle=eq.${enc(cle)}${filtre}`, { method: 'DELETE', prefer: 'return=minimal' }); }, // C119 : pris = seulement ce verrou
    async etats(prefixe) {
      // « _ » est un joker d'un caractère pour like : il se reconnaît lui-même ; on refiltre exactement ensuite
      // audit 03/12 : toutes les pages (avant : 1 000 lignes au plus, sans le dire)
      const r = [];
      for (let debut = 0; ; debut += 1000) {
        const page = await rest(`qg_etat?select=cle,valeur&cle=like.${encodeURIComponent(prefixe.replace(/[%*]/g, ''))}*&order=cle&offset=${debut}&limit=1000`);
        r.push(...(page || []));
        if (!page || page.length < 1000) break;
      }
      return Object.fromEntries(r.filter((x) => x.cle.startsWith(prefixe)).map((x) => [x.cle.slice(prefixe.length), x.valeur]));
    },
    async lire(table, filtre = {}) {
      const q = Object.entries(filtre).map(([k, v]) => (Array.isArray(v) ? `${k}=in.(${v.map((x) => `"${String(x).replace(/"/g, '')}"`).join(',')})` : v && typeof v === 'object' && 'gte' in v ? `${k}=gte.${enc(v.gte)}` : `${k}=eq.${enc(v)}`));
      const out = [];
      // pas de limite muette : on lit toutes les pages
      for (let debut = 0; ; debut += 1000) {
        const page = await rest(`${table}?select=*&${q.join('&')}&order=cree_le&offset=${debut}&limit=1000`);
        out.push(...(page || []));
        if (!page || page.length < 1000) break;
      }
      return out;
    },
    async un(table, champ, valeur) {
      const r = await rest(`${table}?select=*&${champ}=eq.${enc(valeur)}&limit=1`);
      return (r && r[0]) || null;
    },
    async inserer(table, ligne) {
      const r = await rest(table, { method: 'POST', body: [ligne], prefer: 'return=representation' });
      return r[0];
    },
    async modifier(table, id, patch, versionAttendue) {
      // verrou optimiste : la modification n'a lieu que si personne n'a changé la ligne entre-temps
      const cond = versionAttendue != null ? `&version=eq.${versionAttendue}` : '';
      const actuel = versionAttendue != null ? null : await this.un(table, 'id', id);
      const version = versionAttendue != null ? versionAttendue : (actuel && actuel.version) || 1;
      const r = await rest(`${table}?id=eq.${enc(id)}${cond || `&version=eq.${version}`}`, {
        method: 'PATCH', body: { ...patch, version: version + 1, maj: new Date().toISOString() }, prefer: 'return=representation'
      });
      if (!r || !r.length) throw Object.assign(new Error('modifié entre-temps'), { concurrence: true });
      return r[0];
    }
  };
}
