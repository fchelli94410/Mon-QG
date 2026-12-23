// DC10 (09/12/2026) : préparation d'un rendez-vous écrite dans le rendez-vous Outlook. Cahier AGE6 à AGE17 (AGE3 précisée),
// décisions C94 et C95, spec technique § 15.2, plan de tests § 4.4. Faux Graph, faux cœur (baseMemoire), sources inventées :
// aucune vraie donnée. Le faux Graph honore la fenêtre de calendarView, l'@odata.etag et If-Match (412), et note chaque appel.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { baseMemoire } from '../api/_coeur/base.js';
import {
  passagePreparation, nouveauCorps, trouverBloc, bloc, rubriquesDe, adresseDuLieu, lienTrajet, gardeEcriture, preparationsGardees,
  DEBUT, FIN, CLE, MAX_PAR_JOUR
} from '../api/_coeur/rdvPreparation.js';
import { passageTri } from '../api/_orga_robots.js';

const T0 = new Date('2026-12-09T08:00:00Z'); // mercredi, 9 h à Paris
const jourPlus = (n, h = 9) => new Date(T0.getTime() + n * 86400e3 + (h - 9) * 3600e3);
const gd = (d) => ({ dateTime: d.toISOString().slice(0, 19) + '.0000000', timeZone: 'UTC' });
const ADR = { displayName: 'Cabinet du Parc', address: { street: '12 rue des Lilas', postalCode: '75011', city: 'Paris' } };
let numero = 0;
/** Rendez-vous inventé (format Graph). */
const ev = (o = {}) => {
  const debut = o.debut || jourPlus(1);
  return { id: o.id || 'ev' + (++numero), subject: o.subject || 'Dentiste', start: gd(debut), end: gd(new Date(debut.getTime() + 3600e3)),
    isAllDay: false, isCancelled: false, categories: [], type: o.type || 'singleInstance', isOrganizer: o.isOrganizer ?? true,
    attendees: 'attendees' in o ? o.attendees : [], location: 'location' in o ? o.location : ADR,
    body: o.body || { contentType: 'text', content: '' } };
};

function fauxGraph(evenements, { conflits = 0, refus = 0 } = {}) {
  const evs = new Map(evenements.map((e) => [e.id, { ...e, version: 1 }]));
  const appels = [];
  let reste = conflits;
  const rep = (status, corps = {}) => ({ ok: status >= 200 && status < 300, status, json: async () => corps });
  const lire = async (url, o = {}) => {
    const m = o.method || 'GET', u = new URL(url);
    appels.push({ m, url, headers: o.headers || {}, body: o.body });
    if (m === 'GET' && u.pathname.endsWith('/me/calendarview')) {
      const de = Date.parse(u.searchParams.get('startDateTime')), a = Date.parse(u.searchParams.get('endDateTime'));
      const value = [...evs.values()].filter((e) => { const t = Date.parse(e.start.dateTime.slice(0, 19) + 'Z'); return t >= de && t < a; })
        .map(({ body, version, ...e }) => (void body, void version, e)); // calendarView ici sans notes ni version (relues avant d'écrire)
      return rep(200, { value });
    }
    const id = decodeURIComponent(u.pathname.split('/events/')[1] || '');
    const e = evs.get(id);
    if (!e) return rep(404);
    const etag = `W/"v${e.version}"`;
    if (m === 'GET') return rep(200, { ...e, '@odata.etag': etag });
    if (m === 'PATCH') {
      if (refus) return rep(400); // Graph qui n'accepte pas If-Match
      if (reste > 0) { reste--; e.version++; e.body = { ...e.body, content: e.body.content + ' Ajout de l’utilisateur ' + e.version }; return rep(412); }
      if ((o.headers || {})['If-Match'] !== etag) return rep(412);
      e.body = JSON.parse(o.body).body; e.version++;
      return rep(200, {});
    }
    return rep(405);
  };
  return { lire, evs, appels, patchs: () => appels.filter((x) => x.m === 'PATCH') };
}
/** Bloc en texte relu : paragraphes { titre, valeur } (titre seul sur sa ligne, valeur dessous, ligne vide entre deux) et
 *  sources groupées à la fin sous « Sources : », une ligne par rubrique, plus sous chaque rubrique (demande du 09/12). */
