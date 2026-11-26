// Garde-fou « messages courts » : si la dernière réponse de Claude dépasse 10 lignes ou 120 mots,
// Claude doit la refaire en court. Une seule fois par réponse (pas de boucle).
let entree = '';
process.stdin.on('data', (d) => (entree += d));
process.stdin.on('end', () => {
  let j = {};
  try { j = JSON.parse(entree || '{}'); } catch { process.exit(0); }
  if (j.stop_hook_active) process.exit(0);
  const texte = String(j.last_assistant_message || '');
  const lignes = texte.split('\n').filter((l) => l.trim()).length;
  const mots = texte.split(/\s+/).filter(Boolean).length;
  if (lignes <= 10 && mots <= 120) process.exit(0);
  console.log(JSON.stringify({
    decision: 'block',
    reason: `Réponse trop longue (${lignes} lignes, ${mots} mots). Franck ne la lit pas. Refais-la en 3 lignes maximum, mots simples, la réponse dès la première ligne, sans redire sa demande.`,
  }));
});
