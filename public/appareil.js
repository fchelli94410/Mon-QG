// Mon QG — un seul endroit pour savoir sur quel appareil on est (MAI1 pour les mails, AGE3 pour l'agenda) : écran ET serveur
// (api/_outlookpc.js l'importe, comme public/dominos.js). Jamais Outlook web (MAI1, 03/12) : iPhone = applis de l'iPhone,
// ordinateur (Windows ou Mac) = Outlook du bureau (lien « outlook: », confié à OUTLOOK.EXE /select).
// Test : tests/age3-appareil.test.js.

/** Le navigateur de la page (un iPad qui se dit « Macintosh » est remis du côté iPhone) ; '' hors navigateur. */
export function uaNavigateur() {
  if (typeof navigator === 'undefined') return '';
  return navigator.userAgent + (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1 ? ' iPad' : '');
}

/**
 * 'iphone' (iPhone, iPad), 'telephone' (Android, autres téléphones), 'bureau' (Windows ou Mac), sinon null.
 * @param {string} [u] user-agent
 * @returns {'iphone' | 'telephone' | 'bureau' | null}
 */
export function appareil(u = '') {
  const s = String(u || '');
  if (/iPhone|iPad|iPod/.test(s)) return 'iphone';
  if (/Android|Windows Phone|Mobile/i.test(s)) return 'telephone';
  if (/Windows|Macintosh|Mac OS X/i.test(s)) return 'bureau';
  return null;
}

/** Appli Outlook du téléphone, sans mail précis (MAI1). */
export const REPLI_IPHONE = 'ms-outlook://';
/** Outlook du bureau ouvert sur la boîte de réception (MAI1 ; jamais ms-outlook:// sur un ordinateur). */
export const REPLI_BUREAU = 'outlook:inbox';
/** Outlook du bureau ouvert sur le calendrier (AGE3 : rendez-vous sans lien précis). */
export const REPLI_AGENDA_BUREAU = 'outlook:calendar';
