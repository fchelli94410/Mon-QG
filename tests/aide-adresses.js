// Lot 72h : adresses de l'utilisateur pour les essais, lues dans le réglage posé (vrai jeu en recette, jeu inventé sans la clé). Jamais écrites ici.
import { BOITES, PROFIL } from '../api/_config.js';

const boite = (/** @type {string} */ id) => BOITES.boites.find((/** @type {any} */ b) => b.id === id);
/** boîte lue par le tri */
export const MOI = String(PROFIL.adresses.boite);
/** adresse de rangement : la même avec un mot après « + » */
export const RANGER = String(BOITES.rangement.adresse);
/** boîte de la société, lue en IMAP */
export const SOCIETE = String(boite('fci').adresse);
/** adresse personnelle, jamais lue, et sa consigne */
export const PERSO = String(boite('gmail').adresse);
export const CONSIGNE_PERSO = String(boite('gmail').consigne);
/** adresse avec un mot après « + » @param {string} mot @param {string} [adresse] */
export const alias = (mot, adresse = MOI) => adresse.replace('@', `+${mot}@`);
/** motif qui contient des textes pris tels quels : motif`^${MOI} : .*Notion` @param {TemplateStringsArray} t @param {...string} v */
export const motif = (t, ...v) => new RegExp(t.raw.reduce((s, x, i) => s + v[i - 1].replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + x));
