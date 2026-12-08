// Hook UserPromptSubmit (demandé par Franck le 07/12/2026) : un message qui est une question
// reçoit seulement une réponse, sans aucune action.
let brut = '';
process.stdin.on('data', (d) => { brut += d; });
process.stdin.on('end', () => {
  let texte = '';
  try { texte = String(JSON.parse(brut).prompt || ''); } catch { texte = brut; }
  const t = texte.trim().toLowerCase();
  const question = /\?\s*$/.test(t) || /^(est-ce|est ce|comment|pourquoi|quand|qui|quoi|quel|quelle|quels|quelles|combien|où|ou en|c'est quand|on en est)\b/.test(t);
  const ordre = /^(fais|fait|ajoute|corrige|mets|lance|écris|ecris|enregistre|supprime|envoie|continue|reprends|go|vas-y|valide|validé)\b/.test(t);
  if (question && !ordre) {
    process.stdout.write('RÈGLE DE FRANCK : ce message est une QUESTION. Réponds seulement, en 3 lignes au plus, en mots simples. Ne modifie aucun fichier, ne lance aucun agent ni commande qui change quelque chose. Lire pour répondre est permis.');
  }
  process.exit(0);
});
