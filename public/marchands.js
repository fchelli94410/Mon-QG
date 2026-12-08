// Point 3 (07/12/2026) : dépenses sans papier d'un compte mixte ou achats en ligne. Avant, le code écrivait « perso probable » ;
// maintenant la personne décide une fois par marchand (case « perso »), valide une fois chaque règle « sans facture » des
// réglages, et voit les lignes du relevé mal lues. 08/12 : avec le réglage sansFactureMixte, ces dépenses sont perso par défaut
// et la personne ne coche que « pro » pour un marchand dont elle est sûre. Seul son clic, avec sa session connectée, enregistre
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
    if (!m.length && !ml.length && !sm.length && !(d.pro || []).length && !rg.some((x) => !x.valideLe)) { zone.innerHTML = ''; return; }
    const blocs = [];
    if (ml.length) blocs.push(`<section class="bloc"><h2>Lignes du relevé mal lues (${ml.length})</h2><p class="sous">Le libellé n'a pas pu être lu : le montant peut être faux. Regarde ces débits sur le relevé ; ils ne sont classés nulle part.</p><ul class="afaire marchands">${ml.map((e) => `<li><span class="bien">${esc(e.compte)}</span><span>${esc(fr(e.date))} · ${esc(eur(e.montant))}<br><span class="ou">${esc(e.libelle) || '(libellé vide)'}</span></span><span></span></li>`).join('')}</ul></section>`);
    if (sm.length) blocs.push(`<section class="bloc"><h2>Dépenses sans papier, sans nom de marchand lisible (${sm.length})</h2><p class="sous">Le nom du marchand n'a pas pu être lu : dis pour chacune si c'est du LMNP (range le papier) ou du perso.</p><ul class="afaire marchands">${sm.map((e) => `<li><span class="bien">${esc(e.compte)}</span><span>${esc(fr(e.date))} · ${esc(eur(e.montant))}<br><span class="ou">${esc(e.libelle)}</span></span><span></span></li>`).join('')}</ul></section>`);
    if (rg.length) blocs.push(`<section class="bloc"><h2>Règles « sans facture » à valider</h2><p class="sous">Ces débits n'ont pas de papier selon une règle des réglages. Valide chaque règle une fois après avoir regardé les exemples.</p><ul class="afaire marchands">${rg.map((x, i) => `<li><span class="bien">${esc(x.raison)}</span><span>${x.n} débit${x.n > 1 ? 's' : ''} · ${esc(eur(x.total))}${x.exemples && x.exemples.length ? `<details><summary>Exemples</summary><ul class="ex">${exemples(x.exemples)}</ul></details>` : ''}</span><span>${x.valideLe ? `<span class="ou">Validée le ${esc(fr(x.valideLe))}</span>` : `<button class="btn petit" data-r="${i}">Je valide</button>`}</span></li>`).join('')}</ul></section>`);
    // 08/12 (décision de Franck) : marchands perso PAR DÉFAUT (réglage) : il ne coche que « pro » pour ceux dont il est sûr
    const md = m.filter((x) => x.parDefaut), mr = m.filter((x) => !x.parDefaut), pro = d.pro || [];
    const ligne = (x, mot) => `<li><label class="bien"><input type="checkbox" data-m="${esc(x.marchand)}" data-sorte="${mot}"> ${mot}</label><span><b>${esc(x.marchand)}</b> · ${x.n} débit${x.n > 1 ? 's' : ''} · ${esc(eur(x.total))}<br><span class="ou">${esc((x.comptes || []).join(', '))}</span><details><summary>Exemples</summary><ul class="ex">${exemples(x.exemples)}</ul></details></span><span></span></li>`;
    const boutons = '<p class="actions-m"><button class="btn plein petit" data-enr="1" disabled>Enregistrer (0)</button></p>';
    if (md.length) blocs.push(`<section class="bloc"><h2>Dépenses sans papier comptées en perso${rg.some((x) => !x.valideLe && /par d[ée]faut/.test(x.raison)) ? ' (dès que tu valides la règle ci-dessus)' : ''} (${md.length} marchands)</h2><p class="sous">Elles restent en perso tant qu'aucune facture (LMNP ou d'une de tes sociétés) n'est rangée ; une facture rangée les reclasse toute seule. Ne coche « pro » que pour un marchand dont tu es sûr. Dans le doute, ne coche rien.</p>${boutons}<ul class="afaire marchands">${md.map((x) => ligne(x, 'pro')).join('')}</ul></section>`);
    if (mr.length) blocs.push(`<section class="bloc"><h2>Dépenses sans papier, « pro à justifier » par défaut (${mr.length} marchands)</h2><p class="sous">Pro = LMNP ou une de tes sociétés. Coche « perso » seulement pour un marchand que tu sais perso : ses dépenses sont éliminées. Le reste attend sa facture ; sans facture, on décidera ensemble s'il faut la garder.</p>${md.length ? '' : boutons}<ul class="afaire marchands">${mr.map((x) => ligne(x, 'perso')).join('')}</ul></section>`);
    if (pro.length) blocs.push(`<section class="bloc"><h2>Marchands dits « pro » : facture à ranger (${pro.length})</h2><p class="sous">Range leur facture. Erreur ? Coche « perso » et enregistre.</p>${md.length || mr.length ? '' : boutons}<ul class="afaire marchands">${pro.map((x) => `<li><label class="bien"><input type="checkbox" data-m="${esc(x)}" data-sorte="perso"> perso</label><span><b>${esc(x)}</b></span><span></span></li>`).join('')}</ul></section>`);
    zone.innerHTML = blocs.join('');
    const cases = [...zone.querySelectorAll('input[data-m]')], enr = zone.querySelector('button[data-enr]');
    const cochees = (sorte) => cases.filter((c) => c.checked && c.dataset.sorte === sorte).map((c) => c.dataset.m);
    const compter = () => { if (enr) { const n = cases.filter((c) => c.checked).length; enr.textContent = `Enregistrer (${n})`; enr.disabled = !n; } };
    cases.forEach((c) => c.addEventListener('change', compter));
    if (enr) enr.addEventListener('click', () => envoyer({ perso: cochees('perso'), pro: cochees('pro') }, enr));
    zone.querySelectorAll('button[data-r]').forEach((b) => b.addEventListener('click', () => envoyer({ regles: [rg[Number(b.dataset.r)].cle] }, b)));
  }
  charger();
})();