const lireBloc = (c) => {
  const l = c.slice(c.indexOf(DEBUT) + DEBUT.length, c.indexOf(FIN)).split('\n').slice(1); // la fin de la ligne du repère
  const k = l.indexOf('Sources :');
  assert.ok(k > 0, 'sources groupées sous « Sources : »');
  const rubriques = [];
  for (let i = 0; i + 2 < k; i += 3) {
    assert.equal(l[i], '', 'ligne vide avant chaque rubrique');
    assert.ok(l[i + 1] && l[i + 2], 'titre seul sur sa ligne, valeur dessous');
    rubriques.push({ titre: l[i + 1], valeur: l[i + 2] });
  }
  assert.equal(l[k - 1], '', 'ligne vide avant « Sources : »');
  const sources = l.slice(k + 1).filter(Boolean).map((x) => { const j = x.indexOf(' : '); return { titre: x.slice(0, j), source: x.slice(j + 3) }; });
  assert.deepEqual(sources.map((x) => x.titre), rubriques.map((x) => x.titre), 'une ligne de source par rubrique, dans le même ordre');
  return { rubriques, sources };
};
const passage = (g, base, o = {}) => passagePreparation({ base, jeton: async () => 'jeton', lire: g.lire, maintenant: o.maintenant || T0,
  chercherSources: o.sources || (async () => []), relever: o.relever ?? null });

test('AGE6 et AGE11 : 5 rendez-vous de J à J+7 : un bloc à la fin des notes, chaque rubrique avec sa source ; hors des 8 jours : rien', async () => {
  const dedans = [0.2, 1, 3, 5, 7].map((n, i) => ev({ id: 'r' + i, debut: jourPlus(n, 15), body: { contentType: 'text', content: 'Notes de l’utilisateur ' + i } }));
  const dehors = ev({ id: 'loin', debut: jourPlus(9) });
  const g = fauxGraph([...dedans, dehors]), base = baseMemoire();
  await passage(g, base);
  assert.equal(g.patchs().length, 5);
  for (const e of dedans) {
    const c = g.evs.get(e.id).body.content;
    assert.ok(c.startsWith(e.body.content), 'texte de l’utilisateur gardé devant');
    assert.ok(c.trimEnd().endsWith(FIN), 'bloc à la fin');
    const b = lireBloc(c);
    assert.ok(b.rubriques.length >= 3 && b.sources.every((x) => x.source.length > 3), 'chaque rubrique a sa source (à la fin)');
  }
  assert.equal(g.evs.get('loin').body.content, '', 'hors des 8 jours : rien');
  assert.ok(!g.appels.some((a) => a.url.includes('loin')), 'hors des 8 jours : pas même lu');
});

