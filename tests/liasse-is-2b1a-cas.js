// Lot C2-2b1a : FEC inventés (balances, euros) pour la non-régression de liasseIS et les tests de centimesIS. Montants inventés.
/** @type {Record<string, { num: string, lib: string, ouverture: number, solde: number }[]>} */
export const CAS = {
  benefice: [
    { num: '101300', lib: 'Capital', ouverture: -1000, solde: -1000 },
    { num: '120000', lib: 'Résultat N-1', ouverture: -200, solde: -200 },
    { num: '512000', lib: 'Banque', ouverture: 1200, solde: 1734.5 }, // inventé
    { num: '455000', lib: 'Associé', ouverture: 0, solde: 100 },
    { num: '401000', lib: 'Fournisseur', ouverture: 0, solde: -60 },
    { num: '706000', lib: 'Prestations', ouverture: 0, solde: -900 },
    { num: '613200', lib: 'Loyer', ouverture: 0, solde: 300 },
    { num: '635110', lib: 'CFE', ouverture: 0, solde: 25.5 }, // inventé
  ],
  perte: [
    { num: '101300', lib: 'Capital', ouverture: -500, solde: -500 },
    { num: '512000', lib: 'Banque', ouverture: 500, solde: 330 },
    { num: '444000', lib: 'État IS', ouverture: 0, solde: 20 },
    { num: '622600', lib: 'Honoraires', ouverture: 0, solde: 190.5 }, // inventé
    { num: '768000', lib: 'Intérêts', ouverture: 0, solde: -40.5 }, // inventé
  ],
  nonClasse: [
    { num: '101300', lib: 'Capital', ouverture: -100, solde: -100 },
    { num: '512000', lib: 'Banque', ouverture: 100, solde: 80 },
    { num: '109999', lib: 'Compte de bilan inconnu', ouverture: 0, solde: 10 },
    { num: '649999', lib: 'Compte de charge inconnu', ouverture: 0, solde: 10 },
  ],
};
