// 04/12 (bonne pratique 6.6) : limite des essais de mot de passe. Par adresse IP (un pirate ne bloque pas Franck ailleurs),
// 10 essais faux en 15 minutes → refusé 15 minutes, même avec le bon mot de passe. Compteur gardé dans la base (qg_etat),
// donc valable sur toutes les copies de la fonction ; base absente ou en panne → on n'empêche jamais Franck d'entrer.
import crypto from 'node:crypto';
export const LIMITE = { essais: 10, fenetreMs: 15 * 60000, blocageMs: 15 * 60000 };

const ipDe = (req) => String((req.headers && (req.headers['x-forwarded-for'] || req.headers['x-real-ip'])) || '').split(',')[0].trim() || 'inconnue';
export const cleEssais = (req) => 'login:' + crypto.createHash('sha256').update(ipDe(req)).digest('hex').slice(0, 16);

// Pur : état { n, depuis, bloque_jusqua } → décision.
export function bloque(e, maintenant = Date.now()) { return !!(e && e.bloque_jusqua && maintenant < e.bloque_jusqua); }
export function apresEchec(e, maintenant = Date.now()) {
  const neuf = !e || !e.depuis || maintenant - e.depuis > LIMITE.fenetreMs;
  const n = neuf ? 1 : (e.n || 0) + 1;
  return { n, depuis: neuf ? maintenant : e.depuis, bloque_jusqua: n >= LIMITE.essais ? maintenant + LIMITE.blocageMs : null };
}

async function base() {
  const { baseActive, baseSupabase } = await import('./_coeur/base.js');
  return baseActive() ? baseSupabase() : null;
}
export async function lireEssais(cle, b) { try { b = b || await base(); return b ? ((await b.etats(cle))[''] || null) : null; } catch { return null; } }
export async function noterEchec(cle, e, b) { try { b = b || await base(); const x = apresEchec(e); if (b) await b.etatEcrire(cle, x); return x; } catch { return null; } }
export async function effacerEssais(cle, b) { try { b = b || await base(); if (b) await b.etatEcrire(cle, null); } catch { /* rien */ } }
