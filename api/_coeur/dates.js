// Cœur de Mon QG — dates à l'heure de Paris et lecture rapide des phrases courtes dites à l'oral.
// « rdv demain 15 h dentiste » est compris ici en moins d'une milliseconde, sans IA : c'est ce qui rend l'oral immédiat.
// Une phrase que ces règles ne comprennent pas entièrement renvoie null : elle part alors à l'IA (jamais de devinette).

import { sansAccents } from './texte.js';

// AAAA-MM-JJ du jour à Paris (ou d'un instant donné).
export function jourParis(d = new Date()) {
  return new Intl.DateTimeFormat('fr-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}

export function ajouterJours(jour, n) {
  const [a, m, j] = jour.split('-').map(Number);
  const d = new Date(Date.UTC(a, m - 1, j + n));
  return d.toISOString().slice(0, 10);
}

export function ecartJours(de, a) {
  const t = (x) => Date.UTC(...x.split('-').map((v, i) => (i === 1 ? Number(v) - 1 : Number(v))));
  return Math.round((t(a) - t(de)) / 86400000);
}

// 0 = lundi … 6 = dimanche
export function jourSemaine(jour) {
  const [a, m, j] = jour.split('-').map(Number);
  return (new Date(Date.UTC(a, m - 1, j)).getUTCDay() + 6) % 7;
}

// Ajoute n jours ouvrés (sans samedi ni dimanche).
export function ajouterJoursOuvres(jour, n) {
  let d = jour;
  let reste = n;
  while (reste > 0) {
    d = ajouterJours(d, 1);
    if (jourSemaine(d) < 5) reste--;
  }
  return d;
}

const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout', 'septembre', 'octobre', 'novembre', 'decembre'];
const MOIS_COURTS = { janv: 1, fev: 2, avr: 4, juil: 7, sept: 9, oct: 10, nov: 11, dec: 12 };
const NOMBRES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10, onze: 11, douze: 12, quinze: 15, vingt: 20, trente: 30 };

const num = (s) => (s in NOMBRES ? NOMBRES[s] : Number(s));

// Date d'un jour + mois sans année : la prochaine fois que ce jour arrive (aujourd'hui compris).
function prochaineDate(jour, mois, aujourdhui, annee) {
  const a0 = Number(aujourdhui.slice(0, 4));
  const fmt = (a) => `${a}-${String(mois).padStart(2, '0')}-${String(jour).padStart(2, '0')}`;
  if (annee) return fmt(annee < 100 ? 2000 + annee : annee);
  const d = fmt(a0);
  return d >= aujourdhui ? d : fmt(a0 + 1);
}

function dateValide(d) {
  if (!d) return false;
  const [a, m, j] = d.split('-').map(Number);
  const x = new Date(Date.UTC(a, m - 1, j));
  return x.getUTCFullYear() === a && x.getUTCMonth() === m - 1 && x.getUTCDate() === j;
}

// Trouve une date et une heure dans une phrase. Renvoie { date, heure, reste } ; reste = la phrase sans ces mots.
export function lireQuand(phrase, aujourdhui = jourParis()) {
  let t = ' ' + sansAccents(phrase).toLowerCase().replace(/[’'`]/g, ' ').replace(/[,;!?]/g, ' ').replace(/\s+/g, ' ') + ' ';
  let date = null;
  let heure = null;
  const retirer = (re) => { t = t.replace(re, ' '); };

  // --- heure ---
  let m = t.match(/\s(?:a\s)?(\d{1,2})\s?(?:h|heures?|:)\s?(\d{2})?(?:\s?min)?\s/);
  if (m && Number(m[1]) <= 23 && (!m[2] || Number(m[2]) <= 59)) {
    heure = `${String(m[1]).padStart(2, '0')}:${m[2] || '00'}`;
    retirer(m[0]);
  } else if ((m = t.match(/\s(?:a\s)?midi(?:\s(?:et\s)?(demi|quart))?\s/))) {
    heure = m[1] === 'demi' ? '12:30' : m[1] === 'quart' ? '12:15' : '12:00';
    retirer(m[0]);
  }
  if (heure && (m = t.match(/\s(?:et\s)?(demie?|quart)\s/)) && heure.endsWith(':00')) {
    heure = heure.slice(0, 3) + (m[1].startsWith('demi') ? '30' : '15');
    retirer(m[0]);
  }

  // --- date ---
  if ((m = t.match(/\s(?:aujourd ?hui|ce soir|ce matin|cet apres-?midi|tout a l heure)\s/))) {
    date = aujourdhui; retirer(m[0]);
  } else if ((m = t.match(/\sapres[- ]demain\s/))) {
    date = ajouterJours(aujourdhui, 2); retirer(m[0]);
  } else if ((m = t.match(/\sdemain(?:\s(?:matin|soir|apres-?midi))?\s/))) {
    date = ajouterJours(aujourdhui, 1); retirer(m[0]);
  } else if ((m = t.match(/\sdans\s(\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|trente)\s(jours?|semaines?|mois)\s/))) {
    const n = num(m[1]);
    date = m[2].startsWith('jour') ? ajouterJours(aujourdhui, n) : m[2].startsWith('sem') ? ajouterJours(aujourdhui, 7 * n) : null;
    if (m[2] === 'mois') {
      const [a, mo, j] = aujourdhui.split('-').map(Number);
      const d = new Date(Date.UTC(a, mo - 1 + n, j));
      date = d.toISOString().slice(0, 10);
    }
    retirer(m[0]);
  } else if ((m = t.match(/\s(?:le\s)?(\d{1,2})\s?\/\s?(\d{1,2})(?:\s?\/\s?(\d{2,4}))?\s/))) {
    const d = prochaineDate(Number(m[1]), Number(m[2]), aujourdhui, m[3] && Number(m[3]));
    if (dateValide(d)) { date = d; retirer(m[0]); }
  } else if ((m = t.match(new RegExp(`\\s(?:le\\s)?(?:(?:${JOURS.join('|')})\\s)?(\\d{1,2}|1er|premier)\\s(${MOIS.join('|')}|${Object.keys(MOIS_COURTS).join('|')})\\.?(?:\\s(\\d{4}))?\\s`)))) {
    const jj = /^(1er|premier)$/.test(m[1]) ? 1 : Number(m[1]);
    const mo = MOIS.includes(m[2]) ? MOIS.indexOf(m[2]) + 1 : MOIS_COURTS[m[2]];
    const d = prochaineDate(jj, mo, aujourdhui, m[3] && Number(m[3]));
    if (dateValide(d)) { date = d; retirer(m[0]); }
  } else if ((m = t.match(new RegExp(`\\s(?:(ce|cette)\\s)?(${JOURS.join('|')})(\\sprochain)?\\s`)))) {
    const cible = JOURS.indexOf(m[2]);
    const auj = jourSemaine(aujourdhui);
    let ecart = (cible - auj + 7) % 7;
    if (ecart === 0) ecart = m[1] ? 0 : 7; // « lundi » dit un lundi = lundi prochain ; « ce lundi » = aujourd'hui
    if (m[3] && ecart === 0) ecart = 7;
    date = ajouterJours(aujourdhui, ecart);
    retirer(m[0]);
  } else if ((m = t.match(/\s(?:la\s)?semaine\sprochaine\s/))) {
    date = ajouterJours(aujourdhui, 7 - jourSemaine(aujourdhui)); // lundi prochain
    retirer(m[0]);
  }
  const reste = t.replace(/\s(?:a|le|pour)\s*$/g, ' ').replace(/\s+/g, ' ').trim();
  return { date, heure, reste };
}

const DEBUTS = [
  { type: 'rdv', re: /^(?:mets?(?:-moi)?\s(?:un\s)?|ajoute\s(?:un\s)?|pose\s(?:un\s)?|prends?\s(?:un\s)?|cale\s(?:un\s)?)?(?:rdv|rendez[- ]vous|reunion|visio|call)\s?(?:avec\s)?/ },
  { type: 'relance', re: /^(?:relance(?:-moi)?|rappelle-moi\sde\srelancer|relancer)\s/ },
  { type: 'tache', re: /^(?:rappelle-moi\sde\s|rappelle-moi\s|n oublie pas\sde\s|note\s(?:de\s)?|ajoute\s(?:la\stache\s)?|tache\s:?\s?|il\sfaut\s(?:que\sje\s)?|je\sdois\s)/ }
];

// Lecture rapide d'une phrase courte dite à l'oral. Renvoie null si la phrase n'est pas sûre : l'IA prend alors le relais.
// { type: 'rdv' | 'relance' | 'tache', titre, date, heure }
export function lirePhraseRapide(phrase, aujourdhui = jourParis()) {
  const brut = String(phrase || '').trim();
  if (!brut || brut.length > 140) return null;
  // phrases à plusieurs actions ou conditionnelles : pas de lecture rapide
  // phrases à plusieurs actions, conditionnelles ou longues : pas de lecture rapide (l'IA propose, les règles vérifient)
  const bas = sansAccents(brut).toLowerCase();
  if (/\b(et|puis|ensuite|mais|sauf si|si jamais|annule|deplace|decale|supprime|efface|pas de|plutot|j ai|fait|faite)\b|[,;]/.test(bas.replace(/[’']/g, ' '))) return null;
  if (brut.split(/\s+/).length > 14) return null;
  const { date, heure, reste } = lireQuand(brut, aujourdhui);
  let type = null;
  let titre = reste;
  for (const d of DEBUTS) {
    const m = reste.match(d.re);
    if (m) { type = d.type; titre = reste.slice(m[0].length).trim(); break; }
  }
  if (!type) return null;
  titre = titre.replace(/^(?:de|d|a|avec|pour)\s/, '').trim();
  if (type === 'rdv') {
    if (!date || !heure) return null; // un rendez-vous sans heure précise n'est pas un rendez-vous : on demande
    titre = titre ? 'RDV ' + titre : 'RDV';
  }
  if (type === 'relance' && !titre) return null;
  if (type === 'tache' && titre.split(' ').length < 2) return null;
  // On garde les majuscules et accents de la phrase d'origine pour le titre.
  return { type, titre: retrouverCasse(brut, titre), date, heure };
}

// Recopie les mots du titre tels qu'ils ont été dits (accents, majuscules).
function retrouverCasse(origine, titre) {
  const motsOrigine = origine.split(/\s+/);
  return titre.split(' ').map((m) => {
    if (m === 'RDV') return m;
    const t = motsOrigine.find((o) => sansAccents(o).toLowerCase().replace(/^\w[’']/, '').replace(/[,;!?.]/g, '') === m);
    return t ? t.replace(/^\w[’']/, '').replace(/[,;!?.]$/g, '') : m;
  }).join(' ').replace(/^./, (c) => c.toUpperCase());
}
