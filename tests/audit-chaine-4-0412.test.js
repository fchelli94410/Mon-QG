// Audit 4 du 04/12/2026 (chaîne des documents). Familles d'écarts :
//  M1 un mail en attente sortait par l'âge (fenêtre fixe de 14 jours) au lieu d'un abandon compté et dit ;
//  M2 photos « incrustées » et petites images écartées sans trace ; F2 fichiers techniques (S/MIME, winmail.dat, .ics, .vcf) rangés ;
//  M3 réessai d'un mail entier : « x 1 », « x 2 », « x 3 » à chaque passage ; M4 panne générale de Notion comptée comme refus de chaque envoi ;
//  F1 texte d'un scan coupé au milieu d'un emoji (ligne refusée), puis effacé de la file par la ligne de la synchro OneDrive.
// Sans réseau : Outlook, OneDrive, Notion et la base (PostgREST) sont simulés.
import test from 'node:test';
import assert from 'node:assert/strict';

process.env.SUPABASE_URL = 'https://faux.supabase.local';
process.env.SUPABASE_SERVICE_KEY = 'cle';
process.env.NOTION_TOKEN = process.env.NOTION_TOKEN || 'x';
const S = await import('../api/_souvenirs.js');
const { syncOneDrive, reecrireRefus, garderRefus } = await import('../api/_memoire_onedrive.js');
const { ligneScan, fusionnerOcr } = await import('../api/_scans.js');
const { suivreEnvois, ENVOI_ESSAIS_MAX, essaisAComptes, refusPropre } = await import('../api/_tri_envois.js');
const { listerPJ } = await import('../api/_pj.js');
const { rangerMailsLMNP, ESSAIS_MAX, trierPJ } = await import('../api/_lmnp_mails.js');
const { retenirSansCollecte } = await import('../api/_tri.js');
const { resumeCollecte } = await import('../api/_tri_collecte.js');

const json = (x, status = 200) => new Response(JSON.stringify(x), { status });
const avecFetch = async (faux, fn) => { const vrai = globalThis.fetch; globalThis.fetch = /** @type {any} */ (faux); try { return await fn(); } finally { globalThis.fetch = vrai; } };
const avecEnv = async (k, v, fn) => { const vieux = process.env[k]; process.env[k] = v; try { return await fn(); } finally { if (vieux === undefined) delete process.env[k]; else process.env[k] = vieux; } };
const aLHeure = async (t, fn) => { const vrai = Date.now; Date.now = () => t; try { return await fn(); } finally { Date.now = vrai; } };
const sansWarn = async (fn) => { const v = console.warn; console.warn = () => {}; try { return await fn(); } finally { console.warn = v; } };
const J = 86400000;
const fa = (id, name, size, contentType, plus = {}) => ({ '@odata.type': '#microsoft.graph.fileAttachment', id, name, size, contentType, isInline: false, ...plus });
const mailDe = (id, sujet, quand, adresse = 'ami@exemple.fr', plus = {}) => ({ id, subject: sujet, from: { emailAddress: { address: adresse, name: adresse.split('@')[0] } }, receivedDateTime: new Date(quand).toISOString(), hasAttachments: true, internetMessageId: `<${id}@x>`, bodyPreview: '', ...plus });

