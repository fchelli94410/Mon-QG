// Affiche un livrable (texte avec #, -, **, tableaux |) comme une page lisible.
// Tout le texte est échappé : rien de ce qui est écrit ne peut s'exécuter.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function enLigne(t) {
  return esc(t)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w])_(.+?)_(?=[^\w]|$)/g, '$1<em>$2</em>')
    .replace(/\[À COMPLÉTER\]/g, '<mark class="manque">à compléter</mark>');
}

const cellules = (l) => l.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function rendu(texte) {
  const lignes = String(texte || '').replace(/\r/g, '').split('\n');
  const out = [];
  let liste = false;
  const fermerListe = () => { if (liste) { out.push('</ul>'); liste = false; } };

  for (let i = 0; i < lignes.length; i++) {
    const l = lignes[i];
    if (/^```/.test(l)) { // ancien schéma technique : on le saute
      fermerListe();
      while (i + 1 < lignes.length && !/^```/.test(lignes[i + 1])) i++;
      i++;
      continue;
    }
    if (/^\s*\|/.test(l)) { // tableau
      fermerListe();
      const rangs = [];
      while (i < lignes.length && /^\s*\|/.test(lignes[i])) { rangs.push(lignes[i]); i++; }
      i--;
      const [tete, ...reste] = rangs.filter((r) => !/^\s*\|[\s|:-]+\|\s*$/.test(r));
      out.push(`<div class="tableau"><table><thead><tr>${cellules(tete).map((c) => `<th>${enLigne(c)}</th>`).join('')}</tr></thead><tbody>${
        reste.map((r) => `<tr>${cellules(r).map((c) => `<td>${enLigne(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    const h = l.match(/^(#{1,3})\s+(.*)$/);
    if (h) { fermerListe(); out.push(`<h${h[1].length + 1}>${enLigne(h[2])}</h${h[1].length + 1}>`); continue; }
    const p = l.match(/^\s*[-*]\s+(.*)$/);
    if (p) { if (!liste) { out.push('<ul>'); liste = true; } out.push(`<li>${enLigne(p[1])}`); continue; }
    if (/^\s{2,}\S/.test(l) && liste) { out.push(`<br>${enLigne(l.trim())}`); continue; }
    if (!l.trim()) { fermerListe(); continue; }
    fermerListe();
    out.push(`<p>${enLigne(l)}</p>`);
  }
  fermerListe();
  return out.join('\n');
}
