// Lot 74a-archive (étape 74) : nom d'une copie de sécurité = « archive-<empreinte SHA-256>.<extension> ». Une copie se reconnaît à
// son nom seul, même déplacée : elle est écartée de l'index OneDrive, des recherches et des dossiers des biens (jamais une 2e pièce).
// Même motif dans pc/scans-vers-qg.py. Fichier Office (lot 74b) : extension « bin », car SharePoint peut réécrire ses propriétés à la
// copie et changer son empreinte ; son vrai nom reste dans la fiche du document.
const COPIE = /^archive-([0-9a-f]{64})\.[a-z0-9]{1,5}$/i;
const OFFICE = /^(doc|xls|ppt)[a-z]?$/;

/** @param {any} nom @returns {boolean} */
export const estCopieArchive = (nom) => COPIE.test(String(nom || ''));

/** empreinte écrite dans le nom d'une copie, ou null @param {any} nom @returns {string | null} */
export const empreinteDuNom = (nom) => { const m = COPIE.exec(String(nom || '')); return m ? m[1].toLowerCase() : null; };

/** @param {string} sha @param {any} nom nom de l'original (extension seulement) */
export const nomArchive = (sha, nom) => {
  const ext = ((/\.([a-z0-9]{1,5})$/i.exec(String(nom || '')) || ['', 'bin'])[1]).toLowerCase();
  return `archive-${sha}.${OFFICE.test(ext) ? 'bin' : ext}`;
};