// Outlook + OneDrive simulés (règle « rename » de OneDrive). drive partagé entre passages ; echoue(mail, pièce) → 503 au téléchargement.
function monde(pjs, { drive = new Map(), echoue = (_m, _a) => false, html = {} } = {}) {
  const puts = [];
  const fetch = async (url, o = {}) => {
    const u = decodeURIComponent(String(url)); const meth = o.method || 'GET';
    let m;
    if (u.includes('/rest/v1/')) return meth === 'GET' ? json([]) : new Response('', { status: 201 }); // mémoire du fichier rangé
    if ((m = /\/me\/messages\/([^/?]+)\?\$select=body/.exec(u))) return json({ body: { content: /html/.test(String((o.headers || {}).Prefer || '')) ? (html[m[1]] || '<p>x</p>') : 'texte du mail' } });
    if ((m = /\/me\/messages\/([^/?]+)\/attachments\?/.exec(u))) return json({ value: pjs[m[1]] || [] });
    if ((m = /\/me\/messages\/([^/?]+)\/attachments\/([^/]+)\/\$value/.exec(u))) {
      if (echoue(m[1], m[2])) return new Response('busy', { status: 503 });
      const p = (pjs[m[1]] || []).find((x) => x.id === m[2]);
      return new Response(Buffer.alloc(p.size, 1));
    }
    if ((m = /\/me\/messages\/([^/?]+)\/\$value/.exec(u))) return echoue(m[1], '') ? new Response('busy', { status: 503 }) : new Response('From: x\r\n\r\nmail');
    if ((m = /\/me\/drive\/root:\/(.+):\/content\?@microsoft\.graph\.conflictBehavior=rename/.exec(u)) && meth === 'PUT') {
      let chemin = m[1];
      if (drive.has(chemin)) { const ext = (/\.[^.]+$/.exec(chemin) || [''])[0]; const b = chemin.slice(0, chemin.length - ext.length); let i = 1; while (drive.has(`${b} ${i}${ext}`)) i++; chemin = `${b} ${i}${ext}`; }
      drive.set(chemin, { size: o.body.length }); puts.push(chemin);
      return json({ id: 'it' + drive.size, name: chemin.split('/').pop(), size: o.body.length, webUrl: 'w' }, 201);
    }
    if ((m = /\/me\/drive\/root:\/(.+)\?\$select=id,name,size,webUrl,file/.exec(u))) {
      const f = drive.get(m[1]); return f ? json({ id: 'x', name: m[1].split('/').pop(), size: f.size, file: {}, webUrl: 'w' }) : json({ error: 'nf' }, 404);
    }
    return json({ error: 'inconnu ' + u }, 404);
  };
  return { drive, puts, fetch };
}
const passe = (w, mails, etat, t) => aLHeure(t, () => sansWarn(() => avecFetch(w.fetch, () => rangerMailsLMNP('T', mails, etat, { debutTri: t }))));

// ---------- M1 : jamais de sortie par l'âge ----------
test('M1 : pièce jointe hors LMNP en échec le jour J, reprise au 15e jour (plus de fenêtre de 14 jours) ; gardée dans la boîte entre-temps', async () => {
  const t0 = Date.parse('2026-12-04T10:00:00Z');
  const mail = mailDe('M1', 'Devis toiture signé', t0, 'artisan@exemple.fr');
  const pjs = { M1: [fa('A1', 'devis-signe.pdf', 200000, 'application/pdf')] };
  const etat = /** @type {any} */ ({});
  const drive = new Map();
  let r = await passe(monde(pjs, { drive, echoue: () => true }), [mail], etat, t0 + 3600e3);
  assert.equal(r.echecs.length, 1); assert.equal(etat.lmnpDernierOk, undefined);
  assert.equal(retenirSansCollecte([{ id: 'M1', vers: 'X' }], [mail], etat.lmnpFaits, t0 + 20 * J).retenus, 1, 'au 20e jour, toujours gardé (pas relâché par l’âge)');
  r = await passe(monde(pjs, { drive }), [mail], etat, t0 + 15 * J);
  assert.equal(drive.size, 1, 'collecté au 15e jour');
  assert.equal(r.echecs.length, 0);
  assert.equal(retenirSansCollecte([{ id: 'M1', vers: 'X' }], [mail], etat.lmnpFaits, t0 + 15 * J).retenus, 0, 'collecté : il peut partir');
  assert.equal(etat.lmnpEssais, undefined, 'compteur d’essais remis à zéro');
});

