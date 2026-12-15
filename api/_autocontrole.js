// Autocontrôle de l'outil LMNP (03/12/2026, décision de Franck : « l'outil ne peut pas se tromper »).
// Fonctions PURES (aucun réseau) : elles vérifient que ce que l'écran affiche est cohérent avec lui-même.
// Principe comptable : piste d'audit (chaque « reçu » renvoie à une pièce ou à une décision écrite) et zéro écart non expliqué.
// Une anomalie ici = le résultat de l'écran ne doit pas être cru tant qu'elle n'est pas traitée (alerte rouge).
const ETATS = ['ok', 'manque', 'a_verifier', 'a_venir', 'introuvable', 'a_reverifier']; // a_reverifier (V1, 07/12) : deux valeurs, rouge

export function autocontroleEtat(d) {
  const anomalies = [];
  const note = (code, bien, document, periode, detail) => anomalies.push({ code, bien, document, periode, detail });
  const recompte = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_reverifier: 0, a_classer: 0 };
  const vu = (o, k) => (k === 'a_reverifier' ? (o[k] ?? 0) : o[k]); // clé ajoutée par le moteur seulement s'il y en a
  let nbCases = 0;
  for (const b of d.biens || []) {
    const parBien = { ok: 0, manque: 0, a_verifier: 0, a_venir: 0, introuvable: 0, a_reverifier: 0 };
    for (const doc of b.docs || []) {
      for (const c of doc.cases || []) {
        nbCases++;
        if (!ETATS.includes(c.etat)) { note('etat_inconnu', b.nom, doc.nom, c.periode, `état « ${c.etat} » inconnu`); continue; }
        recompte[c.etat]++; parBien[c.etat]++;
        if (c.etat === 'ok') {
          const pieces = Array.isArray(c.fichiers) ? c.fichiers : [];
          const aPiece = pieces.length > 0 && pieces.every((f) => f && f.nom);
          const pr = c.preuve;
          // preuve par pointage bancaire : au moins une ligne de relevé ce mois-là, et plus aucune ligne « à justifier »
          const aPointage = !!(pr && pr.type === 'pointage' && pr.maj);
          if (aPointage && !(pr.lignes > 0) && !pr.releveSansDebit) note('pointage_sans_ligne', b.nom, doc.nom, c.periode, 'aucune ligne de relevé ce mois-là : relevé absent du pointage');
          else if (aPointage && pr.a_justifier > 0) note('pointage_incoherent', b.nom, doc.nom, c.periode, `case « reçu » alors que ${pr.a_justifier} ligne(s) restent à justifier`);
          else if (!aPiece && !c.decision && !aPointage) note('recu_sans_preuve', b.nom, doc.nom, c.periode, 'case « reçu » sans fichier ni décision écrite ni pointage');
        } else if (Array.isArray(c.fichiers) && c.fichiers.length && c.etat === 'manque' && !(c.generique && c.preuve && c.preuve.type === 'pointage' && c.preuve.a_justifier > 0)) { // COL20 : ticket rangé mais débit à justifier
          note('manque_avec_fichier', b.nom, doc.nom, c.periode, 'case « manque » alors qu\'un fichier est rattaché');
        }
        if (!c.periode) note('case_sans_periode', b.nom, doc.nom, c.periode, 'période absente');
      }
    }
    recompte.a_classer += (b.aClasser || []).length;
    for (const k of Object.keys(parBien)) {
      if (b.compte && vu(b.compte, k) !== parBien[k]) note('compteur_bien_faux', b.nom, '', '', `${k} : affiché ${b.compte[k]}, recompté ${parBien[k]}`);
    }
  }
  for (const k of Object.keys(recompte)) {
    if (d.total && vu(d.total, k) !== recompte[k]) note('total_faux', '', '', '', `${k} : total affiché ${d.total[k]}, recompté ${recompte[k]}`);
  }
  if ((d.erreursLecture || []).length) note('lecture_incomplete', '', '', '', d.erreursLecture.join(' | '));
  if (d.verifPartout && d.verifPartout.erreur) note('index_partout_indisponible', '', '', '', d.verifPartout.erreur);
  // 04/12 (audit) : mails envoyés illisibles → les « pas encore demandé » ne sont pas sûrs
  if (d.verifDemandes && d.verifDemandes.erreur) note('demandes_illisibles', '', '', '', d.verifDemandes.erreur);
  if (d.verifNotes && d.verifNotes.erreur) note('notes_illisibles', '', '', '', 'chiffres déjà notés non lus : ' + d.verifNotes.erreur); // audit 9
  return { ok: anomalies.length === 0, cases_controlees: nbCases, anomalies };
}

