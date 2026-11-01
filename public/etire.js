// Accélère une voix sans la rendre aiguë (pas d'effet « canard ») : méthode WSOLA.
// On découpe le son en petits morceaux de 40 ms qui se chevauchent, on en saute un peu pour aller plus vite,
// et on choisit à chaque fois le meilleur raccord (à ±10 ms près) pour que la voix reste naturelle.
// Fonctionne au fil de l'eau : push(morceau) renvoie le son accéléré disponible, flush() le reste.
export function etireur(vitesse, sr = 24000) {
  const N = Math.round(sr * 0.04);   // longueur d'un morceau
  const Hs = N >> 1;                 // pas en sortie (chevauchement 50 %)
  const Ha = Hs * vitesse;           // pas en entrée (plus grand = plus rapide)
  const D = Math.round(sr * 0.01);   // marge de recherche du meilleur raccord
  const win = new Float32Array(N);
  for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N);
  let buf = new Float32Array(0);     // son reçu pas encore utilisé
  let base = 0;                      // position (dans le son reçu depuis le début) de buf[0]
  let aPos = 0;                      // où prendre le prochain morceau (position idéale)
  let prev = -1;                     // début du morceau précédent
  let tail = new Float32Array(Hs);   // 2e moitié du morceau précédent, à superposer
  let started = false;

  const best = (t) => {
    if (prev < 0) return t;
    // raccord : le morceau choisi doit ressembler à la suite naturelle du précédent
    const ref = prev + Hs - base;
    let bs = t, bv = -Infinity;
    for (let s = Math.max(base, t - D); s <= t + D; s++) {
      const o = s - base;
      let v = 0;
      for (let i = 0; i < Hs; i += 2) v += buf[o + i] * buf[ref + i];
      if (v > bv) { bv = v; bs = s; }
    }
    return bs;
  };

  function push(f32) {
    const nb = new Float32Array(buf.length + f32.length);
    nb.set(buf); nb.set(f32, buf.length); buf = nb;
    const out = [];
    for (;;) {
      const t = Math.round(aPos);
      if (t + D + N > base + buf.length) break;
      const s = best(t);
      const o = s - base;
      const frame = new Float32Array(Hs);
      for (let i = 0; i < Hs; i++) frame[i] = tail[i] + buf[o + i] * win[i];
      const nt = new Float32Array(Hs);
      for (let i = 0; i < Hs; i++) nt[i] = buf[o + Hs + i] * win[Hs + i];
      tail = nt;
      if (started) out.push(frame); else started = true; // la 1re moitié du 1er morceau n'est qu'un fondu d'entrée
      prev = s;
      aPos += Ha;
      // on oublie le son déjà utilisé
      const keep = Math.min(prev, Math.round(aPos) - D) - base;
      if (keep > 4 * N) { buf = buf.slice(keep); base += keep; }
    }
    return concat(out);
  }

  function flush() {
    // fin du tour : la suite du dernier morceau est rendue telle quelle (raccord sans coupure), à vitesse normale
    const rest = prev >= 0 ? buf.slice(prev + Hs - base) : buf;
    buf = new Float32Array(0); base = 0; aPos = 0; prev = -1; tail = new Float32Array(Hs); started = false;
    return rest;
  }

  return { push, flush, reset: flush };
}

function concat(parts) {
  let n = 0; for (const p of parts) n += p.length;
  const r = new Float32Array(n); let k = 0;
  for (const p of parts) { r.set(p, k); k += p.length; }
  return r;
}