test(`M1 : mail toujours en échec → abandonné au ${ESSAIS_MAX}e essai, compté, dit (résultat et résumé du tri), puis relâché`, async () => {
  const t0 = Date.parse('2026-12-04T10:00:00Z');
  const mail = mailDe('M9', 'Pièce illisible', t0);
  const pjs = { M9: [fa('A', 'scan.pdf', 50000, 'application/pdf')] };
  const etat = /** @type {any} */ ({});
  let r;
  for (let p = 1; p <= ESSAIS_MAX; p++) {
    r = await passe(monde(pjs, { echoue: () => true }), [mail], etat, t0 + p * J);
    if (p < ESSAIS_MAX) { assert.equal(r.echecs.length, 1, 'passage ' + p); assert.equal(r.abandonnes.length, 0); assert.equal(etat.lmnpEssais[Object.keys(etat.lmnpEssais)[0]], p); }
  }
  assert.equal(r.abandonnes.length, 1); assert.match(r.abandonnes[0], /Pièce illisible.*abandonné après 10 essais/);
  assert.equal(r.echecs.length, 0);
  assert.equal(etat.lmnpEssais, undefined);
  assert.equal(retenirSansCollecte([{ id: 'M9', vers: 'X' }], [mail], etat.lmnpFaits).retenus, 0, 'abandonné (dit) : il peut partir');
  assert.ok(resumeCollecte(r).some((x) => /ABANDONNÉES \(1\).*Pièce illisible/.test(x)), 'abandon dans le résumé du tri');
  const r2 = await passe(monde(pjs), [mail], etat, t0 + 11 * J);
  assert.equal(r2.chemins.length, 0, 'plus jamais repris');
});

test('M1 : plus de 20 mails : les restants passent au suivant (les plus anciens d’abord), même 15 jours plus tard ; restants dit dans le résumé', async () => {
  const t0 = Date.parse('2026-12-04T10:00:00Z');
  const mails = Array.from({ length: 25 }, (_, i) => mailDe('N' + i, 'Doc ' + i, t0 + i * 60e3));
  const pjs = Object.fromEntries(mails.map((m) => [m.id, [fa('A', m.subject + '.pdf', 1000, 'application/pdf')]]));
  const etat = /** @type {any} */ ({});
  const drive = new Map();
  const r = await passe(monde(pjs, { drive }), [...mails].reverse(), etat, t0 + 3600e3);
  assert.equal(r.restants, 5); assert.equal(etat.lmnpDernierOk, undefined);
  assert.ok(resumeCollecte(r).some((x) => /5 mail\(s\) restant/.test(x)), 'collecte partielle dite');
  assert.equal(retenirSansCollecte(mails.map((m) => ({ id: m.id, vers: 'X' })), mails, etat.lmnpFaits).retenus, 5);
  assert.ok(![...drive.keys()].some((k) => / Doc (2[0-4]) /.test(k)), 'les 20 plus anciens d’abord');
  const r2 = await passe(monde(pjs, { drive }), mails, etat, t0 + 15 * J);
  assert.equal(r2.restants, 0); assert.equal(r2.chemins.length, 5); assert.equal(drive.size, 25);
});

test('M1 : boucle des frais (reçu Navigo) en échec : réessayée après 14 jours, gardée dans la boîte jusque-là', async () => {
  const t0 = Date.parse('2026-12-04T10:00:00Z');
  const mail = mailDe('F1', 'Votre reçu Navigo', t0, 'noreply@iledefrance-mobilites.fr');
  const etat = /** @type {any} */ ({});
  const drive = new Map();
  let r = await passe(monde({}, { drive, echoue: () => true }), [mail], etat, t0 + 3600e3);
  assert.equal(r.echecs.length, 1);
  assert.equal(retenirSansCollecte([{ id: 'F1', vers: 'X' }], [mail], etat.lmnpFaits).retenus, 1);
  r = await passe(monde({}, { drive }), [mail], etat, t0 + 16 * J);
  assert.equal(drive.size, 1, 'le justificatif est rangé au 16e jour');
  assert.equal(retenirSansCollecte([{ id: 'F1', vers: 'X' }], [mail], etat.lmnpFaits).retenus, 0);
});

