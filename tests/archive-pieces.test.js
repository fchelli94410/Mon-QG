// Lot 74a-archive (étape 74) : copie de sécurité de chaque pièce notée d'un exercice et relecture de son empreinte.
// Cas : docs/lancements/LOT-74a-archive.json. Microsoft Graph est joué par un faux OneDrive en mémoire ; tous les contenus sont inventés.
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { depotMemoire } from '../api/_pieces.js';
import { estCopieArchive, nomArchive } from '../api/_archive_nom.js';
import { repondreArchive, lienArchive, cleArchive } from '../api/_compta_archive.js';
import { archiver } from '../compta/archive/archive.mjs';
import { quickXorHash, prendreFichier, nouveauCompte } from '../compta/preuves/fichier-direct.js';
import { fichierTechnique } from '../api/_scans.js';
import { opAutorisee } from '../api/_compta_acces.js';

const AN = 2031;
const sha = (t) => createHash('sha256').update(t).digest('hex');
const lire = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
const vraiFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = vraiFetch; });

/** faux OneDrive : fichiers { id, nom, octets, dossier }, copie différée de `retard` listes */
function fauxOneDrive({ retard = 0, partage = false, statutCopie = 202, pageCassee = false, sansXor = false, corrompre = false } = {}) {
  const f = new Map(), dossiers = new Map(); let n = 0, listes = 0;
  const attente = [], appels = [];
  const od = { f, dossiers, appels, retard, partage,
    ajouter(id, texte, nom = id + '.pdf', dossier = 'source') { f.set(id, { id, nom, octets: Buffer.from(texte), dossier }); },
    copies() { return [...f.values()].filter((x) => estCopieArchive(x.nom)); } };
  const fiche = (x) => ({ id: x.id, name: x.nom, size: x.octets.length, file: { hashes: sansXor ? {} : { quickXorHash: quickXorHash(x.octets) } }, '@microsoft.graph.downloadUrl': `https://faux.sharepoint.com/${x.id}` });
  const rep = (status, corps) => new Response(corps === undefined ? null : JSON.stringify(corps), { status });
  globalThis.fetch = async (url, init = {}) => {
    const u = decodeURIComponent(String(url)), m = init.method || 'GET';
    appels.push(`${m} ${u}`);
    if (u.startsWith('https://faux.sharepoint.com/')) { const x = f.get(u.split('/').pop()); return x ? new Response(x.octets) : rep(404, {}); }
    let r;
    if (m === 'POST' && (r = /\/root(?::\/(.*):)?\/children$/.exec(u))) {
      const b = JSON.parse(init.body), p = (r[1] ? r[1] + '/' : '') + b.name;
      assert.equal(b['@microsoft.graph.conflictBehavior'], 'fail');
      if (dossiers.has(p)) return rep(409, {});
      dossiers.set(p, 'd' + ++n); return rep(201, { id: 'd' + n });
    }
    if (m === 'POST' && (r = /\/items\/([^/]+)\/copy/.exec(u))) {
      if (statutCopie !== 202) return rep(statutCopie, {});
      const b = JSON.parse(init.body), s = f.get(r[1]);
      attente.push({ listes: listes + retard, x: { id: 'c' + ++n, nom: b.name, octets: corrompre ? Buffer.from('abime') : s.octets, dossier: b.parentReference.id } });
      return rep(202);
    }
    assert.equal(m, 'GET', 'aucune suppression ni modification : ' + m);
    if ((r = /\/items\/([^/?]+)\/children/.exec(u))) {
      listes++;
      for (const a of attente.splice(0)) if (a.listes < listes) f.set(a.x.id, a.x); else attente.push(a);
      if (pageCassee) return u.includes('page=2') ? rep(404, {}) : rep(200, { value: [], '@odata.nextLink': String(url).split('?')[0] + '?page=2' });
      return rep(200, { value: [...f.values()].filter((x) => x.dossier === r[1]).map(fiche) });
    }
    if ((r = /\/items\/([^/?]+)/.exec(u))) { const x = f.get(r[1]); return x ? rep(200, fiche(x)) : rep(404, {}); }
    if ((r = /\/root:\/([^?]+?)(\?|$)/.exec(u))) { const id = dossiers.get(r[1]); return id ? rep(200, { id, name: r[1], folder: {}, parentReference: { driveId: 'D' }, ...(partage === true || partage === r[1] ? { shared: { scope: 'users' } } : {}) }) : rep(404, {}); }
    throw new Error('appel imprévu ' + m + ' ' + u);
  };
  return od;
}
/** base d'essai : pièces { id, texte, domaine, rangs, liee, gerant } */
async function base(pieces, { liens } = {}) {
  const depot = depotMemoire();
  for (const p of pieces) {
    const d = p.domaine || 'lmnp', k = `base-pieces-index:${d}:${AN}`, i = (await depot.etatLire(k)) || { ids: [], nb: {} };
    await depot.etatEcrire(k, { ...i, ids: [...i.ids, p.id] });
    await depot.etatEcrire(`base-pieces:${d}:${AN}:${p.id}`, { fichier: p.id, nom: p.id + '.pdf', empreinte: p.empreinte ?? sha(p.texte), pieces: (p.rangs || [1]).map((rang) => ({ rang, type: 'facture' })) });
  }
  const l = liens || pieces.flatMap((p) => (p.rangs || [1]).map((r) => ({ piece: `${p.id}#${r}`, ligne: p.gerant || p.liee === false ? null : 'l1', gerant: p.gerant ? { source: 'g' } : null })));
  await depot.etatEcrire(`base-liens:${AN}`, { maj: 'x', liens: l });
  return depot;
}
/** passage complet : vrai robot, vraie appli, faux OneDrive */
async function passage(depot, { avant = async () => {}, surcharge = () => undefined } = {}) {
  const lignes = [], compte = nouveauCompte();
  const post = async (q, corps) => { await avant(corps); return repondreArchive(corps, AN, { depot, at: 'jeton', maintenant: () => '2031-06-01T00:00:00Z' }); };
  const appel = async (q, corps) => corps ? surcharge(corps) || post(q, corps) : prendreFichier(q, { compte, dormir: async () => {}, masquer: () => {}, demander: async (x) => { const u = new URLSearchParams(x); return lienArchive(u.get('quoi'), u.get('sha'), AN, { depot, at: 'jeton', rang: Number(u.get('rang') || 0) }); } });
  const code = await archiver(AN, { appel, log: (m) => lignes.push(m), dormir: async () => {} });
  return { code, journal: lignes.join('\n') };
}

