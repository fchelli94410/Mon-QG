// Réglages de l'écran de l'organisation (config/organisation.json › ecran).
// ECR7 (G32) : la ligne « N'oublie pas » est à l'essai ; UN seul réglage l'éteint : "ecran": { "nOubliePas": false }.
// Lu comme api/_config.js (req('../config/…json'), createRequire sur sa propre ligne) : Vercel embarque ainsi le fichier.
import { createRequire } from 'node:module';

const req = createRequire(import.meta.url);
const ECRAN = req('../config/organisation.json').ecran || {};

/** ECR7 : « N'oublie pas » allumée (par défaut pendant l'essai) tant que le réglage ne vaut pas false. */
export const nOubliePas = (reglages = ECRAN) => (reglages || {}).nOubliePas !== false;
/** DOS5 : dernier jour (AAAA-MM-JJ) où l'ancien nom d'outil « mes_projets » et le champ « projet » restent acceptés. */
export const finAliasOutils = (reglages = ECRAN) => (reglages || {}).finAliasOutils || null;
