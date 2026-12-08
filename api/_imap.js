// 07/12 (point 9, décision de Franck) : lecture d'une boîte mail en IMAP, en LECTURE SEULE, sans bibliothèque ajoutée.
// - La boîte est ouverte par EXAMINE (jamais SELECT) : le serveur interdit alors tout changement (lu / non lu, suppression).
// - Les messages sont lus par BODY.PEEK[] : ils ne passent jamais « lus ».
// - Le mot de passe vient d'une variable d'environnement (Vercel) que Franck saisit lui-même : jamais écrit, affiché ni journalisé ;
//   il n'apparaît dans aucune erreur renvoyée (les erreurs du serveur sont recopiées sans la commande envoyée).
// - Seules commandes envoyées : LOGIN, EXAMINE, UID SEARCH, UID FETCH (BODY.PEEK), LOGOUT.
import tls from 'node:tls';
import net from 'node:net';

const TEMPS_MAX = 20000;

/** Chaîne IMAP entre guillemets (\ et " échappés) ; caractère de contrôle refusé. @param {string} s */
export function guillemets(s) {
  const t = String(s);
  if (/[\r\n\0]/.test(t)) throw new Error('caractère interdit');
  return `"${t.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Date IMAP « 01-Dec-2026 » d'une date AAAA-MM-JJ. @param {string} jour */
export function dateImap(jour) {
  const [a, m, j] = String(jour).split('-').map(Number);
  const mois = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1];
  if (!a || !mois || !j) throw new Error('date illisible');
  return `${String(j).padStart(2, '0')}-${mois}-${a}`;
}

/**
 * Connexion IMAP minimale. o.tls = false seulement pour les tests (serveur local sans chiffrement).
 * @param {{ hote: string, port: number, tls?: boolean, temps?: number }} o
 */
export async function ouvrir({ hote, port, tls: chiffre = true, temps = TEMPS_MAX }) {
  const sock = chiffre ? tls.connect({ host: hote, port, servername: hote }) : net.connect({ host: hote, port });
  sock.setTimeout(temps);
  // 08/12 (vu en production : délai de 60 s dépassé) : les morceaux reçus sont gardés en liste et collés une seule fois quand
  // on en a besoin ; avant, chaque morceau recopiait tout le tampon (temps au carré sur une pièce jointe de plusieurs Mo).
  let tampon = Buffer.alloc(0), recus = [], nRecus = 0, attente = null, fini = null, n = 0;
  const coller = () => { if (recus.length) { tampon = Buffer.concat([tampon, ...recus]); recus = []; nRecus = 0; } };
  const reveiller = () => { if (attente) { const a = attente; attente = null; a(); } };
  sock.on('data', (d) => { recus.push(d); nRecus += d.length; reveiller(); });
  sock.on('error', (e) => { fini = e; reveiller(); });
  sock.on('timeout', () => { fini = new Error('serveur IMAP muet (délai dépassé)'); sock.destroy(); reveiller(); });
  sock.on('close', () => { fini = fini || new Error('connexion IMAP fermée'); reveiller(); });
  const attendre = () => new Promise((ok) => { attente = ok; });
  async function ligne() { // une ligne de réponse, littéraux {n} compris : { texte, litteraux: Buffer[] }
    let texte = '';
    const litteraux = [];
    for (;;) {
      let i;
      coller();
      while ((i = tampon.indexOf('\r\n')) < 0) { if (fini) throw fini; await attendre(); coller(); }
      const morceau = tampon.subarray(0, i).toString('latin1');
      tampon = tampon.subarray(i + 2);
      texte += morceau;
      const m = /\{(\d+)\}$/.exec(morceau);
      if (!m) return { texte, litteraux };
      const taille = Number(m[1]);
      while (tampon.length + nRecus < taille) { if (fini) throw fini; await attendre(); }
      coller();
      litteraux.push(Buffer.from(tampon.subarray(0, taille)));
      tampon = tampon.subarray(taille);
    }
  }
  const accueil = await ligne();
  if (!/^\* OK/i.test(accueil.texte)) { sock.destroy(); throw new Error('accueil IMAP inattendu'); }
  /** Envoie une commande ; rend les réponses « * » ; statut autre que OK = erreur (sans la commande, jamais le mot de passe). */
  async function commande(cmd) {
    const tag = `q${++n}`;
    sock.write(`${tag} ${cmd}\r\n`);
    const reponses = [];
    for (;;) {
      const l = await ligne();
      if (l.texte.startsWith(`${tag} `)) {
        if (!/^\S+ OK/i.test(l.texte)) throw new Error(`refus du serveur IMAP : ${l.texte.slice(tag.length + 1, tag.length + 120)}`);
        return reponses;
      }
      reponses.push(l);
    }
  }
  return {
    commande,
    async fermer() { try { await commande('LOGOUT'); } catch { /* déjà fermé */ } sock.destroy(); },
  };
}

// --- MIME : pièces jointes d'un message brut
const decQp = (s) => Buffer.from(s.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (m, h) => String.fromCharCode(parseInt(h, 16))), 'latin1');
/** Mots encodés des en-têtes (=?utf-8?B?…?= / =?utf-8?Q?…?=). @param {string} s */
export function motsEncodes(s) {
  return String(s || '').replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=\s*(?==\?)/gi, '=?$1?$2?$3?=').replace(/=\?([^?]+)\?([BQ])\?([^?]*)\?=/gi, (m, cs, enc, txt) => {
    const b = enc.toUpperCase() === 'B' ? Buffer.from(txt, 'base64') : decQp(txt.replace(/_/g, ' '));
    return /utf-?8/i.test(cs) ? b.toString('utf8') : b.toString('latin1');
  });
}
function entetes(brut) {
  const h = {};
  for (const l of brut.replace(/\r?\n[ \t]+/g, ' ').split(/\r?\n/)) { const i = l.indexOf(':'); if (i > 0) h[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim(); }
  return h;
}
const param = (v, nom) => {
  const etoile = new RegExp(`${nom}\\*=([^']*)'[^']*'([^;]+)`, 'i').exec(v || ''); // RFC 2231 : filename*=utf-8''nom%20…
  if (etoile) { try { return decodeURIComponent(etoile[2].trim()); } catch { return etoile[2].trim(); } }
  const m = new RegExp(`${nom}\\s*=\\s*("([^"]*)"|[^;\\s]+)`, 'i').exec(v || '');
  return m ? motsEncodes(m[2] !== undefined ? m[2] : m[1]) : '';
};

/**
 * Pièces jointes d'un message brut (PDF, XML, ZIP seulement), avec l'expéditeur, le sujet et la date du message.
 * @param {Buffer} brut @returns {{ de: string, sujet: string, date: string, pieces: { nom: string, type: string, contenu: Buffer }[] }}
 */
export function lireMessage(brut) {
  const texte = brut.toString('latin1');
  const fin = texte.search(/\r?\n\r?\n/);
  const h = entetes(fin < 0 ? texte : texte.slice(0, fin));
  const pieces = [];
  (function parcourir(t, profondeur) {
    if (profondeur > 6) return;
    const s = t.search(/\r?\n\r?\n/);
    const he = entetes(s < 0 ? t : t.slice(0, s)), corps = s < 0 ? '' : t.slice(s).replace(/^\r?\n\r?\n/, '');
    const type = (he['content-type'] || 'text/plain').toLowerCase();
    if (type.startsWith('multipart/')) {
      const b = param(he['content-type'], 'boundary');
      if (!b) return;
      for (const p of corps.split(`--${b}`).slice(1)) { if (p.startsWith('--')) break; parcourir(p.replace(/^\r?\n/, ''), profondeur + 1); }
      return;
    }
    const nom = param(he['content-disposition'], 'filename') || param(he['content-type'], 'name');
    const garde = /\.(pdf|xml|zip)$/i.test(nom) || /application\/pdf/.test(type);
    if (!nom && !/application\/pdf/.test(type)) return;
    if (!garde) return;
    const enc = (he['content-transfer-encoding'] || '').toLowerCase();
    const contenu = enc === 'base64' ? Buffer.from(corps.replace(/[^A-Za-z0-9+/=]/g, ''), 'base64') : enc === 'quoted-printable' ? decQp(corps) : Buffer.from(corps, 'latin1');
    pieces.push({ nom: nom || 'piece.pdf', type: type.split(';')[0], contenu });
  })(texte, 0);
  return { de: motsEncodes(h.from || ''), sujet: motsEncodes(h.subject || ''), date: h.date || '', pieces };
}
