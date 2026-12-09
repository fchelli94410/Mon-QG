// Écran Compta v4, onglet « Bilan » (09/12/2026, maquettes validées par Franck, D47 : onglet-bilan, fci-bilan, perso-bilan, chelsy-bilan).
// Pur et testé (tests/compta-bilan.test.js). Rien n'est calculé hors nombres de lignes et sommes de lignes lues dans d
// (réponse de etat_lmnp ou etat_gestion) ; aucun résultat comptable : il est affiché « incomplet » tant que d ne le donne pas.
(function (racine) {
  racine.ComptaVues = racine.ComptaVues || {};
  const MOISL = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

  // Une ligne lue peut arriver en objet {date, montant} ou, dans un résumé, en tableau [date, montant, ...].
  const dateDe = (x) => (Array.isArray(x) ? x[0] : x && x.date) || '';
  const montantDe = (x) => Number(Array.isArray(x) ? x[1] : x && x.montant) || 0;
  const somme = (l) => l.reduce((a, x) => a + montantDe(x), 0);
  const pl = (n, mot) => `${n} ${mot}${n > 1 ? 's' : ''}`;
  const liste = (v) => (Array.isArray(v) ? v : []);

  /** Lignes de débit sans papier : banque.aJustifier, sinon les débits des manquants (etat_lmnp), sinon banque.enRetard. */
  function lignesSansPapier(d) {
    const b = d.banque || {};
    if (Array.isArray(b.aJustifier)) return { lignes: b.aJustifier, source: 'à justifier' };
    const deb = liste(d.manquants).flatMap((m) => liste(m && m.debits));
    if (deb.length) return { lignes: deb, source: 'à justifier' };
    return { lignes: liste(b.enRetard), source: 'en retard' };
  }

  /** Année : d.annee, sinon celle des mois lus dans d ; null si rien. */
  function anneeDe(d) {
    if (Number(d.annee) > 1900) return Number(d.annee);
    const b = d.banque || {};
    const cles = [...Object.keys((b.generique && b.generique.mois) || {}), ...liste(b.moisManquants)].filter((k) => /^\d{4}-\d{2}$/.test(k));
    return cles.length ? Number(cles.sort()[0].slice(0, 4)) : null;
  }

  function moisApresMois(d, ui, an, sp) {
    const b = d.banque || {};
    const gm = (b.generique && b.generique.mois) || {};
    const manquants = new Set(liste(b.moisManquants));
    const comptesM = liste(b.comptesManquants);
    const lu = String(d.calcule_le || (d.controle && d.controle.le) || '');
    const ref = /^\d{4}-\d{2}-\d{2}/.test(lu) ? new Date(lu) : new Date(); // fin d'un mois comparée à la date du dernier calcul lu
    const malLues = liste(b.enRetard).filter((x) => /mal lue/.test(String((x && x.question) || '')));
    const lignes = [];
    for (let i = 1; i <= 12; i++) {
      const k = `${an}-${String(i).padStart(2, '0')}`;
      const ds = sp.lignes.filter((x) => String(dateDe(x)).slice(0, 7) === k);
      const nml = malLues.filter((x) => String(dateDe(x)).slice(0, 7) === k).length;
      const g = gm[k];
      const qui = comptesM.filter((c) => liste(c && c.mois).includes(k)).map((c) => c.compte).filter(Boolean);
      let coul, etat, connu = true;
      if (manquants.has(k)) { coul = '#E3A33B'; etat = 'relevés incomplets' + (qui.length ? ' · manque ' + qui.join(' + ') : ''); }
      else if (g && g.couvert === false && new Date(an, i, 1) > ref) { coul = '#C9CCD3'; etat = 'mois en cours'; }
      else if (g && g.couvert === false) { coul = '#C9CCD3'; etat = 'relevé manquant' + (liste(g.nonCouverts).length ? ' (' + g.nonCouverts.join(', ') + ')' : ''); connu = false; }
      else if (g && g.couvert) { coul = ds.length ? '#E3A33B' : '#2E9E62'; etat = g.total != null ? `relevés lus · ${pl(g.total, 'ligne')} ${g.total > 1 ? 'lues' : 'lue'}` : 'relevés lus'; }
      else { coul = '#C9CCD3'; etat = 'à vérifier'; }
      const info = !!(g || manquants.has(k) || ds.length);
      const bits = [ui.esc(etat)];
      if (ds.length) bits.push(`${ds.length} ${sp.source}` + (nml ? `, dont ${nml} mal lue${nml > 1 ? 's' : ''}` : ''));
      if (g && Number(g.recents)) bits.push(`${Number(g.recents)} récent${Number(g.recents) > 1 ? 's' : ''} (moins de 45 jours)`);
      const amt = ds.length ? ui.eur(somme(ds)) : connu ? '—' : 'incomplet';
      lignes.push({ k, info, html: `<div class="mt"><div style="display:flex;gap:10px;align-items:center"><span style="width:10px;height:10px;border-radius:50%;background:${coul};flex:none"></span><div><div class="t">${ui.esc(ui.MOIS[i - 1].charAt(0).toUpperCase() + ui.MOIS[i - 1].slice(1))}</div><div class="s">${bits.join(' · ')}</div></div></div><div class="amt" style="font-size:13px">${amt}</div></div>` });
    }
    // Du plus récent au plus ancien ; les mois de fin d'année sans aucune information (à venir) ne sont pas montrés.
    let fin = 12;
    while (fin > 0 && !lignes[fin - 1].info) fin--;
    const vus = lignes.slice(0, fin).reverse();
    if (!vus.length) return `${ui.H('Mois après mois')}<div class="card pad"><div class="s">incomplet : aucun relevé lu pour ${an}</div></div>`;
    const nInc = [...manquants].filter((k) => String(k).startsWith(an + '-')).length;
    const tete = `<div class="h"><span>Mois après mois</span><span style="font-size:13px;font-weight:600">${nInc ? `${nInc} mois incomplet${nInc > 1 ? 's' : ''}` : ''}</span></div>`;
    const reste = vus.slice(3);
    const plus = reste.length ? `<details><summary class="mt" style="cursor:pointer;list-style:none;color:#2463CF;font-weight:600;font-size:13.5px">Voir les ${vus.length} mois</summary>${reste.map((x) => x.html).join('')}</details>` : '';
    return `${tete}<div class="card"><div class="pad" style="padding-bottom:6px"><div class="s">Lignes ${sp.source} par mois : somme des lignes du relevé.</div></div>${vus.slice(0, 3).map((x) => x.html).join('')}${plus}${sp.lignes.length ? `<div class="mt"><div class="s">somme des ${pl(sp.lignes.length, 'ligne')}</div><div class="amt">${ui.eur(somme(sp.lignes))}</div></div>` : ''}</div>`;
  }

  function toutesLesLignes(d, ui) {
    const b = d.banque || {};
    const ps = b.parStatut;
    if (!ps || typeof ps !== 'object') return '';
    const seg = [['justifié', '#2E9E62', 'justifiées'], ['décidé', '#7FC8A0', 'décidées'], ['à justifier', '#E3A33B', 'à justifier'], ['sans facture', '#C9CCD3', 'pas besoin de facture (règle)']]
      .filter(([k]) => ps[k] != null).map(([k, c, t]) => [Number(ps[k]) || 0, c, t]);
    const tot = Number(b.total) || seg.reduce((a, [v]) => a + v, 0);
    const sbar = tot ? seg.filter(([v]) => v).map(([v, c]) => `<i style="width:${(v / tot * 100).toFixed(1)}%;background:${c};display:block"></i>`).join('') : '';
    const lg = seg.map(([v, c, t]) => `<div><b style="background:${c}"></b>${t}<em>${v}</em></div>`).join('');
    return `<div class="h"><span>Toutes les lignes</span><span style="font-size:16px;font-weight:700">${b.total != null ? ui.esc(b.total) : ''}</span></div><div class="card pad"><div class="sbar" style="margin-top:0">${sbar}</div><div class="lg2">${lg}</div></div>`;
  }

  function entrees(d, ui) {
    const e = (d.banque || {}).entrees;
    if (!e || typeof e !== 'object') return '';
    const q = liste(e.questions);
    const lus = e.total != null ? `${ui.esc(e.total)} lues` : 'nombre lu : à vérifier';
    const cl = e.classees != null ? `${ui.esc(e.classees)} classées · ` : '';
    return `${ui.H('Entrées d’argent')}<div class="card">${ui.row('#F1ECFB', '#6D5BD0', 'mail', `Entrées d’argent : ${lus}`, `${cl}${q.length} à expliquer`)}${q.length ? `<div class="mt"><div class="s">somme des ${pl(q.length, 'ligne')} à expliquer</div><div class="amt">+${ui.eur(somme(q))}</div></div>` : ''}</div>`;
  }

  // La raison du contrôle peut lister des dizaines de relevés : 2 premiers motifs, puis leur nombre.
  function raisonCourte(r) {
    r = String(r || '').replace(/\b(\d{4})-(\d{2})\b/g, (m0, a, mm) => (MOISL[Number(mm) - 1] ? `${MOISL[Number(mm) - 1]} ${a}` : m0)); // « 2026-02 » → « févr. 2026 »
    if (!r) return 'raison : à vérifier';
    const p = String(r).split(' ; ');
    return p.length > 2 ? `${p.slice(0, 2).join(' ; ')} ; et ${p.length - 2} autre${p.length > 3 ? 's' : ''}` : String(r);
  }

  function detail(d, ui, sp) {
    const b = d.banque || {};
    const ps = b.parStatut || {};
    const r = [];
    r.push(ui.row('#EEF0F3', '#3B3F47', 'chart', 'Résultat de l’année', 'incomplet · pas donné par les relevés ni les papiers lus'));
    if (sp.lignes.length) r.push(ui.row('#FFF4E0', '#9A6212', 'bank', `Dépenses ${sp.source} : ${pl(sp.lignes.length, 'ligne')}`, `somme des lignes : ${ui.eur(somme(sp.lignes))}`));
    if (ps['sans facture'] != null) r.push(ui.row('#EEF0F3', '#3B3F47', 'doc', `Dépenses sans besoin de facture : ${ui.esc(ps['sans facture'])}`, 'impôts, virements entre comptes… (règle)'));
    if (b.etat) r.push(ui.row('#FDECEA', '#B3442B', 'search', `Contrôle des relevés : ${ui.esc(b.etat)}`, ui.esc(raisonCourte(b.raison))));
    return `${ui.H('Détail des calculs')}<div class="card">${r.join('')}</div>`;
  }

  /** Perso : chiffres des années passées (chiffres_a_relire), regroupés par année, jamais présentés comme vérifiés. */
  function anneesPassees(d, ui) {
    const c = liste(d.chiffres_a_relire).filter((x) => x && x.an != null);
    if (!c.length) return '';
    const ans = [...new Set(c.map((x) => x.an))].sort((a, b) => b - a);
    const blocs = ans.map((a, i) => {
      const l = c.filter((x) => x.an === a);
      const corps = l.map((x) => `<div class="mt"><div class="s">${ui.esc(x.libelle || 'à vérifier')}</div><div class="amt" style="font-size:13px">${x.montant == null ? 'à vérifier' : ui.eur(x.montant)}</div></div>`).join('');
      return `<details${i === 0 ? ' open' : ''}><summary class="mt" style="cursor:pointer;font-weight:600;font-size:13.5px">${ui.esc(a)} · ${pl(l.length, 'chiffre')}</summary>${corps}</details>`;
    }).join('');
    return `<div class="h"><span>Années passées</span><span class="tago">pas encore vérifiés</span></div><div class="card">${blocs}<div class="note" style="padding-top:10px">À confirmer en relisant chaque papier d’impôt.</div></div>`;
  }

  // D57 : chiffres des années passées et pièces de la déclaration passent dans l'onglet Bilan comptable.
  racine.ComptaVues.anneesPassees = anneesPassees;
  racine.ComptaVues.piecesDeclaration = (ui) => { let h = ''; h += `${ui.H('Déclaration')}<div class="cta" data-action="pieces" style="cursor:pointer"><span class="ti" style="background:#2A2D34;color:#fff">${ui.ic('dl')}</span><div><div class="t">Retrouver toutes les pièces</div><div class="s">Chercher et ouvrir chaque papier de l’année</div></div>${ui.CH}</div>`; return h; };

  const bilanSeul = function (ent, d, ui) {
    d = d || {};
    const an = anneeDe(d);
    const sp = lignesSansPapier(d);
    const malCles = new Set(liste((d.banque || {}).enRetard).filter((x) => x && x.cle && /mal lue/.test(String(x.question || ''))).map((x) => x.cle));
    const estMal = (x) => !Array.isArray(x) && !!(x && x.cle && malCles.has(x.cle));
    const nMal = sp.lignes.filter(estMal).length;
    const titre = an ? `Résultats ${an} en construction` : 'Résultats en construction';
    let h = `<div class="card ext"><div><span class="tago">Provisoire</span><div class="t" style="margin-top:8px">${ui.esc(titre)}</div><div class="s">Il se remplit chaque mois, à partir des relevés et des papiers</div></div></div>`;
    h += `<div class="res" style="margin-top:12px"><div class="rc"><span>Résultat ${an || ''}</span><b style="color:#6B7280">incomplet</b><small>pas encore calculé</small></div><div class="rc"><span>Dépenses ${sp.source}</span><b>${sp.lignes.length ? ui.eur(somme(sp.lignes)) : '—'}</b><small>${sp.lignes.length ? 'somme des ' + pl(sp.lignes.length, 'ligne') + (nMal ? ` · dont ${nMal} mal lue${nMal > 1 ? 's' : ''} (${ui.eur(somme(sp.lignes.filter(estMal)))}) à vérifier` : '') : 'aucune ligne lue'}</small></div></div>`;
    h += an ? moisApresMois(d, ui, an, sp) : `${ui.H('Mois après mois')}<div class="card pad"><div class="s">incomplet : année non donnée</div></div>`;
    h += toutesLesLignes(d, ui);
    h += entrees(d, ui);
    h += detail(d, ui, sp);
    return h;
  };
  // Détail par appartement en tête du Bilan (D55) quand l'état des lieux a été lu (location meublée).
  racine.ComptaVues.bilan = function (ent, d, ui) {
    const cartes = d && d._photo && racine.ComptaVues.cartesBiens ? racine.ComptaVues.cartesBiens(d._photo, ui) : '';
    let h = bilanSeul(ent, d, ui);
    const f = d && d._photo && d._photo.fiscal; // location meublée : résultat imposable du moteur, le même qu'à l'accueil (pas « incomplet »)
    if (f && typeof f.imposable === 'number') h = h.replace('<b style="color:#6B7280">incomplet</b><small>pas encore calculé</small>', `<b>${ui.eur(f.imposable / 100)}</b><small>résultat imposable (registre)</small>`);
    return cartes + h;
  };
  if (typeof module !== 'undefined') module.exports = racine.ComptaVues.bilan;
})(typeof window !== 'undefined' ? window : globalThis);
