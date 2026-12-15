// D206 (15/12/2026) : prise des PDF par le robot du PC (pc/telecharger.mjs), avec une fausse page (aucun navigateur).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { dejaPris, nomAnnonce, prendreLiens, suivreFactures } from '../pc/telecharger.mjs';
import { lienPermis, validerConfig } from '../pc/sites.mjs';

const PDF = Buffer.from('%PDF-1.4 essai');
// Fausse page : des liens par adresse ; chaque clic donne un PDF en visionneuse (et quitte la liste) ou un téléchargement
function fausse({ pages, depart }) {
  const etat = { url: depart, clics: [], gotos: [] };
  const attentes = { response: [], download: [] };
  const els = () => pages[etat.url] || [];
  const loc = (sel) => ({
    evaluateAll: async () => (sel === 'a[href]' ? els().filter((e) => e.href).map((e) => ({ texte: e.texte, href: e.href, ligne: e.ligne })) : els().map((e) => ({ texte: e.texte, href: e.href || '' }))),
    nth: (i) => ({
      evaluate: async () => els()[i].ligne || els()[i].texte,
      click: async () => {
        const e = els()[i]; etat.clics.push(e.texte);
        if (e.vue) { for (const a of attentes.response.splice(0)) { const r = { headers: () => ({ 'content-type': 'application/pdf;charset=UTF-8', 'content-disposition': 'attachment; filename=facture_1.pdf' }), url: () => e.vue, body: async () => PDF }; if (a.f(r)) a.ok(r); else a.ko(new Error('rien')); } etat.url = e.vers || etat.url; }
        else if (e.annule) { for (const a of attentes.download.splice(0)) a.ok({ suggestedFilename: () => 'Invoice-1.pdf', url: () => 'https://files.example/1', saveAs: async () => { throw new Error('canceled'); } }); for (const a of attentes.response.splice(0)) a.ko(new Error('rien')); }
        else for (const a of [...attentes.response.splice(0), ...attentes.download.splice(0)]) a.ko(new Error('rien'));
      }
    })
  });
  return { etat, url: () => etat.url, locator: loc, goto: async (u) => { etat.gotos.push(u); etat.url = u; },
    waitForResponse: (f) => new Promise((ok, ko) => attentes.response.push({ f, ok, ko })),
    waitForEvent: () => new Promise((ok, ko) => attentes.download.push({ ok, ko })) };
}
const outils = (dossier, pris = {}) => { const journal = []; return { journal, pris, o: { log: (t) => journal.push(t), pris, jour: '2026-12-15', sortie: dossier, propre: (s) => s.replace(/[\\/:*?"<>|]+/g, '-'), max: 12, attendre: async () => {}, domaines: ['orange.fr'], ctx: { request: { get: async () => ({ ok: () => true, body: async () => PDF }) } } } }; };
const dossier = () => fs.mkdtempSync(path.join(os.tmpdir(), 'prise-'));

test('D206 Orange : PDF affiché en visionneuse gardé, retour à la liste, facture suivante prise', async () => {
  const L = 'https://espace-client.orange.fr/x/historique-des-factures', V = 'https://espace-client.orange.fr/x/afficher-la-facture';
  const f = (d) => ({ texte: `Voir la facture du ${d} au format PDF`, vue: 'https://espace-client.orange.fr/pdf', vers: V });
  const page = fausse({ depart: L, pages: { [L]: [{ texte: 'Aide' }, f('18 novembre 2026'), f('19 octobre 2026'), f('17 septembre 2026')], [V]: [{ texte: 'Retour' }] } });
  const d = dossier(), { pris, o } = outils(d, { 'orange|Voir la facture du 17 septembre 2026 au format PDF 17 septembre 2026 40,99 €|#536': '2026-12-07' });
  const b = { pris: 0, deja: 0 };
  await prendreLiens(page, { id: 'orange' }, b, Date.now() + 60000, o);
  assert.deepEqual(b, { pris: 2, deja: 1 });
  assert.equal(page.etat.gotos.length, 2, 'retour à la liste après chaque facture');
  assert.equal(page.etat.clics.length, 2, 'la facture déjà prise n’est pas rouverte');
  assert.equal(fs.readdirSync(d).length, 2);
  assert.equal(Object.keys(pris).length, 3);
});

test('D206 : PDF venu d’un autre domaine que celui du site = jamais gardé', async () => {
  const L = 'https://espace-client.orange.fr/liste';
  const page = fausse({ depart: L, pages: { [L]: [{ texte: 'Télécharger', vue: 'https://pirate.example/x' }] } });
  const d = dossier(), { o } = outils(d), b = { pris: 0, deja: 0 };
  // la réponse étrangère est refusée ; aucun téléchargement ne suit
  const p = prendreLiens(page, { id: 'orange' }, b, Date.now() + 60000, { ...o, log: () => {} });
  page.waitForEvent = () => Promise.reject(new Error('rien'));
  await Promise.race([p, new Promise((ok) => setTimeout(ok, 300).unref())]);
  assert.equal(b.pris, 0);
  assert.equal(fs.readdirSync(d).length, 0);
});

test('D206 OpenAI : facture derrière « View » (Stripe) prise une fois, son adresse jamais au journal', async () => {
  const L = 'https://platform.openai.com/h', S = 'https://invoice.stripe.com/i/acct/live_SECRET';
  const ligne = 'A6CBF435-0001 Paid 6,00 $US 22 oct. 2026 View';
  const page = () => fausse({ depart: L, pages: { [L]: [{ texte: 'View', href: S, ligne }, { texte: 'View', href: 'https://ailleurs.example/x', ligne: 'autre' }], [S]: [{ texte: 'Télécharger la facture', annule: true }, { texte: 'Télécharger le reçu', annule: true }] } });
  const d = dossier(), { journal, o } = outils(d), s = { id: 'openai', lienFacture: { texte: '^View$', domaine: 'invoice.stripe.com' } };
  const b = { pris: 0, deja: 0 };
  await suivreFactures(page(), s, b, Date.now() + 60000, o);
  assert.deepEqual(b, { pris: 1, deja: 0 });
  assert.ok(!journal.join('\n').includes('SECRET'));
  await suivreFactures(page(), s, b, Date.now() + 60000, o);
  assert.deepEqual(b, { pris: 1, deja: 1 });
});

test('D206 : déjà pris, nom annoncé, boutiques d’applis refusées, config vérifiée', () => {
  assert.equal(dejaPris({ 'orange|Télécharger|a': 1 }, { id: 'orange', cle: 'orange|Télécharger|b', texte: 'Télécharger' }), false, 'texte sans date : clé exacte seulement');
  assert.equal(nomAnnonce('attachment; filename="../x/facture.pdf"'), 'facture.pdf');
  assert.equal(nomAnnonce(undefined), 'facture.pdf');
  assert.equal(lienPermis({ texte: 'Télécharger dans l’App Store', href: 'https://apps.apple.com/fr/app/x' }), false);
  const conf = JSON.parse(fs.readFileSync(new URL('../pc/sites-factures.json', import.meta.url), 'utf8')), sites = conf.sites || conf;
  const orange = sites.find((s) => s.id === 'orange'), abritel = sites.find((s) => s.id === 'abritel');
  assert.equal(orange.lienDocuments, '^Historique des factures$');
  assert.deepEqual(abritel.domaines, ['abritel.fr', 'accounts.expediagroup.com']);
  const mauvais = JSON.parse(JSON.stringify(conf)); (mauvais.sites || mauvais).find((s) => s.id === 'openai').lienFacture = { texte: 'Payer', domaine: 'x' };
  const pb = validerConfig(mauvais); assert.ok(JSON.stringify(pb).includes('lienFacture'));
});
