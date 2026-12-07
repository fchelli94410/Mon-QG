// 07/12 (point 8, accord de Franck) : liste lue par le robot du PC (action signée « liste », api/_cle_pc.js, api/_sites.js).
import { accesRobot } from './_fiche_passage.js';

/**
 * 07/12 (point 8) : ce que le robot du PC peut lire : les sites OUVERTS où il peut aller seul (accès « robot » : ni banque, ni
 * code, ni site à faire par Franck, adresse https hors impôts), avec seulement id, nom et adresse de connexion. Jamais
 * d'identifiant, de mot de passe, de description, de document, de statut ni d'historique.
 * @param {any[]} liste @returns {{ id: string, nom: string, connexion: string }[]}
 */
export function listePourPc(liste) {
  return (liste || []).filter((s) => s && !s.clos && accesRobot(s, (s.cases || []).map((cle) => ({ cle }))).acces === 'robot')
    .map((s) => ({ id: String(s.id), nom: String(s.site || ''), connexion: sansRequeteNiFragment(String(s.connexion || '')) }));
}
const sansRequeteNiFragment = (a) => { try { const u = new URL(a); u.search = ''; u.hash = ''; return u.href; } catch { return ''; } };
