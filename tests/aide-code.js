// Aide partagée des tests (lot 1a, 07/12/2026) : lecteur de code qui retire les commentaires hors chaînes.
// Déplacé tel quel de tests/independance.test.js (IND1) pour servir aussi à tests/interdits.test.js (SEC1, SEC2).
// Rend, pour chaque ligne d’un fichier, sa partie « code » : JS (guillemets, gabarits `…${}…`, expressions régulières,
// blocs), HTML et SVG (<!-- --> et <script>), CSS, YAML, shell, Python (#), .bat (rem, ::), JSON gardé tel quel.

// ——— Lecteur : rend, pour chaque ligne, sa partie « code » (commentaires retirés, textes et gabarits gardés).
const AVANT_REGEX = /[(,=:[!&|?{};+\-*%<>~^]$|(?:^|[^\w$])(?:return|typeof|case|in|of|delete|void|throw|new|else|do)$/;
function lecteurJs() {
  const etat = { bloc: false, pile: [], tpl: false };
  return (l) => {
    let out = '';
    let i = 0;
    const n = l.length;
    while (i < n) {
      const c = l[i];
      const d = l[i + 1];
      if (etat.bloc) { if (c === '*' && d === '/') { etat.bloc = false; i += 2; out += ' '; } else i++; continue; }
      if (etat.tpl) {
        if (c === '\\') { out += c + (d ?? ''); i += 2; continue; }
        if (c === '`') { etat.tpl = false; out += c; i++; continue; }
        if (c === '$' && d === '{') { etat.tpl = false; etat.pile.push(0); out += '${'; i += 2; continue; }
        out += c; i++; continue;
      }
      if (c === '/' && d === '/') break;
      if (c === '/' && d === '*') { etat.bloc = true; i += 2; continue; }
      if (c === '"' || c === "'") {
        let j = i + 1;
        while (j < n && l[j] !== c) j += l[j] === '\\' ? 2 : 1;
        out += l.slice(i, j + 1); i = j + 1; continue;
      }
      if (c === '`') { etat.tpl = true; out += c; i++; continue; }
      if (c === '/' && AVANT_REGEX.test(out.trimEnd() || '(')) {
        let j = i + 1; let classe = false;
        while (j < n && (classe || l[j] !== '/')) { if (l[j] === '\\') j++; else if (l[j] === '[') classe = true; else if (l[j] === ']') classe = false; j++; }
        out += l.slice(i, j + 1); i = j + 1; continue;
      }
      if (etat.pile.length && c === '{') etat.pile[etat.pile.length - 1]++;
      if (etat.pile.length && c === '}') {
        if (etat.pile[etat.pile.length - 1] === 0) { etat.pile.pop(); etat.tpl = true; out += c; i++; continue; }
        etat.pile[etat.pile.length - 1]--;
      }
      out += c; i++;
    }
    return out;
  };
}
function sansDiese(l) { // # hors guillemets, en début de ligne ou après une espace (YAML, shell, Python)
  let q = '';
  for (let i = 0; i < l.length; i++) {
    const c = l[i];
    if (q) { if (c === '\\' && q === '"') i++; else if (c === q) q = ''; continue; }
    if (c === '"' || c === "'") q = c;
    else if (c === '#' && (i === 0 || /\s/.test(l[i - 1]))) return l.slice(0, i);
  }
  return l;
}
export function lignesDeCode(chemin, texte) {
  const lignes = texte.split(/\r?\n/);
  if (/\.(json|webmanifest)$/.test(chemin)) return lignes;
  if (/\.(ya?ml|sh|py)$/.test(chemin)) return lignes.map(sansDiese);
  if (/\.bat$/i.test(chemin)) return lignes.map((l) => (/^\s*(rem\b|::)/i.test(l) ? '' : l));
  if (/\.css$/.test(chemin)) {
    let bloc = false;
    return lignes.map((l) => l.split(/(\/\*|\*\/)/).filter((x) => {
      if (x === '/*') { bloc = true; return false; }
      if (x === '*/') { bloc = false; return false; }
      return !bloc;
    }).join(' '));
  }
  if (/\.(html|svg)$/.test(chemin)) {
    const js = lecteurJs();
    let comm = false; let script = false;
    return lignes.map((l) => {
      let out = ''; let reste = l;
      while (reste) {
        if (comm) { const k = reste.indexOf('-->'); if (k < 0) { reste = ''; break; } comm = false; reste = reste.slice(k + 3); continue; }
        if (script) {
          const k = reste.search(/<\/script>/i);
          out += js(k < 0 ? reste : reste.slice(0, k));
          if (k < 0) break;
          script = false; out += '</script>'; reste = reste.slice(k + 9); continue;
        }
        const kc = reste.indexOf('<!--'); const ks = reste.search(/<script\b[^>]*>/i);
        if (kc < 0 && ks < 0) { out += reste; break; }
        if (kc >= 0 && (ks < 0 || kc < ks)) { out += reste.slice(0, kc); comm = true; reste = reste.slice(kc + 4); continue; }
        const fin = reste.indexOf('>', ks) + 1;
        out += reste.slice(0, fin); script = true; reste = reste.slice(fin);
      }
      return out;
    });
  }
  const js = lecteurJs();
  return lignes.map(js);
}
