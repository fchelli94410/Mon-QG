import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SUPABASE_URL = 'https://faux.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'cle';
const { fichiersDesAnnees } = await import('../api/_souvenirs.js');
const lignes = Array.from({ length: 1200 }, (_, i) => ({ id: `fichier:d${String(i).padStart(5, '0')}`, titre: `2026-01 - f${i}.pdf`, lien: 'l', meta: { dossier: 'D' } }));
const faux = (coupures = 0) => { let n = 0; const urls = []; globalThis.fetch = async (u) => { urls.push(u); const url = new URL(u); const lim = Number(url.searchParams.get('limit')); const ids = url.searchParams.getAll('id'); const apres = ids.find((x) => x.startsWith('gt.')); const dep = apres ? lignes.findIndex((l) => `gt.${l.id}` === apres) + 1 : 0;
  if (n++ < coupures) return { ok: false, status: 500, text: async () => '{"code":"57014","message":"canceling statement due to statement timeout"}' };
  return { ok: true, text: async () => JSON.stringify(lignes.slice(dep, dep + lim)) }; }; return urls; };
test('pagination par identifiant : tout est lu, sans décalage', async () => {
  const urls = faux(); const r = await fichiersDesAnnees([2026], { frais: true });
  assert.equal(r.length, 1200); assert.ok(urls.every((u) => !u.includes('offset=')));
});
test('coupure de la base (57014) : même page en plus petit, puis succès', async () => {
  faux(2); assert.equal((await fichiersDesAnnees([2026], { frais: true })).length, 1200);
});
test('coupure répétée : l\'erreur remonte (jamais un faux « tout est bon »)', async () => {
  faux(10); await assert.rejects(fichiersDesAnnees([2026], { frais: true }), /57014/);
});
test('04/12 : lecture limitée à la tranche « fichier: » de la clé (jamais toute la table)', async () => {
  const urls = faux(); await fichiersDesAnnees([2025], { frais: true });
  for (const u of urls) { const ids = new URL(u).searchParams.getAll('id'); assert.ok(ids.includes('lt.fichies'), u); assert.ok(ids.some((x) => x === 'gte.fichier:' || x.startsWith('gt.fichier:')), u); }
});
test('04/12 : la borne de fin reste après tous les « fichier:… » même si la base ignore la ponctuation (0 fichier lu en ligne)', async () => {
  const urls = faux(); await fichiersDesAnnees([2025], { frais: true });
  const fin = new URL(urls[0]).searchParams.getAll('id').find((x) => x.startsWith('lt.')).slice(3);
  for (const c of [new Intl.Collator('fr', { ignorePunctuation: true }), new Intl.Collator('fr')]) for (const id of ['fichier:01ABC', 'fichier:zzz', 'fichier:!']) assert.ok(c.compare(id, fin) < 0, `${id} < ${fin}`);
});
test('04/12 : liste gardée 10 min (28 s par calcul sinon), relue si frais', async () => {
  const urls = faux(); await fichiersDesAnnees([2030], { frais: true }); const n = urls.length;
  await fichiersDesAnnees([2030]); assert.equal(urls.length, n);
  await fichiersDesAnnees([2030], { frais: true }); assert.ok(urls.length > n);
});
