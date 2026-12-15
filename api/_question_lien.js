// D173 (15/12/2026, Franck : « tes questions sont trop vagues ») : la question « ce mail concerne-t-il ce dossier ? » dit de quoi
// parle le mail (qui, quand, début du texte lu dans le mail), pas seulement son objet ni un pourcentage de lien.
/** Coupe sans casser un emoji (caractère entier). @param {string} s @param {number} n */
const coupe = (s, n) => { const c = Array.from(String(s || '').replace(/\s+/g, ' ').trim()); return c.length > n ? c.slice(0, n - 1).join('') + '…' : c.join(''); };

/** @param {any} d doute de relier() : { ligne, score, pourquoi } */
export function resumeLien(d) {
  const l = (d && d.ligne) || {}, mail = String(l.source || '').startsWith('mail'), envoye = l.source === 'mail_envoye';
  const qui = envoye ? '' : String(l.personnes || '').split(',')[0].trim();
  const quand = l.quand ? new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' }).format(new Date(l.quand)) : '';
  const texte = String(l.texte || '').replace(/^Pi[èe]ces jointes : [^\n]*\n?/i, '');
  const tete = [mail ? 'Mail' : 'Élément', envoye ? 'envoyé par toi' : qui && 'de ' + qui, quand && 'du ' + quand].filter(Boolean).join(' ');
  return coupe(`${tete}${texte.trim() ? ' : « ' + coupe(texte, 110) + ' »' : ''}. Oui = je le range dans ce dossier.`, 160);
}
