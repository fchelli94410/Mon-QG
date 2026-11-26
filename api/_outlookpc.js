// 26/11 (demande de Franck) : sur le PC, un lien de mail ouvre le mail dans Outlook classique (Office16), pas dans
// Outlook web qui redemande de se connecter. Le lien passe par /api/home?op=ouvrirmail&id=… : le serveur convertit
// l'id du mail en EntryID (Microsoft Graph translateExchangeIds) et la page lance « outlook:<EntryID> », que Windows
// confie à OUTLOOK.EXE /select (clé HKCU\Software\Classes\outlook posée sur le PC avec l'accord de Franck).
// Le lien web reste en secours (bouton « Ouvrir sur le web », iPhone inchangé).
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

const b64VersHex = (b) => Buffer.from(String(b).replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('hex').toUpperCase();

// EntryID (hexadécimal) du mail, ou null. Essaie l'id REST, puis l'id immuable, puis la propriété MAPI PR_ENTRYID.
export async function entryIdHex(at, id, f = fetch) {
  const H = { Authorization: 'Bearer ' + at, 'Content-Type': 'application/json' };
  for (const sourceIdType of ['restId', 'restImmutableEntryId']) {
    try {
      const r = await f(G + '/me/translateExchangeIds', { method: 'POST', headers: H, body: JSON.stringify({ inputIds: [id], sourceIdType, targetIdType: 'entryId' }) });
      if (!r.ok) continue;
      const v = ((await r.json()).value || [])[0];
      if (v && v.targetId) { const hex = b64VersHex(v.targetId); if (hex.length >= 40) return hex; }
    } catch { /* on essaie la suite */ }
  }
  try {
    const r = await f(G + '/me/messages/' + encodeURIComponent(id) + "?$select=id&$expand=singleValueExtendedProperties($filter=id eq 'Binary 0x0FFF')", { headers: H });
    if (r.ok) {
      const p = (((await r.json()).singleValueExtendedProperties) || [])[0];
      if (p && p.value) { const hex = b64VersHex(p.value); if (hex.length >= 40) return hex; }
    }
  } catch { /* rien */ }
  return null;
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
// Outlook a pris la main : on referme cet onglet (ou on revient à Mon QG s'il s'est ouvert dans le même onglet)
window.addEventListener('blur',function(){setTimeout(function(){if(history.length>1)history.back();else try{window.close()}catch(e){}},1500)},{once:true});
location.href=o;
</script></body></html>`;
}