test('AGE7 et AGE12 : 5 cas, texte de l’utilisateur identique à l’octet près ; 2 passages = 1 seul bloc ; 0 DELETE', async () => {
  const r = [{ titre: 'Adresse', texte: '12 rue des Lilas, 75011 Paris', source: 'lieu du rendez-vous' }];
  // 1. notes vides
  const vide = nouveauCorps({ contentType: 'text', content: '' }, r, null);
  assert.ok(vide.ecrire && vide.contenu === bloc(r, false));
  // 2. texte
  const t = 'Penser au parking.\nCode 1234';
  const x = nouveauCorps({ contentType: 'text', content: t }, r, null);
  assert.ok(x.ecrire && x.contenu.startsWith(t + '\n\n') && x.contenu.endsWith(FIN));
  // 3. HTML : ajouté avant </body>, le reste identique
  const h = '<html><head><meta charset="utf-8"></head><body><div>Texte <b>gras</b> &amp; accents é</div></body></html>';
  const y = nouveauCorps({ contentType: 'html', content: h }, r, null);
  const k = h.lastIndexOf('</body>');
  assert.ok(y.ecrire && y.contenu.startsWith(h.slice(0, k)) && y.contenu.endsWith(h.slice(k)) && y.contentType === 'html');
  // 4. bloc déjà là (écrit par Claude, trace juste) : seul le bloc change, le texte avant et après reste
  const avant = 'Avant\n', apres = '\nAprès (ajouté plus tard)';
  const ancien = bloc([{ titre: 'Adresse', texte: 'ancienne', source: 'lieu du rendez-vous' }], false);
  const z = nouveauCorps({ contentType: 'text', content: avant + ancien + apres }, r, { ecrit_le: 'x', empreinte: /** @type {any} */ (nouveauCorps({ content: '' }, [{ titre: 'Adresse', texte: 'ancienne', source: 'lieu du rendez-vous' }], null)).empreinte });
  assert.ok(z.ecrire && z.contenu === avant + bloc(r, false) + apres);
  // 5. repères touchés (fin effacée) : rien
  const w = nouveauCorps({ contentType: 'text', content: 'Mot ' + DEBUT + '\nAdresse : x' }, r, { ecrit_le: 'x', empreinte: 'e' });
  assert.equal(w.ecrire, false);
  assert.equal(trouverBloc('Mot ' + DEBUT).etat, 'touche');
  // bloc modifié à la main par l'utilisateur : rien
  const modifie = nouveauCorps({ contentType: 'text', content: bloc([{ titre: 'Adresse', texte: 'corrigée à la main', source: 's' }], false) }, r, { ecrit_le: 'x', empreinte: 'autre' });
  assert.equal(modifie.ecrire, false);
  // accents réécrits en entités par Outlook : le repère se retrouve
  assert.equal(trouverBloc('<p>' + bloc(r, true).replace(/é/g, '&eacute;').replace(/ /g, '&nbsp;') + '</p>').etat, 'present');
  // 2 passages de suite (2 jours) = 1 seul bloc
  const g = fauxGraph([ev({ id: 'a', body: { contentType: 'html', content: h } })]), base = baseMemoire();
  await passage(g, base);
  await passage(g, base, { maintenant: jourPlus(1, 8) }); // le lendemain, avant le rendez-vous : identique
  const c = g.evs.get('a').body.content;
  assert.equal(c.split('Préparé par Claude').length - 1, 1);
  assert.equal(g.patchs().length, 1);
  assert.ok(c.startsWith(h.slice(0, k)) && c.endsWith(h.slice(k)));
  // AGE12 : aucun DELETE, ni dans le code ni vers le faux Graph
  const code = readFileSync(new URL('../api/_coeur/rdvPreparation.js', import.meta.url), 'utf8');
  assert.doesNotMatch(code, /DELETE|\.delete\(|permanentDelete/i);
  assert.ok(!g.appels.some((a) => a.m === 'DELETE'));
});

test('AGE8 et AGE10 : rien sans source ; le cas du dentiste : 8 rubriques ; une phrase inventée par l’IA est jetée', async () => {
  // 5 rendez-vous sans aucune source : 0 bloc
  const sans = [1, 2, 3, 4, 5].map((n) => ev({ id: 's' + n, subject: 'Sujet ' + n, location: null, debut: jourPlus(n) }));
  const g0 = fauxGraph(sans);
  await passage(g0, baseMemoire(), { relever: async () => ({ rubriques: [{ titre: 'Code', texte: 'inventé', source: 1 }] }) });
  assert.equal(g0.patchs().length, 0);
  // dentiste
  const sources = [
    { genre: 'mail_recu', personnes: 'Accueil du Parc <accueil@parc-dentaire.test>', titre: 'Confirmation de votre rendez-vous', quand: '2026-12-02T10:00:00Z', texte: 'Votre rendez-vous est confirmé. Cabinet : 01 23 45 67 89. Merci d’apporter votre carte Vitale et votre carte de mutuelle.' },
    { genre: 'document', titre: 'Carte mutuelle', quand: '2026-01-05T10:00:00Z', texte: 'Mutuelle Exemple, adhérent n° 000123' },
    // relecture du 09/12 : un mail ENVOYÉ (signature de l'utilisateur) et un mail reçu d'un autre expéditeur, plus récents : ignorés
    { genre: 'mail_envoye', personnes: 'Parc dentaire <accueil@parc-dentaire.test>', titre: 'Re: rendez-vous', quand: '2026-12-05T10:00:00Z', texte: 'Merci. Signature : 06 99 99 99 99' },
    { genre: 'mail_recu', personnes: 'Lettre d’information <info@autre.test>', titre: 'Offre du mois', quand: '2026-12-06T10:00:00Z', texte: 'Appelez le 01 11 11 11 11' }
  ];
  const passe = { ...ev({ id: 'juin', debut: new Date('2026-06-03T08:00:00Z') }) };
  const ancienDouble = { ...ev({ id: 'double', debut: new Date('2026-09-01T08:00:00Z') }), categories: ['Mon QG'] }; // ancien double Mon QG : pas un rendez-vous
  const dentiste = ev({ id: 'dent', subject: 'Dentiste' });
  const g = fauxGraph([passe, ancienDouble, dentiste]);
  const relever = async () => ({ rubriques: [
    { titre: 'Quoi apporter', texte: 'apporter votre carte Vitale et votre carte de mutuelle', source: 1 },
    { titre: 'Couleur préférée', texte: 'Votre rendez-vous est confirmé', source: 1 }, // titre hors de la liste fermée : jeté
    { titre: 'Documents demandés', texte: 'votre carte', source: 1 }, // moins de 12 caractères (11) : jeté
    { titre: 'Mutuelle', texte: 'Mutuelle Exemple, adhérent n° 000123', source: 2 },
    { titre: 'Code d’accès', texte: 'code 4567 au portail', source: 1 } // pas dans la source : inventé
  ] });
  await passage(g, baseMemoire(), { sources: async () => sources, relever });
  const c = g.evs.get('dent').body.content;
  const b = lireBloc(c);
  assert.deepEqual(b.rubriques.map((x) => x.titre), ['Lieu', 'Adresse', 'Trajet', 'Téléphone', 'Dernier rendez-vous', 'Dernier échange', 'Quoi apporter', 'Mutuelle']);
  assert.doesNotMatch(c, /06 99 99 99 99|01 11 11 11 11|Offre du mois|Re: rendez-vous|Couleur/);
  const lecturePasse = g.appels.find((a) => a.url.includes('/calendarview') && a.url.includes('2025-'));
  assert.ok(lecturePasse && new URL(lecturePasse.url).searchParams.get('$orderby') === 'start/dateTime desc', 'rendez-vous passés : le plus récent d’abord');
  assert.doesNotMatch(c, /4567/);
  // chaque information écrite se retrouve dans sa source (lieu, agenda, mail, document)
  const tout = JSON.stringify(ADR) + sources.map((s) => s.titre + ' ' + s.texte).join(' ');
  for (const x of ['Cabinet du Parc', '12 rue des Lilas', '01 23 45 67 89', 'Confirmation de votre rendez-vous', 'carte Vitale', 'adhérent n° 000123']) {
    assert.ok(c.includes(x) && tout.includes(x), x);
  }
  const de = (t) => b.rubriques.find((x) => x.titre === t), src = (t) => (b.sources.find((x) => x.titre === t) || {}).source;
  assert.equal(de('Dernier rendez-vous').valeur, 'mercredi 3 juin 2026');
  assert.equal(src('Dernier rendez-vous'), 'agenda Outlook');
  assert.equal(src('Dernier échange'), 'mail reçu le 02/12/2026');
  assert.equal(src('Mutuelle'), 'document « Carte mutuelle »');
  assert.match(de('Trajet').valeur, /^https:\/\/www\.google\.com\/maps\/dir\/\?api=1&destination=\S+$/, 'trajet = le lien seul');
  assert.ok(c.includes(DEBUT + '\n\nLieu\nCabinet du Parc\n\nAdresse\n12 rue des Lilas, 75011 Paris\n\nTrajet\nhttps://'),
    'titre seul sur sa ligne, valeur dessous, ligne vide entre rubriques');
  assert.ok(c.includes('\n\nSources :\nLieu : lieu du rendez-vous\nAdresse : lieu du rendez-vous\n'), 'sources groupées à la fin');
  // rendez-vous où rien d'utile n'existe : 0 rubrique
  assert.deepEqual(rubriquesDe(ev({ subject: 'Rien', location: null }), {}), []);
});

test('AGE7 (relecture) : une image ajoutée par l’utilisateur dans le bloc le fige : jamais réécrit, image gardée', async () => {
  const g = fauxGraph([ev({ id: 'img', body: { contentType: 'html', content: '<html><body><div>Notes</div></body></html>' } })]), base = baseMemoire();
  await passage(g, base);
  const e = g.evs.get('img');
  e.body = { ...e.body, content: e.body.content.replace('Adresse<br>', 'Adresse<br><img src="cid:plan@x"><br>') };
  const avant = e.body.content;
  const autres = async () => [{ genre: 'mail_recu', personnes: 'Accueil du Parc', titre: 'Nouveau mail', quand: '2026-12-09T07:00:00Z', texte: 'Texte' }];
  await passage(g, base, { maintenant: jourPlus(0.9, 8), sources: autres }); // le lendemain, avec une rubrique de plus
  assert.equal(g.patchs().length, 1);
  assert.equal(e.body.content, avant);
  assert.match(e.body.content, /cid:plan@x/);
});

test('Budget (relecture) : moins de 15 s restantes = arrêt propre, aucun appel à l’IA ni écriture', async () => {
  const g = fauxGraph([ev({ id: 'b1' })]);
  let appelsIA = 0;
  const r = await passagePreparation({ base: baseMemoire(), jeton: async () => 'jeton', lire: g.lire, maintenant: T0, budgetMs: 14000,
    chercherSources: async () => [{ genre: 'mail_recu', titre: 't', texte: 'x' }], relever: async () => { appelsIA++; return null; } });
  assert.match(r, /pas assez de temps/);
  assert.equal(appelsIA, 0);
  assert.equal(g.appels.length, 0);
});

test('AGE9 : trajet = lien gratuit seulement avec une adresse ; jamais de durée', () => {
  assert.equal(adresseDuLieu({ displayName: '8 avenue de la Gare 69002 Lyon' }), '8 avenue de la Gare 69002 Lyon');
  assert.equal(adresseDuLieu({ displayName: 'Bureau' }), '');
  assert.equal(adresseDuLieu(null), '');
  const avec = rubriquesDe(ev({ location: ADR }), {});
  const t = avec.find((r) => r.titre === 'Trajet');
  assert.ok(t && t.lien === lienTrajet('12 rue des Lilas, 75011 Paris') && t.lien.startsWith('https://www.google.com/maps/dir/?api=1&destination='));
  assert.ok(!avec.some((r) => /\b\d+\s*(min|minutes|h)\b|durée de/i.test(r.texte)), '0 durée écrite');
  assert.ok(!rubriquesDe(ev({ location: { displayName: 'Bureau' } }), {}).some((r) => r.titre === 'Trajet'));
  assert.ok(!rubriquesDe(ev({ location: null }), {}).some((r) => r.titre === 'Trajet'));
  assert.match(bloc(avec, true), /<a href="https:\/\/www\.google\.com\/maps\/dir\/\?api=1&amp;destination=/);
});

test('AGE13 et AGE14 : réunion avec d’autres invités ou envoyée par quelqu’un d’autre : rien dans Outlook, préparation gardée dans Mon QG', async () => {
  const invite = { emailAddress: { address: 'quelqu.un@exemple.test', name: 'Quelqu’un' }, type: 'required' };
  const org = ev({ id: 'org', isOrganizer: true, attendees: [invite] });
  const recu = ev({ id: 'recu', isOrganizer: false, attendees: [] });
  const seul = ev({ id: 'seul' });
  const illisible = ev({ id: 'illisible', attendees: undefined });
  const g = fauxGraph([org, recu, seul, illisible]), base = baseMemoire();
  await passage(g, base);
  assert.deepEqual(g.patchs().map((a) => decodeURIComponent(a.url.split('/events/')[1])), ['seul']);
  const gardees = await preparationsGardees(base);
  assert.deepEqual(Object.keys(gardees).sort(), ['org', 'recu']);
  assert.ok(gardees.org.rubriques.every((r) => r.source));
  assert.equal(gardeEcriture({ type: 'singleInstance', isOrganizer: true }), 'invités illisibles');
});

test('AGE15 : If-Match ; 1 conflit = 2e essai juste ; 2 conflits = 0 écriture ; refus d’If-Match = rien ; texte de l’utilisateur jamais perdu', async () => {
  const un = fauxGraph([ev({ id: 'c1', body: { contentType: 'text', content: 'Texte' } })], { conflits: 1 });
  await passage(un, baseMemoire());
  const c = un.evs.get('c1').body.content;
  assert.ok(c.startsWith('Texte Ajout de l’utilisateur 2') && c.includes(DEBUT), c);
  assert.ok(un.patchs().every((a) => /^W\/"v\d+"$/.test(a.headers['If-Match'])));
  assert.equal(un.patchs().length, 2);
  const deux = fauxGraph([ev({ id: 'c2', body: { contentType: 'text', content: 'Texte' } })], { conflits: 2 });
  const base2 = baseMemoire();
  await passage(deux, base2);
  assert.equal(deux.patchs().length, 2);
  assert.equal(deux.evs.get('c2').body.content, 'Texte Ajout de l’utilisateur 2 Ajout de l’utilisateur 3');
  // retenté au passage suivant (pas marqué « préparé » ce jour-là)
  await passage(deux, base2, { maintenant: new Date(T0.getTime() + 3 * 3600e3) });
  assert.ok(deux.evs.get('c2').body.content.startsWith('Texte Ajout de l’utilisateur 2 Ajout de l’utilisateur 3') && deux.evs.get('c2').body.content.includes(DEBUT));
  const refus = fauxGraph([ev({ id: 'c3', body: { contentType: 'text', content: 'Texte' } })], { refus: 1 });
  await passage(refus, baseMemoire());
  assert.equal(refus.evs.get('c3').body.content, 'Texte');
});

test('AGE16 : bloc effacé par l’utilisateur jamais réécrit (7 passages) ; id changé avec le bloc présent : jamais doublé', async () => {
  const g = fauxGraph([ev({ id: 'e1', debut: jourPlus(7, 10), body: { contentType: 'text', content: 'Notes' } })]), base = baseMemoire();
  await passage(g, base);
  assert.equal(g.patchs().length, 1);
  g.evs.get('e1').body = { contentType: 'text', content: 'Notes' }; // l'utilisateur efface le bloc
  for (let i = 1; i <= 7; i++) await passage(g, base, { maintenant: new Date(T0.getTime() + i * 3 * 3600e3 + (i > 3 ? 86400e3 : 0)) });
  assert.equal(g.patchs().length, 1, '7 passages suivants : 0 écriture');
  assert.equal(g.evs.get('e1').body.content, 'Notes');
  // id changé (déplacé vers un autre calendrier) : pas de trace, bloc retrouvé par son repère
  const avecBloc = 'Notes\n\n' + bloc([{ titre: 'Adresse', texte: 'x', source: 'lieu du rendez-vous' }], false);
  const g2 = fauxGraph([ev({ id: 'nouvel-id', body: { contentType: 'text', content: avecBloc } })]), base2 = baseMemoire();
  await passage(g2, base2);
  await passage(g2, base2, { maintenant: jourPlus(1, 12) });
  assert.equal(g2.patchs().length, 0);
  assert.equal(g2.evs.get('nouvel-id').body.content, avecBloc);
  // trace illisible : rien n'est écrit
  const g3 = fauxGraph([ev({ id: 't' })]);
  const casse = { ...baseMemoire(), etats: async () => { throw new Error('base coupée'); } };
  assert.match(await passage(g3, casse), /trace illisible/);
  assert.equal(g3.appels.length, 0);
});

test('AGE17 : série hebdomadaire : écriture sur l’occurrence, jamais sur la série', async () => {
  const serie = ev({ id: 'serie', type: 'seriesMaster' });
  const occ = ev({ id: 'occ1', type: 'occurrence', debut: jourPlus(2) });
  const g = fauxGraph([serie, occ]);
  await passage(g, baseMemoire());
  assert.deepEqual(g.patchs().map((a) => decodeURIComponent(a.url.split('/events/')[1])), ['occ1']);
  assert.equal(gardeEcriture({ type: 'seriesMaster', isOrganizer: true, attendees: [] }), 'série entière : jamais');
});

test('G58 : au plus 7 passages par jour, pas deux en moins de 2 h ; branché sur le passage robot du tri (jamais la nuit, jamais l’écran)', async () => {
  const g = fauxGraph([]), base = baseMemoire();
  let faits = 0;
  for (let i = 0; i < 12; i++) if (!/récemment/.test(await passage(g, base, { maintenant: new Date(Date.parse('2026-12-09T00:30:00Z') + i * 2 * 3600e3) }))) faits++;
  assert.equal(faits, MAX_PAR_JOUR);
  const b1 = baseMemoire();
  await passage(g, b1);
  assert.match(await passage(g, b1, { maintenant: new Date(T0.getTime() + 3600e3) }), /récemment/, 'moins de 2 h après le précédent');
  const appels = [];
  const prep = async (b, o) => { appels.push(o); return 'ok'; };
  const b2 = baseMemoire();
  await passageTri(async () => ({ fait: true, statut: 'OK' }), { base: b2, robots: true, surveiller: async () => {}, preparer: prep });
  await passageTri(async () => ({ fait: true, statut: 'OK' }), { base: b2, robots: true, nuit: true, surveiller: async () => {}, preparer: prep });
  await passageTri(async () => ({ fait: true, statut: 'OK' }), { base: b2, robots: false, surveiller: async () => {}, preparer: prep });
  assert.equal(appels.length, 1);
  assert.ok(appels[0].budgetMs > 200e3 && appels[0].budgetMs <= 280e3, 'budget = temps restant de la fonction du tri');
  assert.ok([...base.kv.keys()].every((k) => k === 'rdvprep:passages' || k.startsWith(CLE)));
});

test('mails-direct-1 : mails non lus = notés dans le bloc et réessayés au passage suivant ; jamais à la place d’une préparation plus complète', async () => {
  const base = baseMemoire(), g = fauxGraph([ev({ id: 'm1' })]), h = (n) => new Date(T0.getTime() + n * 3 * 3600e3);
  const panne = async () => Object.assign([], { panne: true });
  await passage(g, base, { sources: panne });
  assert.match(g.evs.get('m1').body.content, /Mails non vérifiés/);
  await passage(g, base, { sources: async () => [], maintenant: h(1) }); // même jour : réessayé, la note part
  assert.doesNotMatch(g.evs.get('m1').body.content, /Mails non vérifiés/);
  const complet = g.evs.get('m1').body.content;
  await passage(g, base, { sources: panne, maintenant: new Date(T0.getTime() + 86400e3 / 2 + 7 * 3600e3) });
  await passage(g, base, { sources: async () => { throw new Error('panne'); }, maintenant: new Date(T0.getTime() + 20 * 3600e3) });
  assert.equal(g.evs.get('m1').body.content, complet);
  const vide = fauxGraph([ev({ id: 'm2', location: null })]);
  await passage(vide, baseMemoire(), { sources: panne });
  assert.equal(vide.patchs().length, 0, 'la note seule n’écrit rien dans l’agenda');
});
