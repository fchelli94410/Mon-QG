// Stockage des missions dans la base en ligne (Supabase).
// Chaque compte ne voit que ses propres missions (règles de la base).

import { ETAPES } from './etapes.js';
import { SUPABASE_URL, SUPABASE_CLE_PUBLIQUE } from './config.js';

export const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_CLE_PUBLIQUE, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
});

const CHAMPS = '*, etapes_mission(*), reponses(*), journal(*)';
const maintenant = () => new Date().toISOString();

function verifier({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

async function moi() {
  const { data } = await sb.auth.getUser();
  if (!data.user) throw new Error('Non connecté');
  return data.user;
}

// ---------- Connexion ----------
export async function utilisateur() {
  const { data } = await sb.auth.getSession();
  return data.session ? data.session.user : null;
}
export async function envoyerLien(email) {
  verifier(await sb.auth.signInWithOtp({
    email: email.trim(),
    options: { emailRedirectTo: location.origin + location.pathname },
  }));
}
export async function deconnecter() { await sb.auth.signOut(); }
// Connexion sans mail : le service de mails gratuit n'envoie que quelques liens par heure.
export async function connexionMotDePasse(email, motDePasse) {
  verifier(await sb.auth.signInWithPassword({ email: email.trim(), password: motDePasse }));
}
export async function choisirMotDePasse(motDePasse) {
  verifier(await sb.auth.updateUser({ password: motDePasse, data: { mot_de_passe_choisi: true } }));
}
export const aUnMotDePasse = (u) => !!(u && u.user_metadata && u.user_metadata.mot_de_passe_choisi);
export const surChangementConnexion = (fn) => sb.auth.onAuthStateChange((_e, session) => fn(session ? session.user : null));

// ---------- Mise en forme ----------
function versMission(l) {
  const etapes = Object.fromEntries(ETAPES.map((e) => [e.code, { reponses: {}, livrable: '', coches: {}, valideeLe: null }]));
  for (const em of l.etapes_mission || []) {
    if (!etapes[em.code]) continue;
    Object.assign(etapes[em.code], { livrable: em.livrable, coches: em.coches || {}, valideeLe: em.validee_le });
  }
  for (const r of l.reponses || []) {
    const code = r.question_id[0];
    if (etapes[code]) etapes[code].reponses[r.question_id] = { texte: r.texte, inconnue: r.inconnue, quand: r.modifie_le };
  }
  return {
    id: l.id,
    espace: 'Missions clients',
    client: l.client,
    projet: l.projet,
    creeLe: l.cree_le,
    modifieLe: l.modifie_le,
    etapeCourante: l.etape_courante,
    etapes,
    journal: (l.journal || []).sort((a, b) => b.quand.localeCompare(a.quand)).map((j) => ({ quand: j.quand, quoi: j.quoi })),
  };
}

async function journaliser(missionId, quoi, majMission = {}) {
  const u = await moi();
  verifier(await sb.from('journal').insert({ mission_id: missionId, qui: u.id, quoi }));
  verifier(await sb.from('missions').update({ ...majMission, modifie_le: maintenant() }).eq('id', missionId));
}

// ---------- Lecture ----------
export async function listerMissions() {
  const lignes = verifier(await sb.from('missions').select(CHAMPS).order('modifie_le', { ascending: false }));
  return lignes.map(versMission);
}

export async function lireMission(id) {
  const l = verifier(await sb.from('missions').select(CHAMPS).eq('id', id).maybeSingle());
  return l ? versMission(l) : null;
}

// ---------- Écriture ----------
async function monEspace(u) {
  const existant = verifier(await sb.from('espaces').select('id').eq('proprietaire', u.id).eq('nom', 'Missions clients').limit(1));
  if (existant.length) return existant[0].id;
  return verifier(await sb.from('espaces').insert({ proprietaire: u.id, nom: 'Missions clients' }).select('id').single()).id;
}

export async function creerMission({ client, projet }) {
  const u = await moi();
  const espaceId = await monEspace(u);
  const m = verifier(await sb.from('missions').insert({
    espace_id: espaceId, proprietaire: u.id, client: client.trim(), projet: projet.trim(), etape_courante: ETAPES[0].code,
  }).select('id').single());
  verifier(await sb.from('etapes_mission').insert(ETAPES.map((e) => ({ mission_id: m.id, code: e.code }))));
  await journaliser(m.id, `Mission créée : ${client.trim()} — ${projet.trim()}`);
  return lireMission(m.id);
}

export async function enregistrerReponse(id, code, questionId, texte, { inconnue = false } = {}) {
  const avant = verifier(await sb.from('reponses').select('question_id').eq('mission_id', id).eq('question_id', questionId));
  verifier(await sb.from('reponses').upsert({
    mission_id: id, question_id: questionId, texte: inconnue ? '' : texte.trim(), inconnue, modifie_le: maintenant(),
  }));
  await journaliser(id, `${avant.length ? 'Réponse modifiée' : 'Réponse ajoutée'} : ${questionId}${inconnue ? ' (à compléter)' : ''}`);
  return lireMission(id);
}

export async function enregistrerLivrable(id, code, texte) {
  verifier(await sb.from('etapes_mission').update({ livrable: texte }).eq('mission_id', id).eq('code', code));
  await journaliser(id, `Document de l'étape ${code} préparé ou modifié`);
  return lireMission(id);
}

export async function cocher(id, code, index, valeur) {
  const em = verifier(await sb.from('etapes_mission').select('coches').eq('mission_id', id).eq('code', code).single());
  const coches = { ...(em.coches || {}), [index]: valeur };
  verifier(await sb.from('etapes_mission').update({ coches }).eq('mission_id', id).eq('code', code));
  await journaliser(id, `Étape ${code} : ${typeof index === 'number' ? `point ${index + 1}` : `vérification ${index}`} ${valeur ? 'coché' : 'décoché'}`);
  return lireMission(id);
}

export async function validerEtape(id, code, suivante) {
  verifier(await sb.from('etapes_mission').update({ validee_le: maintenant() }).eq('mission_id', id).eq('code', code));
  await journaliser(id, `Étape ${code} validée`, { etape_courante: suivante || 'FIN' });
  return lireMission(id);
}

export async function rouvrirEtape(id, code, courante = code) {
  verifier(await sb.from('etapes_mission').update({ validee_le: null }).eq('mission_id', id).eq('code', code));
  await journaliser(id, `Étape ${code} rouverte`, { etape_courante: courante });
  return lireMission(id);
}

// Enregistre plusieurs cases d'un coup (fiche d'un niveau) : une seule écriture et une ligne de journal.
export async function enregistrerReponses(id, code, valeurs) {
  const lignes = Object.entries(valeurs).map(([question_id, texte]) => ({
    mission_id: id, question_id, texte: String(texte || '').trim(), inconnue: false, modifie_le: maintenant(),
  }));
  if (!lignes.length) return lireMission(id);
  verifier(await sb.from('reponses').upsert(lignes));
  await journaliser(id, `Fiche du niveau ${code} enregistrée`);
  return lireMission(id);
}
export async function creerCompte(email, motDePasse) {
  const { data, error } = await sb.auth.signUp({ email: email.trim(), password: motDePasse });
  if (error) throw new Error(error.message);
  // Adresse déjà utilisée : la base répond sans erreur mais sans session.
  if (!data.session) throw new Error('already registered');
}
