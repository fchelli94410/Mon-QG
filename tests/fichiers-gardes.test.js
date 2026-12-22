// 15/12 (D204) : liste des fichiers des années récentes gardée dans la base (qg_etat), complétée par les fichiers écrits
// ou effacés depuis ; une instance neuve la relit en un appel au lieu de parcourir toute la mémoire (32 s mesurées le 15/12).
import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SUPABASE_URL = 'https://faux.supabase.co';
process.env.SUPABASE_SERVICE_KEY = 'cle';
const F = await import('../api/_fichiers_annees.js');
const { fichiersDesAnnees, noterFichiers, viderFichiers, FENETRE_ANS, LISTE_GARDEE } = F;
const y = Number(new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric' }).format(new Date()));
const fenetre = []; for (let k = y - FENETRE_ANS.avant; k <= y + FENETRE_ANS.apres; k++) fenetre.push(k);

// Fausse base : qg_memoire (pages par id) et qg_etat (lecture par préfixe, écriture, effacement)
function base(memoire, { etatEnPanne = false, ecritureEnPanne = false } = {}) {
  const etat = new Map(); const appels = { memoire: 0, etatLu: 0, etatEcrit: 0, etatEfface: [] };
  globalThis.fetch = async (u, o = {}) => {
    const url = new URL(u); const m = o.method || 'GET'; const ok = (x) => ({ ok: true, status: 200, text: async () => (x === undefined ? '' : JSON.stringify(x)) });
    const ko = () => ({ ok: false, status: 500, text: async () => 'panne' });
    if (url.pathname.endsWith('/qg_memoire')) {
      appels.memoire++; const lim = Number(url.searchParams.get('limit')); const apres = url.searchParams.getAll('id').find((x) => x.startsWith('gt.'));
      const ans = (url.searchParams.get('or') || '').match(/\d{4}/g) || []; // même règle que la base : titre ou dossier qui cite une année
      const tri = [...memoire].filter((l) => ans.some((a) => String(l.titre).includes(a) || String(l.dossier).includes(a))).sort((a, b) => (a.id < b.id ? -1 : 1)); const dep = apres ? tri.findIndex((l) => `gt.${l.id}` === apres) + 1 : 0;
      return ok(tri.slice(dep, dep + lim).map((l) => ({ id: l.id, titre: l.titre, lien: l.lien, dossier: l.dossier })));
    }
    if (url.pathname.endsWith('/qg_etat')) {
      const cles = url.searchParams.getAll('cle'), maj = url.searchParams.get('maj');
      const like = (cles.find((c) => c.startsWith('like.')) || '').replace(/^like\./, '').replace(/\*$/, ''), eq = (cles.find((c) => c.startsWith('eq.')) || '').slice(3), gt = (cles.find((c) => c.startsWith('gt.')) || '').slice(3);
      const rep = String(o.headers && o.headers.Prefer || '').includes('return=representation');
      if (m === 'GET') { appels.etatLu++; if (etatEnPanne) return ko(); const lim = Number(url.searchParams.get('limit') || 1e9); const gte = (maj || '').replace(/^gte\./, '');
        return ok([...etat.values()].filter((r) => (eq ? r.cle === eq : r.cle.startsWith(like)) && (!gt || r.cle > gt) && (!gte || r.maj >= gte)).sort((a, b) => (a.cle < b.cle ? -1 : 1)).slice(0, lim).map((r) => JSON.parse(JSON.stringify(r)))); }
      if (m === 'POST') { appels.etatEcrit++; if (ecritureEnPanne) return ko(); const ignore = String(o.headers.Prefer).includes('ignore-duplicates'); const faits = [];
        for (const r of JSON.parse(o.body)) { if (ignore && etat.has(r.cle)) continue; etat.set(r.cle, r); faits.push(r); } return ok(rep ? faits : undefined); }
      if (m === 'PATCH') { const lt = (url.searchParams.get('valeur->>le') || '').replace(/^lt\./, ''); const r = etat.get(eq);
        if (!r || (lt && !(String(r.valeur.le) < lt))) return ok(rep ? [] : undefined); Object.assign(r, JSON.parse(o.body)); return ok(rep ? [r] : undefined); }
      if (m === 'DELETE') throw new Error('aucune suppression permise (SEC1) : ' + u);
    }
    throw new Error('appel inattendu ' + u);
  };
  return { etat, appels };
}
const ligne = (id, titre, dossier = 'D', lien = 'https://x/' + id) => ({ id: 'fichier:' + id, titre, dossier, lien });
const MEM = [ligne('a1', `${y} - facture.pdf`), ligne('a2', 'relevé.pdf', `Banque/${y - 1}`), ligne('a3', 'sans année.pdf', 'Y'), ligne('a4', `${y + 1} - avis.pdf`)];
const noms = (l) => l.map((f) => f.nom).sort();
const nouvelleInstance = () => viderFichiers();

test('D204 : sans liste gardée, un parcours, puis la liste est gardée dans la base', async () => {
  nouvelleInstance(); const b = base(MEM);
  const r = await fichiersDesAnnees([y]);
  assert.deepEqual(noms(r), [`${y} - facture.pdf`]);
  assert.ok(b.appels.memoire >= 1);
  const tete = b.etat.get(LISTE_GARDEE.cle);
  assert.ok(tete, 'liste gardée écrite');
  assert.deepEqual(tete.valeur.ans, fenetre);
  assert.equal(tete.valeur.nb, 3, 'les 3 fichiers qui citent une année de la fenêtre');
  assert.deepEqual(Object.keys(r[0]).sort(), ['dossier', 'lien', 'nom'], 'même forme qu\'avant (pas d\'id en plus)');
});

test('D204 : instance neuve = liste relue dans la base, aucun parcours de la mémoire, même résultat', async () => {
  nouvelleInstance(); const b = base(MEM);
  const avant = await fichiersDesAnnees([y, y - 1]);
  nouvelleInstance(); b.appels.memoire = 0;
  const apres = await fichiersDesAnnees([y, y - 1]);
  assert.equal(b.appels.memoire, 0, 'pas de parcours');
  assert.deepEqual(apres, avant);
  assert.deepEqual(noms(apres), [`${y} - facture.pdf`, 'relevé.pdf']);
  assert.deepEqual(await fichiersDesAnnees([y + 1]).then(noms), [`${y + 1} - avis.pdf`]);
});

test('D204 : fichiers écrits, renommés ou effacés depuis = pris en compte sans nouveau parcours', async () => {
  nouvelleInstance(); const b = base(MEM);
  await fichiersDesAnnees([y]);
  await noterFichiers([{ id: 'fichier:a5', source: 'document', titre: `${y} - nouveau.pdf`, lien: 'L5', meta: { dossier: 'N' } },
    { id: 'fichier:a1', source: 'document', titre: 'renommé sans année.pdf', lien: 'L1', meta: { dossier: 'Z' } }], ['fichier:a2']);
  nouvelleInstance(); b.appels.memoire = 0;
  assert.deepEqual(noms(await fichiersDesAnnees([y])), [`${y} - nouveau.pdf`]);
  assert.deepEqual(await fichiersDesAnnees([y - 1]), []);
  assert.equal(b.appels.memoire, 0);
});

test('D204 : fenêtre changée (nouvelle année) = la liste gardée ne sert pas, nouveau parcours', async () => {
  nouvelleInstance(); const b = base(MEM);
  b.etat.set(LISTE_GARDEE.cle, { cle: LISTE_GARDEE.cle, maj: new Date().toISOString(), valeur: { ans: fenetre.map((a) => a - 1), le: new Date(Date.now() - 3600000).toISOString(), nb: 0, z: '' } });
  const r = await fichiersDesAnnees([y]);
  assert.ok(b.appels.memoire >= 1); assert.deepEqual(noms(r), [`${y} - facture.pdf`]);
  assert.deepEqual(b.etat.get(LISTE_GARDEE.cle).valeur.ans, fenetre);
});

test('D204 : liste gardée illisible (base en panne sur qg_etat) = parcours complet, jamais un faux vide', async () => {
  nouvelleInstance(); const b = base(MEM, { etatEnPanne: true });
  assert.deepEqual(noms(await fichiersDesAnnees([y])), [`${y} - facture.pdf`]);
  assert.ok(b.appels.memoire >= 1);
});

test('D204 : changements plus vieux que la liste gardée ignorés (déjà dedans), plus récents appliqués, rien n\'est supprimé', async () => {
  nouvelleInstance(); const b = base(MEM);
  await fichiersDesAnnees([y]);
  const le = b.etat.get(LISTE_GARDEE.cle).valeur.le, avant = new Date(Date.parse(le) - 1000).toISOString(), apres = new Date(Date.parse(le) + 1000).toISOString();
  b.etat.set(LISTE_GARDEE.ajout + 'fichier:a1', { cle: LISTE_GARDEE.ajout + 'fichier:a1', maj: avant, valeur: { sup: 1 } });
  b.etat.set(LISTE_GARDEE.ajout + 'fichier:f', { cle: LISTE_GARDEE.ajout + 'fichier:f', maj: apres, valeur: { n: `${y} f.pdf`, l: 'l', d: 'd' } });
  nouvelleInstance();
  assert.deepEqual(noms(await fichiersDesAnnees([y])), [`${y} - facture.pdf`, `${y} f.pdf`]);
});

test('D204 : changement non noté = erreur levée, jamais en silence (et aucune suppression)', async () => {
  nouvelleInstance(); const b = base(MEM);
  await fichiersDesAnnees([y]); assert.ok(b.etat.has(LISTE_GARDEE.cle));
  globalThis.fetch = ((f) => async (u, o = {}) => ((o.method === 'POST' && String(u).includes('qg_etat')) ? { ok: false, status: 500, text: async () => 'panne' } : f(u, o)))(globalThis.fetch);
  await noterFichiers([{ id: 'fichier:a9', source: 'document', titre: `${y} x.pdf`, lien: 'l', meta: { dossier: 'd' } }]);
  assert.equal(b.etat.get(LISTE_GARDEE.cle).valeur.perime, true, 'tête marquée périmée (pas supprimée)');
  b.appels.memoire = 0; nouvelleInstance();
  globalThis.fetch = ((f) => async (u, o = {}) => ((o.method === 'PATCH') ? { ok: false, status: 500, text: async () => 'panne' } : f(u, o)))(globalThis.fetch);
  await assert.rejects(noterFichiers([], ['fichier:a1']), /peut-être fausse/, 'si même la marque échoue : erreur levée');
});

test('D204 : tête périmée = relue en entier puis remplacée', async () => {
  nouvelleInstance(); const b = base(MEM);
  b.etat.set(LISTE_GARDEE.cle, { cle: LISTE_GARDEE.cle, maj: new Date().toISOString(), valeur: { ans: [], le: '0000-01-01T00:00:00.000Z', perime: true } });
  assert.deepEqual(noms(await fichiersDesAnnees([y])), [`${y} - facture.pdf`]);
  assert.ok(b.appels.memoire >= 1); assert.ok(!b.etat.get(LISTE_GARDEE.cle).valeur.perime);
});

test('D204 : liste gardée trop vieille = servie tout de suite, reconstruite derrière', async () => {
  nouvelleInstance(); const b = base(MEM);
  await fichiersDesAnnees([y]);
  const t = b.etat.get(LISTE_GARDEE.cle); t.valeur.le = new Date(Date.now() - (LISTE_GARDEE.ageMaxJours + 1) * 86400000).toISOString();
  nouvelleInstance(); b.appels.memoire = 0;
  assert.deepEqual(noms(await fichiersDesAnnees([y])), [`${y} - facture.pdf`]);
  await F.reconstructionEnCours();
  assert.ok(b.appels.memoire >= 1, 'reconstruite derrière');
  assert.ok(Date.now() - Date.parse(b.etat.get(LISTE_GARDEE.cle).valeur.le) < 6 * 60000, 'début de reconstruction, 5 min de marge');
});

test('D204 : marque « coupée » gardée avec la liste', async () => {
  nouvelleInstance(); const b = base(MEM);
  await fichiersDesAnnees([y]);
  b.etat.get(LISTE_GARDEE.cle).valeur.coupee = true;
  nouvelleInstance();
  assert.equal((await fichiersDesAnnees([y])).coupee, true);
});

test('D204 : ecrire() et effacer() de la mémoire notent les fichiers (tout écrivain, réécriture des refusés comprise) ; ligne du texte lu non notée', async () => {
  nouvelleInstance(); const b = base(MEM);
  await fichiersDesAnnees([y]);
  const S = await import('../api/_souvenirs.js');
  await S.ecrire([{ id: 'fichier:b1', source: 'document', titre: `${y} - rangé.pdf`, lien: 'LB', texte: 't', meta: { dossier: 'R' } },
    { id: 'fichier:a1', source: 'document', texte: 'texte lu', meta: { dossier: 'D', ocr_texte: 'x' } }]);
  await S.effacer(['fichier:a4']);
  nouvelleInstance(); b.appels.memoire = 0;
  assert.deepEqual(noms(await fichiersDesAnnees([y])), [`${y} - facture.pdf`, `${y} - rangé.pdf`]);
  assert.deepEqual(await fichiersDesAnnees([y + 1]), []);
  assert.equal(b.appels.memoire, 0);
});

test('D204 : plus de 1 000 changements = tous lus (pages de 1 000, plafond de Supabase)', async () => {
  nouvelleInstance(); const b = base(MEM);
  await fichiersDesAnnees([y]);
  const maj = new Date().toISOString();
  for (let i = 0; i < 1500; i++) { const id = `fichier:z${String(i).padStart(4, '0')}`; b.etat.set(LISTE_GARDEE.ajout + id, { cle: LISTE_GARDEE.ajout + id, maj, valeur: { n: `${y} n${i}.pdf`, l: 'l', d: 'd' } }); }
  nouvelleInstance();
  assert.equal((await fichiersDesAnnees([y])).length, 1501);
});

test('D204 : deux reconstructions croisées = la plus ancienne n\'écrase jamais la plus récente', async () => {
  nouvelleInstance(); const b = base(MEM);
  const futur = new Date(Date.now() + 3600000).toISOString();
  b.etat.set(LISTE_GARDEE.cle, { cle: LISTE_GARDEE.cle, maj: futur, valeur: { ans: fenetre.map((a) => a - 1), le: futur, nb: 0, z: 'x' } });
  b.etat.set(LISTE_GARDEE.ajout + 'fichier:k', { cle: LISTE_GARDEE.ajout + 'fichier:k', maj: new Date(Date.now() - 1000).toISOString(), valeur: { n: 'k.pdf', l: 'l', d: 'd' } });
  await fichiersDesAnnees([y]);
  assert.equal(b.etat.get(LISTE_GARDEE.cle).valeur.le, futur, 'tête plus récente gardée');
  assert.ok(b.etat.has(LISTE_GARDEE.ajout + 'fichier:k'), 'changements gardés si la tête n\'est pas écrite');
});

test('D204 : liste gardée abîmée = reconstruite, jamais une erreur sans fin', async () => {
  nouvelleInstance(); const b = base(MEM);
  b.etat.set(LISTE_GARDEE.cle, { cle: LISTE_GARDEE.cle, maj: '2000-01-01T00:00:00.000Z', valeur: { ans: fenetre, le: '2000-01-01T00:00:00.000Z', nb: 1, z: 'pas du gzip' } });
  assert.deepEqual(noms(await fichiersDesAnnees([y])), [`${y} - facture.pdf`]);
  assert.ok(b.appels.memoire >= 1);
});


// C186 (22/12) : chaque serveur neuf relisait les 41 000 fichiers en même temps, la base se bloquait et la liste n'était plus jamais gardée
const vieillir = (b) => { b.etat.get(LISTE_GARDEE.cle).valeur.le = new Date(Date.now() - (LISTE_GARDEE.ageMaxJours + 1) * 86400000).toISOString(); };
/** Fait échouer l'enregistrement de la liste (coupure de la base à 8 s), rien d'autre ; compte les essais. */
const couperListe = () => { const n = { essais: 0 }, f = globalThis.fetch; globalThis.fetch = async (u, o = {}) => (o.method === 'PATCH' && new URL(u).searchParams.get('cle') === `eq.${LISTE_GARDEE.cle}` ? (n.essais++, { ok: false, status: 500, text: async () => '{"code":"57014"}' }) : f(u, o)); return n; };

test('C186 : liste trop vieille et enregistrement coupé = un seul serveur la refait, les suivants servent la liste sans parcours', async () => {
  nouvelleInstance(); const b = base(MEM); await fichiersDesAnnees([y]); vieillir(b); const n = couperListe();
  nouvelleInstance(); b.appels.memoire = 0;
  await fichiersDesAnnees([y]); await F.reconstructionEnCours();
  assert.equal(n.essais, 1); const parcours = b.appels.memoire; assert.ok(parcours >= 1, 'le premier serveur parcourt');
  for (let i = 0; i < 5; i++) { nouvelleInstance(); assert.deepEqual(noms(await fichiersDesAnnees([y])), [`${y} - facture.pdf`]); await F.reconstructionEnCours(); }
  assert.equal(b.appels.memoire, parcours, 'aucun autre parcours'); assert.equal(n.essais, 1);
});

test('C186 : tour pris il y a plus de tourMin minutes (serveur coupé en route) = un autre serveur reprend', async () => {
  nouvelleInstance(); const b = base(MEM); await fichiersDesAnnees([y]); vieillir(b);
  b.etat.set(LISTE_GARDEE.tour, { cle: LISTE_GARDEE.tour, maj: '', valeur: { le: new Date(Date.now() - (LISTE_GARDEE.tourMin - 1) * 60000).toISOString() } });
  nouvelleInstance(); b.appels.memoire = 0; await fichiersDesAnnees([y]); await F.reconstructionEnCours();
  assert.equal(b.appels.memoire, 0, 'tour encore valable : attendre');
  b.etat.get(LISTE_GARDEE.tour).valeur.le = new Date(Date.now() - (LISTE_GARDEE.tourMin + 1) * 60000).toISOString();
  nouvelleInstance(); await fichiersDesAnnees([y]); await F.reconstructionEnCours();
  assert.ok(b.appels.memoire >= 1); assert.ok(Date.now() - Date.parse(b.etat.get(LISTE_GARDEE.cle).valeur.le) < 6 * 60000, 'liste refaite');
});

test('C186 : tour impossible à prendre (base en panne) = liste servie, pas de parcours', async () => {
  nouvelleInstance(); const b = base(MEM); await fichiersDesAnnees([y]); vieillir(b);
  globalThis.fetch = ((f) => async (u, o = {}) => ((o.method || 'GET') !== 'GET' ? { ok: false, status: 500, text: async () => 'panne' } : f(u, o)))(globalThis.fetch);
  nouvelleInstance(); b.appels.memoire = 0;
  assert.deepEqual(noms(await fichiersDesAnnees([y])), [`${y} - facture.pdf`]); await F.reconstructionEnCours();
  assert.equal(b.appels.memoire, 0);
});

test('C186 : enregistrer la liste ne renvoie que la clé (la valeur pèse 4 Mo)', async () => {
  nouvelleInstance(); base(MEM); const vus = [];
  globalThis.fetch = ((f) => async (u, o = {}) => { if (o.method && String((o.headers || {}).Prefer).includes('return=representation')) vus.push(new URL(u).searchParams.get('select')); return f(u, o); })(globalThis.fetch);
  await fichiersDesAnnees([y]);
  assert.ok(vus.length >= 1); assert.deepEqual([...new Set(vus)], ['cle']);
});

test('C186 : 1er janvier, la liste de la veille sert encore pour les années qu\'elle couvre, refaite derrière ; année pas couverte = parcours, jamais un faux vide', async () => {
  nouvelleInstance(); const b = base(MEM); await fichiersDesAnnees([y]);
  const t = b.etat.get(LISTE_GARDEE.cle), veille = fenetre.map((a) => a - 1); t.valeur.ans = veille; t.valeur.le = new Date(Date.now() - 3600000).toISOString();
  b.etat.set(LISTE_GARDEE.tour, { cle: LISTE_GARDEE.tour, maj: '', valeur: { le: new Date().toISOString() } }); // un autre serveur la refait déjà
  nouvelleInstance(); b.appels.memoire = 0;
  assert.deepEqual(noms(await fichiersDesAnnees([y])), [`${y} - facture.pdf`]); await F.reconstructionEnCours();
  assert.equal(b.appels.memoire, 0, 'année couverte : aucun parcours');
  assert.deepEqual(noms(await fichiersDesAnnees([y + 1])), [`${y + 1} - avis.pdf`], 'même serveur, année pas couverte');
  assert.ok(b.appels.memoire >= 1);
});

test('C186 : base trop lente (57014) sur la liste gardée = un nouvel essai, puis erreur claire, jamais un parcours complet ni un faux vide', async () => {
  nouvelleInstance(); const b = base(MEM); await fichiersDesAnnees([y]); const f = globalThis.fetch; let coupures = 1, lus = 0;
  globalThis.fetch = async (u, o = {}) => (new URL(u).searchParams.get('cle') === `eq.${LISTE_GARDEE.cle}` && ++lus <= coupures ? { ok: false, status: 500, text: async () => '{"code":"57014"}' } : f(u, o));
  nouvelleInstance(); b.appels.memoire = 0;
  assert.deepEqual(noms(await fichiersDesAnnees([y])), [`${y} - facture.pdf`], 'une coupure : 2e essai');
  nouvelleInstance(); lus = 0; coupures = 9;
  await assert.rejects(fichiersDesAnnees([y]), /base trop lente/); assert.equal(lus, 2);
  assert.equal(b.appels.memoire, 0);
});
