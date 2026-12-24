// Lot piece-verifiee-2 (24/12/2026) : LA règle « montant de la pièce vérifié », écrite à un seul endroit. Aucun autre fichier ne lit
// montant_verifie ou montant_ocr d'une pièce, ni montant_ocr d'un verdict (tests/compta-lot-piece-verifiee-2.test.js, exceptions écrites).
// Fonctions pures, sans protection contre une pièce absente : c'est à l'appelant de la tester.

/** montant retrouvé sur le texte de la pièce ; seul le vrai strict compte @param {any} p pièce notée */
export const pieceVerifiee = (p) => p.montant_verifie === true;

/** montant lu par OCR seulement (lot 18) : reliée par la banque, jamais vérifiée @param {any} p pièce notée */
export const pieceLueOcr = (p) => !pieceVerifiee(p) && p.montant_ocr === true;

/** toutes les pièces du verdict sont vérifiées ; champ absent = non @param {any} v verdict (compta/preuves/verdicts.js) */
export const verdictVerifie = (v) => v.montant_ocr === false;
