// Autocontrôle de l'outil LMNP (03/12/2026, décision de Franck : « l'outil ne peut pas se tromper »).
// Fonctions PURES (aucun réseau) : elles vérifient que ce que l'écran affiche est cohérent avec lui-même.
// Principe comptable : piste d'audit (chaque « reçu » renvoie à une pièce ou à une décision écrite) et zéro écart non expliqué.
// Une anomalie ici = le résultat de l'écran ne doit pas être cru tant qu'elle n'est pas traitée (alerte rouge).
const ETATS = ['ok', 'manque', 'a_verifier', 'a_venir', 'introuvable'];

export function autocontroleEtat(d) {
  const anomalies = [];
  const note = (code, bien, document, periode, detail) => anomalies.push({ code, bien, document, periode, detail });
  const recompte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_classer: 0 };
  let nbCases = 0;
  for (const b of d.biens || []) {
    const parBien = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0 };
    for (const doc of b.docs || []) {
      for (const c of doc.cases || []) {
        nbCases++;
        if (!ETATS.includes(c.etat)) { note('etat_inconnu', b.nom, doc.nom, c.periode, `état « ${c.etat} » inconnu`); continue; }
        recompte[c.etat]++; parBien[c.etat]++;
        if (c.etat === 'ok') {
          const pieces = Array.isArray(c.fichiers) ? c.fichiers : [];
          const aPiece = pieces.length > 0 && pieces.every((f) => f && f.nom);
          if (!aPiece && !c.decision) note('recu_sans_preuve', b.nom, doc.nom, c.periode, 'case « reçu » sans fichier ni décision écrite');
        } else if (Array.isArray(c.fichiers) && c.fichiers.length && c.etat === 'manque') {
          note('manque_avec_fichier', b.nom, doc.nom, c.periode, 'case « manque » alors qu\'un fichier est rattaché');
        }
        if (!c.periode) note('case_sans_periode', b.nom, doc.nom, c.periode, 'période absente');
      }
    }
    recompte.a_classer += (b.aClasser || []).length;
    for (const k of Object.keys(parBien)) {
      if (b.compte && b.compte[k] !== parBien[k]) note('compteur_bien_faux', b.nom, '', '', `${k} : affiché ${b.compte[k]}, recompté ${parBien[k]}`);
    }
  }
  for (const k of Object.keys(recompte)) {
    if (d.total && d.total[k] !== recompte[k]) note('total_faux', '', '', '', `${k} : total affiché ${d.total[k]}, recompté ${recompte[k]}`);
  }
  if ((d.erreursLecture || []).length) note('lecture_incomplete', '', '', '', d.erreursLecture.join(' | '));
  if (d.verifPartout && d.verifPartout.erreur) note('index_partout_indisponible', '', '', '', d.verifPartout.erreur);
  return { ok: anomalies.length === 0, cases_controlees: nbCases, anomalies };
}

// Calculs : tout est en centimes entiers ; la somme des lignes doit retomber exactement sur le total (écart toléré : zéro).
export function sommeExacte(lignesCentimes, totalCentimes, libelle) {
  const bad = lignesCentimes.some((x) => !Number.isInteger(x));
  if (bad) return { code: 'centimes_non_entiers', detail: libelle };
  const s = lignesCentimes.reduce((a, b) => a + b, 0);
  return s === totalCentimes ? null : { code: 'ecart_somme', detail: `${libelle} : lignes ${s} ≠ total ${totalCentimes} (écart ${s - totalCentimes} centimes)` };
}