// ---------- M2 + F2 : rien n'est écarté sans trace ----------
test('M2 : photo « incrustée » de 2 Mo et photo de ticket de 25 Ko rangées ; seul le logo cité dans le corps est écarté, et dit', async () => {
  const t = Date.now();
  const mail = mailDe('M2', 'Ticket resto client', t - 3600e3, 'franck.perso@icloud.com');
  const pjs = { M2: [
    fa('P1', 'IMG_4512.jpeg', 2_100_000, 'image/jpeg', { isInline: true, contentId: '<photo1@apple>' }),
    fa('P2', 'ticket-parking.jpg', 25_000, 'image/jpeg'),
    fa('L', 'image001.png', 6000, 'image/png', { isInline: true, contentId: 'image001.png@01DB' })] };
  const w = monde(pjs, { html: { M2: '<p>Bonjour</p><img src="cid:photo1@apple"><img src="cid:image001.png@01DB">' } });
  const liste = await avecFetch(w.fetch, () => listerPJ('T', 'M2'));
  assert.equal(liste[0].cid, 'photo1@apple', 'contentId lu (sans < >)');
  const etat = /** @type {any} */ ({});
  const r = await passe(w, [mail], etat, t);
  assert.deepEqual([...w.drive.keys()].map((k) => k.split('(').pop()), ['IMG_4512).jpeg', 'ticket-parking).jpg']);
  assert.deepEqual(r.ignores.map((x) => x.nom), ['image001.png']);
  assert.match(r.ignores[0].pourquoi, /logo/);
  assert.ok(resumeCollecte(r).some((x) => /écartées.*1/.test(x)));
});

test('F2 : signature S/MIME, winmail.dat, invitation .ics, carte .vcf écartées et dites ; .p7m enveloppe (document) gardé ; logo de 46 Ko non cité rangé', async () => {
  const pjs = [fa('A', 'contrat.pdf', 300000, 'application/pdf'), fa('B', 'smime.p7s', 5000, 'application/pkcs7-signature'), fa('C', 'winmail.dat', 8000, 'application/ms-tnef'),
    fa('D', 'invite.ics', 2000, 'text/calendar'), fa('E', 'Conseiller.vcf', 1000, 'text/x-vcard'), fa('G', 'logo-banque.png', 46000, 'image/png'),
    fa('H', 'signature.p7m', 3000, 'application/pkcs7-signature'), fa('I', 'fattura.xml.p7m', 9000, 'application/pkcs7-mime')];
  const t = Date.now();
  const mail = mailDe('M7', 'Votre contrat', t - 3600e3, 'conseiller@banque.fr');
  const w = monde({ M7: pjs });
  const r = await passe(w, [mail], {}, t);
  assert.deepEqual([...w.drive.keys()].map((k) => k.split('(').pop()).sort(), ['contrat).pdf', 'fattura.xml).p7m', 'logo-banque).png']);
  assert.deepEqual(r.ignores.map((x) => x.nom).sort(), ['Conseiller.vcf', 'invite.ics', 'signature.p7m', 'smime.p7s', 'winmail.dat']);
  // pure : sans corps cité, aucune image n'est un logo
  assert.equal(trierPJ([{ nom: 'a.png', image: true, cid: 'x', taille_ko: 3 }]).gardees.length, 1);
  assert.equal(trierPJ([{ nom: 'a.png', image: true, cid: 'x', taille_ko: 3 }], new Set(['x'])).ignores.length, 1);
});

