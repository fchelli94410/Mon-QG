// Contraste de chaque texte visible d'une page (C171, C173, ECR15) : fonction jouée dans le navigateur par ecrans-tel-jours.mjs et
// ecrans-8jours.mjs ; rend les textes sous 4,5:1 (3:1 en grand) ; renforcé : 7:1 (4,5:1 en grand). Une fiche ouverte est mesurée seule.
export const MESURE = (renforce = false) => {
  const rgba = (s) => { const k = s.match(/color\(srgb ([^)]+)\)/); if (k) { const p = k[1].split(/[ /]+/).map(Number); return [p[0] * 255, p[1] * 255, p[2] * 255, p[3] ?? 1]; } const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).map(Number); return [p[0], p[1], p[2], p[3] ?? 1]; };
  const sur = (h, f) => [0, 1, 2].map((i) => h[i] * h[3] + f[i] * (1 - h[3])).concat(1);
  const lum = (c) => { const f = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2]; };
  const ratio = (a, z) => { const [x, y] = [lum(a), lum(z)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  // les fonds possibles sous un texte (chaque couleur d'un dégradé compte)
  const fonds = (e) => {
    const pile = [];
    for (let x = e; x; x = x.parentElement) {
      const c = getComputedStyle(x), col = rgba(c.backgroundColor);
      if (c.backgroundImage.includes('gradient')) { const st = [...c.backgroundImage.matchAll(/rgba?\([^)]+\)/g)].map((m) => rgba(m[0])); if (st.length) { pile.push(st); if (st.every((q) => q[3] === 1)) break; } }
      if (col && col[3] > 0) { pile.push([col]); if (col[3] === 1) break; }
    }
    let r = [[255, 255, 255, 1]]; for (const cs of pile.reverse()) r = cs.flatMap((c) => r.map((f) => sur(c, f))).slice(0, 12); return r;
  };
  const out = [];
  for (const e of (document.querySelector('.h8-fiche, .ficheTel') || document.body).querySelectorAll('*')) {
    if (!e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) || e.closest('[aria-hidden="true"],[disabled]')) continue;
    const champ = e.matches('input,textarea'), t = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim() || (champ && e.placeholder) || ''; if (!t) continue;
    const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.right < 0 || r.left > innerWidth) continue;
    const c = getComputedStyle(e), px = parseFloat(c.fontSize); let o = 1; for (let x = e; x; x = x.parentElement) o *= Number(getComputedStyle(x).opacity);
    const col = rgba(champ && !e.value ? getComputedStyle(e, '::placeholder').color : c.color); if (!col) continue;
    const k = Math.min(...fonds(e).map((f) => ratio(sur([col[0], col[1], col[2], col[3] * o], f), f)));
    if (k < (px >= 24 || (Number(c.fontWeight) >= 700 && px >= 18.66) ? (renforce ? 4.5 : 3) : renforce ? 7 : 4.5)) out.push(`${k.toFixed(1)}:1 « ${t.slice(0, 30)} »`);
  }
  return [...new Set(out)];
};

/** C176 (ECR2) : rien ne dépasse de l'écran, rien n'est coupé, au moins une tâche du jour se voit (rien = tout va bien). Passé à page.evaluate : se suffit à lui-même. */
export const LARGEUR = () => {
  const d = globalThis.document, L = globalThis.innerWidth, H = globalThis.innerHeight, st = globalThis.getComputedStyle, out = [];
  const nom = (e) => (e.className || e.tagName) + ' « ' + e.textContent.trim().slice(0, 25) + ' »';
  if (d.documentElement.scrollWidth - L > 1) out.push('page plus large que l’écran');
  for (const e of d.querySelectorAll('body *')) {
    const b = e.getBoundingClientRect(), c = st(e);
    if (!b.width || b.width <= 1 || !b.height || c.visibility === 'hidden' || ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    if (/hidden|clip/.test(c.overflowX) && e.scrollWidth > e.clientWidth + 1) out.push('coupé ' + nom(e));
    if (b.left < L && b.right > L + 2 && !e.closest('.jt-jour:not(.auj), .h8-col')) out.push('dépasse ' + nom(e));
  }
  const vues = [...d.querySelectorAll('.jt-jour.auj .jt-carte, .h8-col.auj .h8-carte')].filter((e) => { const b = e.getBoundingClientRect(), z = e.parentElement.getBoundingClientRect(); return b.top >= 0 && b.top + 20 < Math.min(H - 60, z.bottom) && b.left >= 0; });
  if (!vues.length) out.push('aucune tâche du jour visible');
  return [...new Set(out)];
};
