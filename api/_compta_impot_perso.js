// D123 (lot P1, choix de Franck du 14/12/2026 10 h 22 sur la carte « Quel chiffre mettre en haut de la page Perso ? ») :
// chiffre du haut de la page Perso = impôt sur le revenu du foyer. Fonction pure (tests/compta-perso-impot.test.js).
// Année close = impôt lu sur l'avis (config/perso.json › anneeAAAA.avis.impot) ; année estimée = estimation de l'appli
// (api/_perso.js › etatPerso.anEstime, même source que la page /perso), toujours « provisoire » ; sinon « à vérifier ».
// Aucun chiffre deviné : une source absente donne montant null et la raison.

/**
 * @param {{ an: number, perso: any, etat: any, rejouer?: (a: any, o: { pinel?: number }) => { impot: number } }} o
 *   perso = config/perso.json ; etat = etatPerso() ; rejouer = rejouerAvis (api/_perso.js)
 */
export function impotPerso({ an, perso, etat, rejouer }) {
  const a = (perso || {})[`annee${an}`] || {}, e = etat || {};
  const num = (/** @type {any} */ v) => typeof v === 'number' && isFinite(v);
  const out = /** @type {any} */ ({ an, statut: 'aVerifier', montant: null, source: null, detail: null, aVerifier: [], corrige: null, controleOk: null });
  if (a.avis && num(a.avis.impot)) {
    out.statut = 'lu'; out.montant = a.avis.impot;
    const src = (Array.isArray(a.sources) ? a.sources : [a.sources]).filter(Boolean).map(String);
    out.source = src.find((x) => /avis/i.test(x.split('/').pop() || '')) || 'avis d’impôt recopié dans les réglages (config/perso.json)';
    if (Number(e.anneeCloturee) === an && e.anClos) out.controleOk = e.anClos.controleOk === true;
    const corr = a.cases2042 && a.cases2042.corrective;
    if (corr && corr.cases) {
      const cases = Object.entries(corr.cases).map(([k, v]) => `${k} = ${Number(v).toLocaleString('fr-FR').replace(/ /g, ' ')} €`).join(', ');
      out.aVerifier.push({ texte: 'Avis corrigé attendu', detail: `${corr.source || 'déclaration corrective'} : ${cases}${corr.lueLe ? ` (lue le ${String(corr.lueLe).split('-').reverse().join('/')})` : ''}. Le chiffre affiché reste celui de l’avis reçu.` });
      // Recalcul de l'appli avec la réduction Pinel de la corrective (seule case de la corrective qui change l'impôt au barème) : dit à part, jamais à la place du chiffre lu
      if (typeof rejouer === 'function' && num(corr.cases['7JW'])) { const r = rejouer(a, { pinel: corr.cases['7JW'] }); if (r && num(r.impot)) out.corrige = { montant: r.impot, source: `recalcul de l’appli : cases de la déclaration déposée, réduction Pinel (7JW) de la corrective, barème ${an}` }; }
    }
    return out;
  }
  if (Number(e.annee) === an && e.anEstime && e.anEstime.sansSalaire && num(e.anEstime.sansSalaire.totalAPayer)) {
    const s = e.anEstime.sansSalaire;
    out.statut = 'estime'; out.montant = s.totalAPayer;
    out.detail = { impot: num(s.impotFinal) ? s.impotFinal : null, prelevementsSociaux: num(s.prelevementsSociaux) ? s.prelevementsSociaux : null, revenuImposable: num(s.revenuImposable) ? s.revenuImposable : null };
    out.source = `estimation de l’appli (page Mes comptes perso) : revenus ${an} connus dans les réglages (config/perso.json), barème de config/fiscalite.json`;
    if (e.anEstime.conseil) out.aVerifier.push({ texte: `Estimé sans salaire de gérant en ${an}`, detail: String(e.anEstime.conseil) });
    for (const t of Array.isArray(e.anEstime.aCompleter) ? e.anEstime.aCompleter : []) out.aVerifier.push({ texte: 'Revenus financiers à compléter', detail: String(t) });
    out.aVerifier.push({ texte: 'Chiffre définitif sur l’avis d’impôt', detail: `l’avis de ${an + 1} donnera l’impôt réel ${an}` });
    return out;
  }
  out.aVerifier.push({ texte: 'Avis d’impôt pas lu', detail: `aucun avis ${an} ni estimation dans les réglages (config/perso.json › annee${an}) : avis à fournir` });
  return out;
}
