// Mon QG — lot 6 de la refonte : page « À savoir » (maquette v4 « À savoir », cahier ECR17, DON1, MES4).
// Ouverte par la ligne bleue « À savoir (n) » de l'accueil et de Tout voir. Une ligne fine par information (donnée pas lue,
// robot en panne) ; toucher une ligne la déplie : ce que ça veut dire et ce que Franck peut faire (le plus souvent rien : Mon QG
// réessaie tout seul). « Reconnecter Outlook » quand l'agenda (D4) ou les mails (D1) ne sont pas lus. « J'ai tout vu » garde les
// informations vues aujourd'hui sur l'appareil (qg_alertes_vues) : la ligne bleue de l'accueil passe alors après la question
// (MES4). La page finit par la question du jour, toujours à un appui (ECR17). Rendu pur (tests sans navigateur).
import { esc, chiffre, questionDuJour, QUESTIONS_A_L_ECRAN, CLE_ALERTES_VUES, jourParis } from './accueil.js?v=16';
import { ic, pastille, tete6, pied6 } from './reponses.js?v=3';

const pluriel = (n, mot) => `${mot}${n > 1 ? 's' : ''}`;
const texteDe = (m) => (typeof m === 'string' ? m : (m && (m.texte || m.message || m.titre)) || (m && m.source ? `${m.source} : pas lu` : ''));
const SOURCES = {
  D1: ['mail', 'Mails Outlook', 'Mon QG n’a pas pu lire tes mails. Il réessaie tout seul ; si ça dure, reconnecte Outlook.', true],
  D3: ['info', 'Tes données', 'Une partie de tes données n’est pas lue pour l’instant. Rien n’est perdu : Mon QG réessaie tout seul.', false],
  D4: ['agenda', 'Agenda Outlook', 'Les rendez-vous ne sont pas affichés tant que l’agenda n’est pas lu. Reconnecter Outlook règle le plus souvent le souci.', true],
  D5: ['info', 'Journal de Mon QG', 'Ce que Mon QG a fait seul n’est pas lu pour l’instant. Rien à faire : il réessaie tout seul.', false],
  D6: ['robot', 'Robots', 'Un robot de Mon QG est en panne. Il est surveillé ; rien à faire de ton côté pour l’instant.', false]
};

/** Une information en mots simples : icône, titre, sous-titre (d'où elle vient), explication, « Reconnecter Outlook » ou non. */
export function infoLisible(m) {
  const texte = String(texteDe(m) || '').trim();
  const robot = m && typeof m === 'object' && (m.robot || m.source === 'D6');
  const [icone, sous, aide, outlook] = SOURCES[robot ? 'D6' : (m && m.source) || ''] || ['info', 'Information', 'Rien à faire de ton côté : Mon QG s’en occupe.', false];
  return { texte, icone, sous, aide, outlook };
}

/** Les informations à montrer (même liste et même nombre que la ligne bleue de l'accueil, alertesDe). */
export const infosDe = (d) => [...(Array.isArray(d.manque) ? d.manque : []), ...(Array.isArray(d.alertes_robots) ? d.alertes_robots : d.alertes_robots ? [d.alertes_robots] : [])]
  .map(infoLisible).filter((x) => x.texte);

const ligneInfo = (x, i) => `<li class="info" data-i="${i}"><button class="info-corps" aria-expanded="false">${pastille(x.icone)}<span><span class="t">${esc(x.texte)}</span><span class="s">${esc(x.sous)}</span></span></button>`
  + `<div class="info-pli" hidden><p>${esc(x.aide)}</p>${x.outlook ? '<button class="btn-texte outlook-co">Reconnecter Outlook</button>' : ''}</div></li>`;

/**
 * Page « À savoir » (données de la vue « jour » : manque, alertes_robots, questions).
 * @param {any} d
 */
export function aSavoir(d) {
  d = d || {};
  const infos = infosDe(d);
  const agenda = infos.some((x) => x.outlook);
  const q = (d.questions || [])[0];
  return `<div class="a4 p6 asavoir6" data-aujourdhui="${esc(d.aujourdhui || '')}">${tete6()}`
    + `<h1 class="titre"><span>À savoir</span><span class="compteur mot" aria-label="${esc(`${infos.length} ${pluriel(infos.length, 'info')}`)}">${esc(`${chiffre(infos.length)} ${pluriel(infos.length, 'info')}`)}</span></h1>`
    + '<p class="sous-titre">Rien à faire, juste pour info.</p><div style="height:14px"></div>'
    + (infos.length ? `<div class="carte"><ul class="info-liste" aria-label="À savoir">${infos.map(ligneInfo).join('')}</ul></div>`
      : `<div class="carte"><div class="tout-fait p6-vide">${ic('ok')}<b>Rien à signaler</b><p>Tout est lu, tous les robots vont bien.</p></div></div>`)
    + (agenda ? '<button class="btn-large outlook-co">Reconnecter Outlook</button>' : '')
    + (infos.length ? '<button class="btn-large" data-tout-vu>J’ai tout vu</button>' : '')
    + (q && QUESTIONS_A_L_ECRAN ? questionDuJour(q).replace(/ arrive"/g, '"').replace(/ arrive /g, ' ') : '')
    + pied6 + '</div>';
}

/** « J'ai tout vu » : les textes vus aujourd'hui (jour de Paris), gardés sur l'appareil. */
// C90 (F-c) : complète les textes déjà vus le même jour (« À savoir » d'une autre page n'efface pas ceux de l'accueil)
export function garderVues(textes, stockage = globalThis.localStorage, jour = jourParis()) {
  try {
    let avant = []; try { const v = JSON.parse(stockage.getItem(CLE_ALERTES_VUES) || 'null'); if (v && v.jour === jour && Array.isArray(v.textes)) avant = v.textes; } catch { /* valeur abîmée : repartir de zéro */ }
    stockage.setItem(CLE_ALERTES_VUES, JSON.stringify({ jour, textes: [...new Set([...textes, ...avant])].slice(0, 50) })); return true;
  } catch { return false; }
}

/**
 * @param {HTMLElement} racine la page (.asavoir6)
 * @param {{ charger: Function, toast: Function }} o outils de jour.js
 * @param {any} d la vue affichée
 */
export function brancherASavoir(racine, o, d) {
  if (!racine) return;
  racine.__infos = infosDe(d || {});
  if (racine.dataset.branche) return;
  racine.dataset.branche = '1';
  racine.addEventListener('click', (e) => {
    const corps = e.target.closest('.info-corps');
    if (corps) {
      const li = corps.closest('.info'), ouvrir = corps.getAttribute('aria-expanded') !== 'true';
      corps.setAttribute('aria-expanded', String(ouvrir)); li.classList.toggle('ouverte', ouvrir); li.querySelector('.info-pli').hidden = !ouvrir;
      return;
    }
    if (e.target.closest('[data-tout-vu]')) {
      garderVues(racine.__infos.map((x) => x.texte));
      o.toast('Vu. La ligne « À savoir » passe après la question.');
      window.scrollTo(0, 0); o.charger('jour');
    }
  });
}