// ---------- M3 : réessai idempotent ----------
test('M3 : deux pièces au même nom + une pièce en panne 2 passages : 3 fichiers exactement, noms stables, pièces faites sautées', async () => {
  const t = Date.now();
  const mail = mailDe('M3', 'TR: échanges syndic', t - 3600e3, 'voisin@exemple.fr');
  const pjs = { M3: [
    { '@odata.type': '#microsoft.graph.itemAttachment', id: 'E1', name: 'RE: Charges 2026', size: 41000 },
    { '@odata.type': '#microsoft.graph.itemAttachment', id: 'E2', name: 'RE: Charges 2026', size: 57000 },
    fa('F3', 'decompte.pdf', 90000, 'application/pdf')] };
  const etat = /** @type {any} */ ({});
  const drive = new Map(); const envois = [];
  for (let p = 1; p <= 3; p++) {
    const w = monde(pjs, { drive, echoue: (_m, a) => a === 'F3' && p <= 2 });
    const r = await passe(w, [mail], etat, t);
    envois.push(w.puts.length);
    assert.equal(r.echecs.length, p <= 2 ? 1 : 0);
  }
  assert.deepEqual(envois, [2, 0, 1], 'les pièces déjà rangées ne sont ni retéléchargées ni renvoyées');
  assert.deepEqual([...drive.keys()].map((k) => k.split('/').pop()), [
    '2026-12-04 - voisin - échanges syndic (RE- Charges 2026).eml', '2026-12-04 - voisin - échanges syndic (RE- Charges 2026) (2).eml', '2026-12-04 - voisin - échanges syndic (decompte).pdf'
  ].map((n) => n.replace('2026-12-04', new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date(t - 3600e3)))));
  assert.equal(etat.pjFaites, undefined, 'mail fini : plus rien retenu');
});

// ---------- M4 : panne générale de Notion ----------
test('M4 : Notion en panne pendant 5 passages (tous les envois refusés) : rien mis de côté, tout créé au retour', async () => {
  await avecEnv('COEUR_SANS_PONT', '1', () => avecEnv('GEMINI_API_KEY', 'g', async () => {
    const t0 = Date.parse('2026-12-04T08:00:00Z');
    const env = Array.from({ length: 20 }, (_, i) => ({ id: 'e' + (i + 1), subject: 'Demande ' + (i + 1), sentDateTime: new Date(t0 + i * 60000).toISOString().replace('.000', ''),
      toRecipients: [{ emailAddress: { name: 'Contact ' + i, address: `c${i}@societe${i}.fr` } }], conversationId: 'cv' + i, bodyPreview: 'merci de m’envoyer le document' }));
    let panne = true; let crees = 0;
    const fetch = async (url, o = {}) => {
      const u = decodeURIComponent(String(url));
      if (u.includes('generativelanguage')) { const ids = [...JSON.parse(o.body).contents[0].parts[0].text.matchAll(/id=(\d+) \|/g)]; return json({ candidates: [{ content: { parts: [{ text: JSON.stringify(ids.map((m) => ({ id: m[1], attente: true, demande: 'merci de m’envoyer le document', quoi: 'Document', contact: 'X' + m[1], projet: '' }))) }] } }] }); }
      if (u.includes('api.notion.com') && u.endsWith('/pages') && o.method === 'POST') { if (panne) return json({ object: 'error', status: 400, code: 'validation_error', message: 'service indisponible' }, 400); crees++; return json({ object: 'page', id: 'p' + crees, properties: {} }); }
      if (u.includes('api.notion.com')) return json({ results: [], has_more: false });
      if (u.includes('sentDateTime ge')) { const d = Date.parse(/sentDateTime ge (\S+)&/.exec(u)[1]); return json({ value: env.filter((m) => Date.parse(m.sentDateTime) >= d).slice(0, 40) }); }
      return json({ value: [] });
    };
    const etat = /** @type {any} */ ({ envoisJusqua: '2026-12-04T07:00:00Z', envoisIds: [] });
    for (let p = 1; p <= ENVOI_ESSAIS_MAX + 1; p++) {
      if (p === ENVOI_ESSAIS_MAX + 1) panne = false;
      const r = /** @type {any} */ (await sansWarn(() => avecFetch(fetch, () => suivreEnvois('AT', etat, [], Date.now()))));
      if (panne) { assert.match(r.erreur, /panne/); assert.equal(r.mis_de_cote, undefined); assert.equal(etat.envoisJusqua, '2026-12-04T07:00:00Z'); }
      else { assert.equal(r.ajoutees, 20); assert.equal(r.erreur, undefined); }
    }
    assert.equal((etat.envoisMisDeCote || []).length, 0);
  }));
});

