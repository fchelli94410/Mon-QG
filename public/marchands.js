// Point 3 (07/12/2026) : dépenses sans papier d'un compte mixte ou achats en ligne. Avant, le code écrivait « perso probable » ;
// maintenant la personne décide une fois par marchand (case « perso »), valide une fois chaque règle « sans facture » des
// réglages, et voit les lignes du relevé mal lues. Seul son clic, avec sa session connectée, enregistre
// (POST /api/home?op=lmnp-marchands) ; rien n'est coché d'avance. Une case non cochée laisse le débit « à justifier ».
(function () {
  const zone = document.getElementById('marchands');
  if (!zone) return;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const eur = (m) => `${Number(m).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
  const fr = (d) => String(d || '').split('-').reverse().join('/');
  const an = new URLSearchParams(location.search).get('an') || String(new Date().getFullYear());
  const exemples = (xs) => (xs || []).map((e) => `<li>${esc(fr(e.date))} · ${esc(e.compte)} · ${esc(eur(e.montant))} · ${esc(e.libelle)}</li>`).join('');
  async function envoyer(corps, bouton) {
    bouton.disabled = true;
    const r = await fetch('/api/home?op=lmnp-marchands', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ an: Number(an), ...corps }) }).catch(() => null);
    const j = r ? await r.json().catch(() => ({})) : {};
    if (!r || !r.ok) { bouton.disabled = false; alert(j.message || j.erreur || 'Pas enregistré, réessaie.'); return; }
    if (j.message) alert(j.message);
    charger();
  }
  async function charger() {
    let d;
    try { const r = await fetch(`/api/home?op=lmnp-marchands&an=${encodeURIComponent(an)}`, { credentials: 'same-origin' }); if (!r.ok) return; d = await r.json(); } catch { return; }
    if (!d || d.absent) { zone.innerHTML = ''; return; }
    const m = d.marchands || [], ml = d.malLues || [], sm = d.sansMarchand || [], rg = (d.regles || []).filter((x) => x.n || !x.valideLe);
    if (!m.length && !ml.length && !sm.length && !rg.some((x) => !x.valideLe)) { zone.innerHTML = ''; return; }
    const blocs = [];
    if (ml.length) blocs.push(`<section class="bloc"><h2>Lignes du relevé mal lues (${ml.length})</h2><p class="sous">Le libellé n'a pas pu être lu : le montant peut être faux. Regarde ces débits sur le relevé ; ils ne sont classés nulle part.</p><ul class="afaire marchands">${ml.map((e) => `<li><span class="bien">${esc(e.compte)}</span><span>${esc(fr(e.date))} · ${esc(eur(e.montant))}<br><span class="ou">${esc(e.libelle) || '(libellé vide)'}</span></span><span></span></li>`).join('')}</ul></section>`);
    if (sm.length) blocs.push(`<section class="bloc"><h2>Dépenses sans papier, sans nom de marchand lisible (${sm.length})</h2><p class="sous">Le nom du marchand n'a pas pu être lu : dis pour chacune si c'est du LMNP (range le papier) ou du perso.</p><ul class="afaire marchands">${sm.map((e) => `<li><span class="bien">${esc(e.compte)}</span><span>${esc(fr(e.date))} · ${esc(eur(e.montant))}<br><span class="ou">${esc(e.libelle)}</span></span><span></span></li>`).join('')}</ul></section>`);
    if (rg.length) blocs.push(`<section class="bloc"><h2>Règles « sans facture » à valider</h2><p class="sous">Ces débits n'ont pas de papier selon une règle des réglages. Valide chaque règle une fois après avoir regardé les exemples.</p><ul class="afaire marchands">${rg.map((x, i) => `<li><span class="bien">${esc(x.raison)}</span><span>${x.n} débit${x.n > 1 ? 's' : ''} · ${esc(eur(x.total))}${x.exemples && x.exemples.length ? `<details><summary>Exemples</summary><ul class="ex">${exemples(x.exemples)}</ul></details>` : ''}</span><span>${x.valideLe ? `<span class="ou">Validée le ${esc(fr(x.valideLe))}</span>` : `<button class="btn petit" data-r="${i}">Je valide</button>`}</span></li>`).join('')}</ul></section>`);
    if (m.length) blocs.push(`<section class="bloc"><h2>Dépenses sans papier, par marchand (${m.length})</h2><p class="sous">Coche « perso » pour les marchands qui ne sont jamais du LMNP. Ce qui n'est pas coché reste à justifier (range le papier). Rien n'est coché d'avance.</p>
      <p class="actions-m"><button class="btn petit" data-tout="1">Tout cocher</button> <button class="btn petit" data-tout="0">Tout décocher</button> <button class="btn plein petit" data-enr="1" disabled>Enregistrer (0)</button></p>
      <ul class="afaire marchands">${m.map((x, i) => `<li><label class="bien"><input type="checkbox" data-m="${i}"> perso</label><span><b>${esc(x.marchand)}</b> · ${x.n} débit${x.n > 1 ? 's' : ''} · ${esc(eur(x.total))}<br><span class="ou">${esc((x.comptes || []).join(', '))}</span><details><summary>Exemples</summary><ul class="ex">${exemples(x.exemples)}</ul></details></span><span></span></li>`).join('')}</ul></section>`);
    zone.innerHTML = blocs.join('');
    const cases = [...zone.querySelectorAll('input[data-m]')], enr = zone.querySelector('button[data-enr]');
    const compter = () => { if (enr) { const n = cases.filter((c) => c.checked).length; enr.textContent = `Enregistrer (${n})`; enr.disabled = !n; } };
    cases.forEach((c) => c.addEventListener('change', compter));
    zone.querySelectorAll('button[data-tout]').forEach((b) => b.addEventListener('click', () => { cases.forEach((c) => { c.checked = b.dataset.tout === '1'; }); compter(); }));
    if (enr) enr.addEventListener('click', () => envoyer({ perso: cases.filter((c) => c.checked).map((c) => m[Number(c.dataset.m)].marchand) }, enr));
    zone.querySelectorAll('button[data-r]').forEach((b) => b.addEventListener('click', () => envoyer({ regles: [rg[Number(b.dataset.r)].cle] }, b)));
  }
  charger();
})();
