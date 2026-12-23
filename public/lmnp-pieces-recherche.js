/* global QGAttente */
// Écran « Pièces » (08/12/2026, « go » de Franck) : chercher et compter les pièces déjà lues (marchand, bien, mois), pour chaque
// outil (LMNP, sociétés, perso), tel que le serveur les rend (/api/home?op=pieces-recherche). L'écran ne compte rien lui-même :
// il montre les nombres reçus. Montants = ceux lus sur la pièce ; « à vérifier » = lecture peu sûre ; sans fiche = compté à part.
// `html(d)` est pure (testée sans navigateur).
(function (racine) {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const eur = (c) => (c == null ? '—' : (Number(c) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €');
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
  const moisFr = (m) => (/^\d{4}-\d{2}$/.test(String(m)) ? `${MOIS[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}` : esc(m || 'sans mois'));
  const dateFr = (d) => (d ? String(d).slice(0, 10).split('-').reverse().join('/') : '');
  const sansMontant = (g) => `${g.a_verifier_nombre ? ` <small>+ ${eur(g.a_verifier_centimes)} à vérifier (${g.a_verifier_nombre})</small>` : ''}${g.sans_montant ? ` <small>(${g.sans_montant} sans montant lu)</small>` : ''}`;
  const option = (v, nom, choisi) => `<option value="${esc(v)}"${v === choisi ? ' selected' : ''}>${esc(nom)}</option>`;
  const lien = (p) => '?' + new URLSearchParams(Object.entries(p).filter(([, v]) => v !== '' && v != null).map(([k, v]) => [k, String(v)])).toString();

  function tableau(titre, groupes, nomCle, filtre, d) {
    if (!groupes.length) return '';
    const lignes = groupes.map((g) => `<tr><td class="txt">${filtre && !String(g.cle).startsWith('(') ? `<a class="lien" href="${esc(lien({ domaine: d.domaine, an: d.an, ...d.filtres, [filtre]: g.filtre ?? g.cle }))}">${nomCle(g)}</a>` : nomCle(g)}</td><td>${g.nombre}</td><td>${eur(g.total_centimes)}${sansMontant(g)}</td></tr>`).join('');
    return `<section class="carte2"><h3>${esc(titre)}</h3><div class="defile"><table class="chiffres liste"><thead><tr><th class="txt"></th><th>Pièces</th><th>Total lu (sûr)</th></tr></thead><tbody>${lignes}</tbody></table></div></section>`;
  }

  function html(d) {
    const outils = (d.outils || []).map((o) => (o.id === d.domaine ? `<b>${esc(o.nom)}</b>` : `<a class="lien" href="${esc(lien({ domaine: o.id, an: d.an }))}">${esc(o.nom)}</a>`)).join(' · ');
    const b = d.bornes || { min: d.an, max: d.an };
    const annees = [d.an - 1, d.an, d.an + 1].filter((a) => a >= b.min && a <= b.max).map((a) => (a === d.an ? `<b>${a}</b>` : `<a class="lien" href="${esc(lien({ domaine: d.domaine, an: a }))}">${a}</a>`)).join(' · ');
    const haut = `<header class="haut"><div><h1>Pièces : chercher et compter</h1><p>Outil : ${outils}<br>Année : ${annees}</p></div></header>`;
    if (d.incomplet) return `${haut}<section class="carte2"><p>${esc(d.message)}</p></section><p><a class="lien" href="/comptes">← Mes comptes</a></p>`;
    const f = d.filtres || {}, c = d.compte || {};
    const form = `<section class="carte2"><form class="filtres" method="get"><input type="hidden" name="domaine" value="${esc(d.domaine)}"><input type="hidden" name="an" value="${esc(d.an)}">
      <label>Marchand ou nom de fichier<input name="q" value="${esc(f.q)}" placeholder="ex. EDF"></label>
      <label>Bien<select name="bien">${option('', 'Tous', f.bien)}${d.choix.biens.map((b) => option(b.id, b.nom, f.bien)).join('')}</select></label>
      <label>Mois<select name="mois">${option('', 'Tous', f.mois)}${d.choix.mois.map((m) => option(m, moisFr(m), f.mois)).join('')}${option('sans', 'Sans mois', f.mois)}</select></label>
      <label>Type<select name="type">${option('', 'Tous', f.type)}${d.choix.types.map((t) => option(t.id, t.nom, f.type)).join('')}</select></label>
      <button type="submit">Chercher</button> ${f.q || f.bien || f.mois || f.type ? `<a class="lien" href="${esc(lien({ domaine: d.domaine, an: d.an }))}">Tout effacer</a>` : ''}</form>
      <p>${c.suivis} fichiers suivis : ${c.fiche} avec fiche, ${c['hors liste'] ? `${c['hors liste']} lus hors liste, ` : ''}${c['à vérifier']} à vérifier, ${c['sans fiche']} sans fiche${c.illisible ? `, ${c.illisible} scans illisibles` : ''}${c['protégé'] ? `, ${c['protégé']} papiers de locataire (jamais lus)` : ''}.</p></section>`;
    const t = d.total || { nombre: 0, total_centimes: 0, sans_montant: 0 };
    const inc = d.incompletFichiers ? `<p><span class="etat rouge">Incomplet</span> ${d.incompletFichiers} fichier(s) pas encore lus : non comptés dans ces totaux (liste en bas).</p>` : '';
    const total = `<section class="carte2"><h3>Résultat</h3><div class="gros">${t.nombre} pièce${t.nombre > 1 ? 's' : ''} · ${eur(t.total_centimes)}</div>${inc}<p>${t.a_verifier_nombre ? `${t.a_verifier_nombre} pièce(s) à vérifier (${eur(t.a_verifier_centimes)}), hors du total sûr. ` : ''}${t.hors_liste_nombre ? `${t.hors_liste_nombre} pièce(s) lues hors liste (${eur(t.hors_liste_centimes)}), hors du total sûr. ` : ''}${t.sans_montant ? `${t.sans_montant} pièce(s) sans montant lu, non comptée(s) dans le total. ` : ''}${esc(d.source)}</p></section>`;
    const groupes = `<div class="deux">${tableau('Par marchand', d.parFournisseur, (g) => esc(g.cle), 'q', d)}${tableau('Par mois', d.parMois.map((g) => ({ ...g, filtre: g.cle === 'sans mois' ? 'sans' : g.cle })), (g) => moisFr(g.cle), 'mois', d)}${tableau('Par bien', d.parBien, (g) => esc(g.cle), null, d)}</div>`;
    const lignes = (d.lignes || []).map((l) => `<tr><td>${l.mois ? moisFr(l.mois) : '—'}${l.date_piece ? `<br><small>${esc(dateFr(l.date_piece))}</small>` : ''}</td><td class="txt">${esc(l.fournisseur || '—')}</td><td>${eur(l.montant_centimes)}</td><td class="txt">${esc(l.bien_nom || '—')}<br><small>${esc(l.type_nom || '')}</small></td>
      <td class="txt"><a class="lien" href="/api/home?op=pieces-ouvrir&id=${encodeURIComponent(l.id)}" target="_blank" rel="noopener">${esc(l.nom)}</a>${l.etat === 'hors liste' ? ' <span class="etat gris" title="lue, sans case du catalogue">hors liste</span>' : ''}${l.etat === 'à vérifier' ? ` <span class="etat gris" title="${esc(l.a_verifier || '')}">à vérifier</span><br><small>${esc(l.a_verifier || '')}</small>` : ''}</td></tr>`).join('');
    const detail = `<section class="carte2"><h3>Les pièces</h3>${d.coupe ? `<p>${d.coupe} pièce(s) de plus : affine la recherche pour les voir.</p>` : ''}<div class="defile"><table class="chiffres liste"><thead><tr><th>Mois</th><th class="txt">Marchand</th><th>Montant lu</th><th class="txt">Bien et type</th><th class="txt">Pièce</th></tr></thead><tbody>${lignes || '<tr><td class="txt" colspan="5">Aucune pièce pour cette recherche.</td></tr>'}</tbody></table></div></section>`;
    const sans = (d.sansFiche || []).length ? `<section class="carte2"><details><summary>${d.incompletFichiers} fichier(s) sans montant lu (sans fiche ou scan illisible : comptés à part, jamais à 0 €)</summary><ul class="feuille">${d.sansFiche.map((s) => `<li><span>${esc(s.nom)}<br><small>${esc(s.raison)}</small></span></li>`).join('')}</ul></details></section>` : '';
    return `${haut}${form}${total}${groupes}${detail}${sans}<p><a class="lien" href="/comptes">← Mes comptes</a></p>`;
  }

  racine.QGPieces = { html };
  if (typeof document === 'undefined') return;
  const app = document.getElementById('app');
  let tour = 0; // lot 49-1 : seule la dernière lecture demandée s'affiche ; bandeau « Réessayer » : attente-max.js
  const lire = () => fetch('/api/home?op=pieces-recherche&' + new URLSearchParams(location.search).toString(), { credentials: 'same-origin', cache: 'no-store' })
    .then(async (r) => {
      if (r.status === 401) throw Object.assign(new Error('connexion'), { status: 401 });
      const j = await r.json();
      if (!r.ok) throw new Error(j.message || j.erreur || j.error || `Erreur ${r.status}`);
      return j;
    });
  function charger() {
    const moi = ++tour;
    QGAttente.suivre(lire(), charger).then((j) => { if (moi === tour) app.innerHTML = html(j); }).catch((e) => {
      if (moi !== tour) return;
      if (e.status === 401) { app.innerHTML = '<p>Connecte-toi d’abord sur <a href="/comptes">Mes comptes</a>, puis reviens ici.</p>'; return; }
      app.innerHTML = `<p class="erreur">Écran indisponible : ${esc(e.message)}</p>`;
    });
  }
  charger();
})(typeof window !== 'undefined' ? window : globalThis);