test('M4 : seuls les refus 4xx propres à un envoi comptent (pas 5xx, 429, réseau, ni « tous ratés »)', () => {
  const m = (id) => ({ id });
  assert.equal(refusPropre({ status: 400 }), true); assert.equal(refusPropre({ status: 404 }), true);
  for (const e of [{ status: 503 }, { status: 500 }, { status: 429 }, new TypeError('fetch failed')]) assert.equal(refusPropre(e), false);
  assert.deepEqual(essaisAComptes([{ m: m('a'), e: { status: 400 } }], 20), { comptes: ['a'], panne: false });
  assert.deepEqual(essaisAComptes([{ m: m('a'), e: { status: 503 } }], 20), { comptes: [], panne: false }, '5xx : pas compté, mais relu');
  assert.deepEqual(essaisAComptes([{ m: m('a'), e: { status: 400 } }, { m: m('b'), e: { status: 400 } }], 2), { comptes: [], panne: true }, 'tous ratés : panne');
  assert.deepEqual(essaisAComptes([{ m: m('a'), e: { status: 400 } }], 1), { comptes: ['a'], panne: false }, 'un seul envoi refusé (4xx) : compté, ne bloque pas pour toujours');
});

// ---------- F1 : texte des scans ----------
const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
test('F1 : texte coupé au milieu d’un emoji : plus de demi-caractère (la base ne refuse plus la ligne)', () => {
  const texte = 'x'.repeat(19984) + '😀 fin du bail n° 778899';
  const l = ligneScan({ id: 'fichier:F1', meta: { dossier: 'Docs' } }, { dossier: 'Docs', nom: 'bail.pdf', texte }, '2026-12-04');
  assert.ok(!loneSurrogate.test(l.texte)); assert.ok(!loneSurrogate.test(l.meta.ocr_texte));
  assert.ok(l.texte.length <= 20000);
});

test('F1 : ligne de scan en attente (refusée) + ligne du même fichier écrite par la synchro OneDrive : texte du scan fusionné, pas perdu', async () => {
  const etat = /** @type {any} */ ({}), base = new Map();
  let refuser = true; // la base refuse d'abord la ligne du scan (panne passagère), puis accepte tout
  const fichier = { id: 'F1', name: 'bail.pdf', file: {}, parentReference: { path: '/drive/root:/Docs' }, lastModifiedDateTime: '2026-12-05T09:00:00Z', webUrl: 'w' };
  const fetch = async (url, o = {}) => {
    const u = decodeURIComponent(String(url));
    if (u.includes('/rest/v1/qg_etat?select')) { const k = u.split('cle=eq.')[1]; return json(etat[k] ? [{ valeur: etat[k], maj: 'x' }] : []); }
    if (u.includes('/rest/v1/qg_etat?on_conflict')) { for (const r of JSON.parse(o.body)) etat[r.cle] = r.valeur; return new Response('', { status: 201 }); }
    if (u.includes('/rest/v1/qg_memoire?on_conflict')) {
      const rows = JSON.parse(o.body);
      if (refuser && rows.some((r) => r.meta && r.meta.ocr_texte)) return json({ message: 'refus passager' }, 503);
      for (const r of rows) base.set(r.id, r); return new Response('', { status: 201 });
    }
    if (u.includes('qg_memoire?select=id,texte,meta')) return json([]);
    if (u.includes('/root/delta') || u.includes('deltaLink')) return json({ value: [fichier], '@odata.deltaLink': 'https://graph.microsoft.com/v1.0/deltaLink?token=2' });
    if (u.includes(':/children')) return json({ value: [] });
    return json({}, 404);
  };
  await avecFetch(fetch, async () => {
    S.REFUS.lignes.clear(); S.REFUS.n = 0;
    // 1) la ligne du scan est refusée : elle part dans la file « a_reecrire »
    const ligne = ligneScan({ id: 'fichier:F1', meta: { dossier: 'Docs' } }, { dossier: 'Docs', nom: 'bail.pdf', texte: 'bail signé n° 778899 ' + '😀'.repeat(3) }, '2026-12-04');
    await sansWarn(() => S.ecrire([ligne]));
    await garderRefus(new Map(), {});
    assert.equal(etat.a_reecrire.l.length, 1);
    // 2) synchro suivante : la file échoue encore (base en panne pour les scans), puis la synchro OneDrive réécrit la ligne du fichier
    const essais = await sansWarn(() => reecrireRefus());
    refuser = false;
    const st = /** @type {any} */ ({});
    await sansWarn(() => syncOneDrive(Date.now() + 20000, st, { jeton: async () => 'T' }));
    await garderRefus(essais, st);
    const l = base.get('fichier:F1');
    assert.ok(String(l.texte).includes('778899'), 'le texte du scan est dans la ligne écrite');
    assert.ok(String(l.meta.ocr_texte).includes('778899'));
    assert.deepEqual(etat.a_reecrire.l, [], 'file levée parce que le texte est écrit, pas effacé');
    assert.equal(st.refus_abandonnes, undefined);
  });
  S.REFUS.lignes.clear(); S.REFUS.n = 0;
});