test('74a-1 : pièces jamais archivées → copies relues justes, notées, passage vert ; plusieurs pièces par fichier et pièce de gérant comptées', async () => {
  const od = fauxOneDrive({ retard: 2 });
  od.ajouter('a', 'facture A'); od.ajouter('b', 'facture B');
  const depot = await base([{ id: 'a', texte: 'facture A', rangs: [1, 2] }, { id: 'b', texte: 'facture B', gerant: true }]);
  const r = await passage(depot);
  assert.equal(r.code, 0, r.journal);
  assert.deepEqual(od.copies().map((x) => x.nom).sort(), [nomArchive(sha('facture A'), 'a.pdf'), nomArchive(sha('facture B'), 'b.pdf')].sort());
  assert.match(r.journal, /pièces 3, liées 3, empreintes 2/);
  assert.match(r.journal, /copies relues justes 2 sur 2, 0 écart/);
  const reg = await depot.etatLire(cleArchive(AN));
  assert.equal(Object.keys(reg.copies).length, 2);
  assert.equal(reg.garder_jusqu_au, '2041-12-31');
});
test('74a-2 : même contenu rangé deux fois → une seule copie, vert ; la première source introuvable, la seconde sert', async () => {
  const od = fauxOneDrive(); od.ajouter('b', 'meme');
  const r = await passage(await base([{ id: 'a', texte: 'meme' }, { id: 'b', texte: 'meme' }]));
  assert.equal(r.code, 0, r.journal); assert.equal(od.copies().length, 1);
});
test('74a-3 : deuxième passage → aucune copie refaite, tout est relu', async () => {
  const od = fauxOneDrive(); od.ajouter('a', 'x'); const depot = await base([{ id: 'a', texte: 'x' }]);
  await passage(depot); od.appels.length = 0;
  const r = await passage(depot);
  assert.equal(r.code, 0); assert.ok(!od.appels.some((x) => /\/copy/.test(x)));
  assert.ok(od.appels.some((x) => x.startsWith('GET https://faux.sharepoint.com/c')), 'copie relue en entier');
});
test('74a-4 : original changé ou introuvable sans copie → aucune copie, rouge ; introuvable avec copie juste → vert', async () => {
  const od = fauxOneDrive(); od.ajouter('a', 'nouveau contenu');
  const depot = await base([{ id: 'a', texte: 'ancien contenu' }, { id: 'z', texte: 'parti' }]);
  const r = await passage(depot);
  assert.equal(r.code, 1); assert.equal(od.copies().length, 0);
  assert.match(r.journal, /original changé 1/); assert.match(r.journal, /original introuvable 1/);
  const od2 = fauxOneDrive(); od2.ajouter('a', 'x'); const d2 = await base([{ id: 'a', texte: 'x' }]);
  await passage(d2); od2.f.delete('a');
  assert.equal((await passage(d2)).code, 0);
});
test('74a-5 : original changé entre la relecture et la demande de copie → aucune copie', async () => {
  const od = fauxOneDrive(); od.ajouter('a', 'x'); const depot = await base([{ id: 'a', texte: 'x' }]);
  const r = await passage(depot, { avant: async (c) => { if (c.mode === 'copier') od.ajouter('a', 'y'); } });
  assert.equal(r.code, 1); assert.equal(od.copies().length, 0);
});
test('74a-6 : copie modifiée à la main → écart rouge, empreinte de la base inchangée, rien supprimé', async () => {
  const od = fauxOneDrive(); od.ajouter('a', 'x'); const depot = await base([{ id: 'a', texte: 'x' }]);
  await passage(depot); const avant = JSON.stringify(await depot.etatLire(cleArchive(AN)));
  od.copies()[0].octets = Buffer.from('falsifiee');
  const r = await passage(depot);
  assert.equal(r.code, 1); assert.match(r.journal, /copie différente 1/); assert.equal(od.copies().length, 1);
  assert.equal(JSON.stringify(await depot.etatLire(cleArchive(AN))), avant);
});
test('74a-7 : copie disparue → refaite, mais passage rouge une fois ; vert au suivant', async () => {
  const od = fauxOneDrive(); od.ajouter('a', 'x'); const depot = await base([{ id: 'a', texte: 'x' }]);
  await passage(depot); od.f.delete(od.copies()[0].id);
  const r = await passage(depot);
  assert.equal(r.code, 1); assert.match(r.journal, /copie disparue 1/); assert.equal(od.copies().length, 1);
  assert.equal((await passage(depot)).code, 0);
});
test('74a-8 : passage coupé après la copie → la copie présente est relue et notée, pas de deuxième', async () => {
  const od = fauxOneDrive(); od.ajouter('a', 'x'); const depot = await base([{ id: 'a', texte: 'x' }]);
  await passage(depot); depot.etat.delete(cleArchive(AN));
  const r = await passage(depot);
  assert.equal(r.code, 0); assert.equal(od.copies().length, 1); assert.ok(await depot.etatLire(cleArchive(AN)));
});
test('74a-9 : copie abîmée par OneDrive, jamais arrivée, service saturé, stockage plein → rouge, jamais « 0 écart »', async () => {
  for (const [o, motif] of [[{ corrompre: true }, /copie différente 1/], [{ retard: 99 }, /copie en attente 1/], [{ statutCopie: 507 }, /stockage-plein/], [{ statutCopie: 503 }, /injoignable 1/], [{ sansXor: true }, /à prouver 1/]]) {
    const od = fauxOneDrive(o); od.ajouter('a', 'x');
    const r = await passage(await base([{ id: 'a', texte: 'x' }]));
    assert.equal(r.code, 1, JSON.stringify(o)); assert.match(r.journal, motif); assert.doesNotMatch(r.journal, /, 0 écart/);
  }
});
test('74a-10 : dossier partagé, liste incomplète → arrêt avant toute copie, code fixe', async () => {
  const od = fauxOneDrive({ partage: true }); od.ajouter('a', 'x');
  for (const p of ['00 - Claude', '00 - Claude/Archive des pièces', `00 - Claude/Archive des pièces/${AN}`]) od.dossiers.set(p, 'dd' + p.length);
  let r = await passage(await base([{ id: 'a', texte: 'x' }]));
  assert.equal(r.code, 1); assert.match(r.journal, /dossier-partage/); assert.equal(od.copies().length, 0);
  const o2 = fauxOneDrive({ pageCassee: true }); o2.ajouter('a', 'x'); o2.dossiers.set(`00 - Claude/Archive des pièces/${AN}`, 'q');
  r = await passage(await base([{ id: 'a', texte: 'x' }]));
  assert.equal(r.code, 1); assert.match(r.journal, /liste-incomplete/); assert.equal(o2.copies().length, 0);
});
test('74a-10 bis : un dossier parent partagé arrête aussi, même quand le dossier de l\'exercice vient d\'être créé', async () => {
  for (const p of ['00 - Claude', '00 - Claude/Archive des pièces']) {
    const od = fauxOneDrive({ partage: p }); od.ajouter('a', 'x');
    const r = await passage(await base([{ id: 'a', texte: 'x' }]));
    assert.equal(r.code, 1); assert.match(r.journal, /dossier-partage/, p); assert.equal(od.copies().length, 0, p);
  }
});
test('74a-10 ter : copie déjà là au moment de la demande → aucune deuxième demande ; attente demandée par OneDrive suivie', async () => {
  const od = fauxOneDrive(); od.ajouter('a', 'x'); const depot = await base([{ id: 'a', texte: 'x' }]);
  await passage(depot); od.appels.length = 0;
  const o = Buffer.from('x'), demande = { mode: 'copier', sha: sha('x'), taille: 1, quickXor: quickXorHash(o) };
  assert.deepEqual(await repondreArchive(demande, AN, { depot, at: 'j' }), { ok: true, deja: true });
  assert.ok(!od.appels.some((x) => /\/copy/.test(x)));
  od.f.delete(od.copies()[0].id);
  const f = globalThis.fetch, attentes = []; let n = 0;
  globalThis.fetch = async (u, i) => (/\/copy/.test(String(u)) && n++ === 0 ? new Response('{}', { status: 429, headers: { 'retry-after': '3' } }) : f(u, i));
  assert.deepEqual(await repondreArchive(demande, AN, { depot, at: 'j', dormir: async (ms) => { attentes.push(ms); } }), { ok: true });
  assert.deepEqual(attentes, [3000]);
});
test('74a-11 bis : note refusée ou liste de copies raccourcie en route → rouge', async () => {
  const od = fauxOneDrive(); od.ajouter('a', 'x');
  let r = await passage(await base([{ id: 'a', texte: 'x' }]), { surcharge: (c) => (c.mode === 'noter' ? { ok: false, code: 'note-non-relue' } : undefined) });
  assert.equal(r.code, 1); assert.match(r.journal, /non notée 1/);
  const vide = async (q, c) => (c && c.mode === 'etat' ? { ok: true, pieces: 2, liees: 2, lieesSansPiece: 0, sansEmpreinte: 0, fichiers: [{ sha: sha('x'), copie: true, notee: true }, { sha: sha('x'), copie: true, notee: true }] } : c ? { ok: true } : { ok: true, empreinte: sha('x'), contenu: Buffer.from('x').toString('base64') });
  const l = []; const code = await archiver(AN, { appel: vide, log: (m) => l.push(m), dormir: async () => {} });
  assert.equal(code, 1); assert.doesNotMatch(l.join('\n'), /, 0 écart/);
});
test('74a-11 ter : la base n\'est relue qu\'à chaque état, pas pour chaque fichier', async () => {
  const od = fauxOneDrive(), ids = ['a', 'b', 'c', 'd', 'e', 'f']; for (const i of ids) od.ajouter(i, 'contenu ' + i);
  const depot = await base(ids.map((i) => ({ id: i, texte: 'contenu ' + i })));
  let lectures = 0, etats = 0; const p = depot.etatPrefixe.bind(depot); depot.etatPrefixe = async (x) => { if (x.startsWith('base-pieces:lmnp')) lectures++; return p(x); };
  assert.equal((await passage(depot, { avant: async (c) => { if (c.mode === 'etat') etats++; } })).code, 0);
  assert.equal(lectures, etats);
});
test('74a-11 : aucune pièce, liens absents ou vides, fichier sans empreinte, pièce liée absente de la base → rouge', async () => {
  fauxOneDrive();
  assert.match((await passage(depotMemoire())).journal, /aucune-piece/);
  for (const liens of [[], null]) {
    const od = fauxOneDrive(); od.ajouter('a', 'x'); const d = await base([{ id: 'a', texte: 'x' }]);
    if (liens) await d.etatEcrire(`base-liens:${AN}`, { liens }); else d.etat.delete(`base-liens:${AN}`);
    const r = await passage(d); assert.equal(r.code, 1); assert.match(r.journal, /liens-absents/);
  }
  let od = fauxOneDrive(); od.ajouter('a', 'x');
  let r = await passage(await base([{ id: 'a', texte: 'x' }, { id: 'b', texte: '', empreinte: '' }]));
  assert.equal(r.code, 1); assert.match(r.journal, /sans empreinte 1/); assert.doesNotMatch(r.journal, /, 0 écart/);
  od = fauxOneDrive(); od.ajouter('a', 'x');
  r = await passage(await base([{ id: 'a', texte: 'x' }], { liens: [{ piece: 'a#1', ligne: 'l' }, { piece: 'fantome#1', ligne: 'm' }, { piece: 'non-liee#1', ligne: null }] }));
  assert.equal(r.code, 1); assert.match(r.journal, /liée sans pièce 1/);
});
test('74a-12 : deux domaines, deux empreintes pour le même fichier → les deux gardées, celle qui n\'existe plus dite', async () => {
  const od = fauxOneDrive(); od.ajouter('a', 'neuf');
  const r = await passage(await base([{ id: 'a', texte: 'neuf' }, { id: 'a', texte: 'vieux', domaine: 'fci' }]));
  assert.equal(r.code, 1); assert.match(r.journal, /empreintes 2/); assert.match(r.journal, /original changé 1/); assert.equal(od.copies().length, 1);
});
test('74a-13 : empreinte étrangère, malformée ou copie non conforme refusées par l\'appli ; aucun identifiant accepté ni rendu', async () => {
  const od = fauxOneDrive(); od.ajouter('a', 'x'); od.ajouter('prive', 'secret');
  const depot = await base([{ id: 'a', texte: 'x' }]), d = { depot, at: 'j' }, x = Buffer.from('secret');
  assert.deepEqual(await repondreArchive({ mode: 'copier', sha: sha('secret'), taille: x.length, quickXor: quickXorHash(x) }, AN, d), { ok: false, code: 'empreinte-inconnue' });
  assert.deepEqual(await lienArchive('original', sha('secret'), AN, d), { ok: false, erreur: 'empreinte-inconnue' });
  assert.deepEqual(await lienArchive('autre', sha('x'), AN, d), { ok: false, erreur: 'demande-illisible' });
  assert.equal((await repondreArchive({ mode: 'noter', copies: [{ sha: sha('x'), taille: 1, quickXor: 'AA' }] }, AN, d)).ok, false);
  assert.equal((await repondreArchive({ mode: 'supprimer' }, AN, d)).ok, false);
  assert.equal((await repondreArchive({ mode: 'etat' }, 12, d)).ok, false);
  assert.equal(await depot.etatLire(cleArchive(AN)), null);
  const e = JSON.stringify(await repondreArchive({ mode: 'etat' }, AN, d));
  assert.ok(!e.includes('"a"') && !e.includes('.pdf'));
});
test('74a-14 : journal public : ni empreinte, ni nom, ni identifiant, ni lien', async () => {
  const od = fauxOneDrive(); od.ajouter('IDENT1', 'x'); od.ajouter('IDENT2', 'change');
  const r = await passage(await base([{ id: 'IDENT1', texte: 'x' }, { id: 'IDENT2', texte: 'y' }]));
  assert.doesNotMatch(r.journal, /IDENT|[0-9a-f]{12}|https?:|\.pdf/i);
});
test('74a-15 : une copie d\'archive est écartée partout, un vrai fichier « archive » reste visible', () => {
  const n = nomArchive(sha('x'), 'Ma facture.PDF');
  assert.equal(n, `archive-${sha('x')}.pdf`);
  assert.equal(nomArchive(sha('x'), 'sans extension'), `archive-${sha('x')}.bin`);
  for (const oui of [n, n.toUpperCase()]) { assert.ok(estCopieArchive(oui)); assert.ok(fichierTechnique({ name: oui, parentReference: { path: '/drive/root:/Ailleurs' } })); }
  for (const non of ['archive 2025.pdf', 'archive-2025.pdf', `copie ${n}`, '', undefined]) assert.equal(estCopieArchive(non), false);
  assert.equal(fichierTechnique({ name: 'archive-2025.pdf', parentReference: { path: '/drive/root:/Ailleurs' } }), false);
  assert.equal(lire('api/_chercher.js').match(/!estCopieArchive\(x\.name\)/g)?.length, 2);
  assert.equal(lire('api/_chercher.js').match(/\/search\(q=/g)?.length, 2);
  assert.match(lire('api/_compta.js'), /x\.file && !estCopieArchive\(x\.name\)/);
  assert.match(lire('api/_compta_intermediaires.js'), /if \(x\.file && estCopieArchive\(x\.name\)\) continue;/);
  assert.match(lire('api/_lmnp.js'), /it\.file && !estCopieArchive\(it\.name\)/);
  assert.match(lire('pc/scans-vers-qg.py'), /\^archive-\[0-9a-f\]\{64\}\\\.\[a-z0-9\]\{1,5\}\$/);
});
test('74a-16 : op réservée au robot « Archive des pièces » de main ; aucun code de suppression ; robot mensuel sans secret', () => {
  const ref = (f, b = 'main') => `x/y/.github/workflows/${f}@refs/heads/${b}`;
  assert.equal(opAutorisee('archive', ref('compta-archive.yml')), true);
  for (const w of [ref('compta-archive.yml', 'recette'), ref('compta-classement.yml'), ref('compta-journal.yml'), '']) assert.equal(opAutorisee('archive', w), false);
  for (const op of ['charger', 'basebanque', 'pdf', 'etat', 'gardecompta']) assert.equal(opAutorisee(op, ref('compta-archive.yml')), false);
  assert.doesNotMatch(lire('api/_compta_archive.js') + lire('compta/archive/archive.mjs'), /DELETE|PATCH|'PUT'/);
  const y = lire('.github/workflows/compta-archive.yml');
  assert.match(y, /cron: '\d+ \d+ \d+ \* \*'/); assert.match(y, /id-token: write/); assert.match(y, /contents: read/); assert.doesNotMatch(y, /secrets\./);
  assert.match(y, /node compta\/archive\/archive\.mjs --an=/);
});
test('74a-17 : la recherche garde 25 vrais résultats même si les copies prennent des places', async () => {
  const s = lire('api/_chercher.js') + lire('api/_compta.js');
  assert.equal(s.match(/\/search\(q=[^`]*\$top=50/g)?.length, 3);
});
