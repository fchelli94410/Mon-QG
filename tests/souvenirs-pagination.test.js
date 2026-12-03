import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SUPABASE_URL = 'https://faux.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'cle';
const { fichiersDesAnnees } = await import('../api/_souvenirs.js');
const lignes = Array.from({ length: 1200 }, (_, i) => ({ id: `d${String(i).padStart(5, '0')}`, titre: `2026-01 - f${i}.pdf`, lien: 'l', meta: { dossier: 'D' } }));
const faux = (coupures = 0) => { let n = 0; const urls = []; globalThis.fetch = async (u) => { urls.push(u); const url = new URL(u); const lim = Number(url.searchParams.get('limit')); const apres = url.searchParams.get('id'); const dep = apres ? lignes.findIndex((l) => `gt.${l.id}` === apres) + 1 : 0;
  if (n++ < coupures) return { ok: false, status: 500, text: async () => '{"code":"57014","message":"canceling statement due to statement timeout"}' };
  return { ok: true, text: async () => JSON.stringify(lignes.slice(dep, dep + lim)) }; }; return urls; };
test('pagination par identifiant : tout est lu, sans décalage', async () => {
  const urls = faux(); const r = await fichiersDesAnnees([2026]);
  assert.equal(r.length, 1200); assert.ok(urls.every((u) => !u.includes('offset=')));
});
test('coupure de la base (57014) : même page en plus petit, puis succès', async () => {
  faux(2); assert.equal((await fichiersDesAnnees([2026])).length, 1200);
});
test('coupure répétée : l\'erreur remonte (jamais un faux « tout est bon »)', async () => {
  faux(10); await assert.rejects(fichiersDesAnnees([2026]), /57014/);
});
