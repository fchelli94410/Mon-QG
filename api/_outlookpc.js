// 26/11 (demande de Franck) : sur le PC, un lien de mail ouvre le mail dans Outlook classique (Office16), pas dans
// Outlook web qui redemande de se connecter. Le lien passe par /api/home?op=ouvrirmail&id=… : le serveur convertit
// l'id du mail en EntryID (Microsoft Graph translateExchangeIds) et la page lance « outlook:<EntryID> », que Windows
// confie à OUTLOOK.EXE /select (clé HKCU\Software\Classes\outlook posée sur le PC avec l'accord de Franck).
// Le lien web reste en secours (bouton « Ouvrir sur le web », iPhone inchangé).
import { PRENOM } from './_config.js';
const G = 'https://graph.microsoft.com/v1.0';
export const BASE_QG = () => process.env.MONQG_URL || 'https://mon-qg.vercel.app';
export const ID_OK = /^[A-Za-z0-9_=+\/-]{20,300}$/;

// Id du mail à partir d'un lien Outlook web (…/owa/?ItemID=AAMk…%2F…%2B…) ou d'un id Graph.
// L'ItemID d'OWA est un id EWS (avec + et /) : Graph veut la forme REST (- et _).
export function idDuLien(lien) {
  const s = String(lien || '');
  const m = s.match(/[?&]ItemID=([^&#]+)/i);
  const brut = m ? (() => { try { return decodeURIComponent(m[1]); } catch { return m[1]; } })() : (/^https?:/i.test(s) ? '' : s);
  const id = brut.replace(/\//g, '-').replace(/\+/g, '_');
  return ID_OK.test(id) ? id : '';
}

// Lien « Outlook du PC » (absolu : sert aussi dans les réponses du connecteur Claude). Rien si le lien n'est pas un mail.
export function lienPC(lienOuId) {
  const id = idDuLien(lienOuId);
  return id ? BASE_QG() + '/api/home?op=ouvrirmail&id=' + encodeURIComponent(id) : null;
}

// Les id d'Exchange (REST) remplacent « / » par « - » et « + » par « _ » (vérifié le 26/11 sur le PC de Franck).
const octets = (id) => Buffer.from(String(id).replace(/-/g, '/').replace(/_/g, '+'), 'base64');

// Un id REST « classique » (AAMk…, type 3) contient l'EntryID d'Outlook : 00 03 <long. 2 o.> <boîte> 00 <long. 2 o.> <EntryID>.
// Aucun appel à Microsoft. Les id « immuables » (AAkA…, type 9) n'en contiennent pas : null.
export function entryIdLocal(id) {
  const b = octets(id);
  if (b.length < 50 || b[0] !== 0 || b[1] !== 3) return null;
  const i = 4 + b.readUInt16LE(2) + 1;
  if (i + 2 > b.length) return null;
  const n = b.readUInt16LE(i);
  const e = b.subarray(i + 2, i + 2 + n);
  return n >= 46 && e.length === n ? e.toString('hex').toUpperCase() : null;
}

// EntryID (hexadécimal) du mail, ou null : lu dans l'id ; sinon (id immuable des cartes) on relit le mail chez Microsoft
// SANS l'en-tête « ImmutableId » : Graph renvoie alors l'id classique, qui contient l'EntryID.
// (26/11 : translateExchangeIds est refusé, 403 ErrorAccessDenied, avec le jeton de Mon QG.)
export async function entryIdHex(at, id, f = fetch) {
  const local = entryIdLocal(id);
  if (local || !at) return local;
  try {
    const H = { headers: { Authorization: 'Bearer ' + at } };
    const r = await f(G + '/me/messages/' + encodeURIComponent(id) + '?$select=id,internetMessageId', H);
    if (!r.ok) { console.warn('outlook pc : mail illisible', r.status, (await r.text()).slice(0, 200)); return null; }
    const m = await r.json();
    const hex = entryIdLocal(m.id);
    if (hex || !m.internetMessageId) return hex;
    // 26/11 : Graph renvoie l'id immuable tel quel ; une RECHERCHE par n° du message renvoie l'id classique
    const q = await f(G + "/me/messages?$select=id&$top=5&$filter=internetMessageId eq '" + encodeURIComponent(m.internetMessageId.replace(/'/g, "''")) + "'", H);
    if (!q.ok) { console.warn('outlook pc : recherche refusée', q.status); return null; }
    for (const x of (await q.json()).value || []) { const h = entryIdLocal(x.id); if (h) return h; }
    console.warn('outlook pc : aucun id classique trouvé');
    return null;
  } catch (e) { console.warn('outlook pc :', e.message); return null; }
}

const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Page qui lance Outlook du PC tout de suite, avec un gros bouton (plan B) et le lien web en secours.
export function pageOuvrir(hex, web) {
  const o = 'outlook:' + hex;
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Ouvrir le mail</title><style>
body{margin:0;background:#F6F5F1;color:#3a3a38;font:500 24px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif;display:flex;min-height:100vh;align-items:center;justify-content:center}
main{max-width:640px;width:100%;padding:24px;box-sizing:border-box;text-align:center}
p{margin:0 0 28px}
a.b{display:block;padding:24px;border-radius:18px;background:#dce8f5;color:#24476b;text-decoration:none;font-weight:600;font-size:28px;margin-bottom:20px}
a.w{color:#5a5a57;font-size:20px}
</style></head><body><main>
<p>Le mail s’ouvre dans Outlook.</p>
<a class="b" id="o" href="${esc(o)}">Ouvrir dans Outlook</a>
${web ? `<a class="w" href="${esc(web)}">Ouvrir sur le web</a>` : ''}
</main><script>
var o=${JSON.stringify(o)};
// 26/11 : on attend que ${PRENOM} REVIENNE dans le navigateur (après Outlook ou après la question « Ouvrir Outlook ? »)
// pour refermer cet onglet ou revenir à Mon QG. Avant, la page partait dès la perte du focus et annulait la question de Chrome.
var parti=false;
window.addEventListener('blur',function(){parti=true});
window.addEventListener('focus',function(){if(!parti)return;setTimeout(function(){if(history.length>1)history.back();else try{window.close()}catch(e){}},300)});
setTimeout(function(){location.href=o},300);
</script></body></html>`;
}
