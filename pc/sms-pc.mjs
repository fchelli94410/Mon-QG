// Code reçu par SMS lu sur le PC lui-même (décision de Franck du 14/12/2026, D-SMS-PC) : quand le téléphone est relié au PC
// par « Lien avec Windows » (Phone Link), chaque SMS reçu s'affiche en notification Windows. Windows garde ces notifications
// dans un fichier SQLite du PC : %LOCALAPPDATA%\Microsoft\Windows\Notifications\wpndatabase.db (table Notification, colonne
// Payload = XML de la notification ; table NotificationHandler, colonne PrimaryId = appli qui l'a affichée).
// Le robot des factures lit SEULEMENT : les notifications de Lien avec Windows, arrivées après sa propre demande de code,
// dont le texte nomme le site attendu. Rien ne quitte le PC ; le code n'est jamais écrit dans un journal, un bilan ou un fichier.
// Fonctions pures exportées pour les tests (tests/sms-pc.test.js) ; la lecture du fichier n'existe que sous Windows.
import fs from 'node:fs';
import path from 'node:path';

export const APPLI_SMS = /YourPhone|PhoneLink/i; // Lien avec Windows (paquet Microsoft.YourPhone)
const EPOQUE_WINDOWS = 11644473600000n; // ms entre 1601 et 1970

// Heure Windows (FILETIME, centaines de ns depuis 1601) en millisecondes depuis 1970.
export function fileTimeVersMs(ft) {
  return Number(BigInt(ft) / 10000n - EPOQUE_WINDOWS);
}

// Texte lisible d'une notification : contenu des balises <text>, entités XML décodées, une ligne par balise.
export function texteNotification(payload) {
  const xml = Buffer.isBuffer(payload) || payload instanceof Uint8Array ? Buffer.from(payload).toString('utf8') : String(payload || '');
  const morceaux = [...xml.matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)].map((m) => m[1]);
  const brut = morceaux.length ? morceaux.join('\n') : xml.replace(/<[^>]+>/g, ' ');
  return brut.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&').trim();
}

// Code à usage unique dans le texte d'un SMS, seulement si le texte nomme le site (motif). Le nombre doit être seul
// (4 à 8 chiffres), et de préférence près du mot « code » ; un texte avec plusieurs nombres sans le mot « code » est refusé
// (on ne devine pas).
export function codeDans(texte, motifSite) {
  const t = String(texte || '');
  if (!motifSite || !motifSite.test(t)) return null;
  // la 1re ligne d'une notification est l'expéditeur (souvent un numéro court) : le code se cherche dans le corps seulement
  const lignes = t.split('\n');
  const corps = lignes.length > 1 ? lignes.slice(1).join('\n') : t;
  const apres = corps.match(/(?:code|pin|otp)[^0-9]{0,40}?\b(\d{4,8})\b/i);
  if (apres) return apres[1];
  const avant = corps.match(/\b(\d{4,8})\b[^0-9]{0,40}?(?:code|pin|otp)/i);
  if (avant) return avant[1];
  const tous = [...corps.matchAll(/\b\d{4,8}\b/g)].map((m) => m[0]);
  return tous.length === 1 ? tous[0] : null;
}

// Parmi des notifications { appli, arrivee (ms), payload }, le code le plus récent du site, arrivé après « depuis ».
export function codeRecent(notifications, motifSite, depuis) {
  const bonnes = notifications.filter((n) => APPLI_SMS.test(n.appli || '') && n.arrivee >= depuis).sort((a, b) => b.arrivee - a.arrivee);
  for (const n of bonnes) { const c = codeDans(texteNotification(n.payload), motifSite); if (c) return c; }
  return null;
}

export const FICHIER_NOTIFICATIONS = () => path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'Windows', 'Notifications', 'wpndatabase.db');

// Notifications de Lien avec Windows, lues en lecture seule (node:sqlite, Node 22.5 et plus). [] si rien de lisible.
export async function lireNotifications(fichier = FICHIER_NOTIFICATIONS()) {
  if (process.platform !== 'win32' || !fs.existsSync(fichier)) return [];
  let db;
  try {
    const { DatabaseSync } = await import('node:sqlite');
    db = new DatabaseSync(fichier, { readOnly: true });
    const q = db.prepare("SELECT h.PrimaryId AS appli, n.ArrivalTime AS arrivee, n.Payload AS payload FROM Notification n JOIN NotificationHandler h ON h.RecordId = n.HandlerId WHERE h.PrimaryId LIKE '%YourPhone%' OR h.PrimaryId LIKE '%PhoneLink%'");
    q.setReadBigInts(true);
    return q.all().map((r) => ({ appli: String(r.appli), arrivee: fileTimeVersMs(r.arrivee), payload: r.payload }));
  } catch {
    return [];
  } finally {
    try { db?.close(); } catch { /* déjà fermé */ }
  }
}

// Le robot attend le SMS du site : il relit les notifications toutes les 3 s, au plus « attente » ms. Renvoie le code ou null.
export async function attendreCodeSms(motifSite, { depuis = Date.now(), attente = 120000, lire = lireNotifications, pause = 3000 } = {}) {
  for (const fin = Date.now() + attente; ;) {
    const c = codeRecent(await lire(), motifSite, depuis - 5000); // 5 s de marge ; l'heure d'arrivée est notée par Windows
    if (c) return c;
    if (Date.now() + pause > fin) return null;
    await new Promise((r) => setTimeout(r, pause));
  }
}