// FCI, Chelsy Invest, comptes perso (03/12) : même moteur de cases que le LMNP, donc même autocontrôle (groupes = « biens »).
export function autocontroleGestion(d) {
  const adapte = { biens: (d.groupes || []).map((g) => ({ nom: g.nom, docs: g.docs, compte: g.compte, aClasser: g.aClasser })), total: d.total, erreursLecture: d.erreursLecture, verifPartout: d.verifPartout, verifDemandes: d.verifDemandes, verifNotes: d.verifNotes };
  return autocontroleEtat(adapte);
}

// Calculs : tout est en centimes entiers ; la somme des lignes doit retomber exactement sur le total (écart toléré : zéro).
export function sommeExacte(lignesCentimes, totalCentimes, libelle) {
  const bad = lignesCentimes.some((x) => !Number.isInteger(x));
  if (bad) return { code: 'centimes_non_entiers', detail: libelle };
  const s = lignesCentimes.reduce((a, b) => a + b, 0);
  return s === totalCentimes ? null : { code: 'ecart_somme', detail: `${libelle} : lignes ${s} ≠ total ${totalCentimes} (écart ${s - totalCentimes} centimes)` };
}

// « Les chiffres » : invariants du calcul (tout en centimes entiers, tolérance zéro).
export function autocontroleChiffres(ch) {
  const anomalies = [];
  const add = (a) => { if (a) anomalies.push(a); };
  const entier = (v) => Number.isInteger(v);
  const t = ch.total || {};
  for (const k of ['recettes', 'charges', 'avantAmort', 'amort']) if (!entier(t[k])) add({ code: 'centimes_non_entiers', detail: `total.${k} = ${t[k]}` });
  const lignes = ch.parLigne || {};
  add(sommeExacte([lignes[242] || 0, lignes[244] || 0, lignes[294] || 0], t.charges, 'charges déductibles ↔ lignes 242 + 244 + 294 de la liasse'));
  add(sommeExacte(Object.values(ch.dotationsParCategorie || {}), t.amort, 'dotations par catégorie ↔ amortissements totaux'));
  add(sommeExacte([t.recettes, -t.charges], t.avantAmort, 'recettes − charges ↔ résultat avant amortissement'));
  for (const b of ch.biens || []) {
    add(sommeExacte((b.parCategorie || []).map((x) => x.montant), b.charges, `${b.nom} : charges par catégorie ↔ charges du bien`));
    const mois = (b.parMois || []).reduce((s, x) => s + x, 0) + (b.aDetailler || []).reduce((s, x) => s + x.montant, 0) + (b.clotureRecettes || 0); // D234 : écritures de fin d'année (418, 487), sans mois d'encaissement
    add(sommeExacte([mois], b.recettes, `${b.nom} : recettes par mois (+ à détailler) ↔ recettes du bien`));
  }
  add(sommeExacte((ch.biens || []).map((b) => b.recettes), t.recettes, 'recettes des biens ↔ recettes totales'));
  add(sommeExacte((ch.biens || []).map((b) => b.charges), t.charges, 'charges des biens ↔ charges totales'));
  add(sommeExacte((ch.biens || []).map((b) => b.amort), t.amort, 'amortissements des biens ↔ amortissements totaux'));
  for (const e of ch.erreurs || []) anomalies.push({ code: 'ligne_registre_illisible', detail: e });
  return { ok: anomalies.length === 0, anomalies };
}