test('F1 : REFUS.lever : une ligne sans texte lu ne lève pas une ligne de scan en attente ; fusionnerOcr remet le texte', () => {
  S.REFUS.lignes.clear();
  const scan = { id: 'fichier:X', source: 'document', texte: 'Docs/a.pdf\ntexte lu', meta: { ocr: '2026-12-04', ocr_texte: 'texte lu' } };
  S.REFUS.lignes.set(scan.id, scan);
  S.REFUS.lever({ id: 'fichier:X', source: 'document', texte: 'Docs/a.pdf', meta: { dossier: 'Docs' } });
  assert.ok(S.REFUS.lignes.has('fichier:X'), 'pas levée par la ligne sans texte lu');
  const [f] = fusionnerOcr([{ id: 'fichier:X', texte: 'Docs/a.pdf', meta: { dossier: 'Docs' } }], S.REFUS.lignes);
  assert.equal(f.meta.ocr_texte, 'texte lu'); assert.equal(f.meta.dossier, 'Docs');
  S.REFUS.lever(f);
  assert.ok(!S.REFUS.lignes.has('fichier:X'), 'levée par la ligne qui garde le texte lu');
  S.REFUS.lignes.set('notion:1', { id: 'notion:1', texte: 'a', meta: {} });
  S.REFUS.lever({ id: 'notion:1', texte: 'b', meta: {} });
  assert.ok(!S.REFUS.lignes.has('notion:1'), 'ligne ordinaire : la version plus récente l’emporte (comme avant)');
});

// ---------- Résumé du tri ----------
test('résumé du tri : collecte partielle jamais affichée comme un simple « OK » (restants, reportées dites) ; branché dans _tri.js', async () => {
  const l = resumeCollecte({ ranges: [], aClasser: [], autres: ['a'], echecs: [], restants: 3, reportes: 2, abandonnes: [], ignores: [] });
  assert.deepEqual(l, ['Pièces jointes rangées : 1', 'pièces jointes : 3 mail(s) restant(s) pour le prochain passage', 'pièces jointes : 2 pièce(s) reportée(s)']);
  assert.deepEqual(resumeCollecte({ ranges: [], aClasser: [], autres: [], echecs: [] }), []);
  const fs = await import('node:fs');
  const src = fs.readFileSync(new URL('../api/_tri.js', import.meta.url), 'utf8');
  assert.match(src, /\.\.\.resumeCollecte\(lmnp\)/);
  assert.doesNotMatch(fs.readFileSync(new URL('../api/_tri_collecte.js', import.meta.url), 'utf8'), /14 \* 86400000/);
  assert.doesNotMatch(fs.readFileSync(new URL('../api/_lmnp_mails.js', import.meta.url), 'utf8'), /Date\.now\(\) - 14 \* 86400000/);
});
