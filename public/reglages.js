// Fichier écrit par scripts/reglages-client.mjs depuis config/ : ne pas modifier à la main (T13).
window.QG_REGLAGES = {
 "prenom": "Franck",
 "nomComplet": "Franck Chelli",
 "societes": [
  {
   "id": "fci",
   "nom": "FCI",
   "court": "FCI",
   "principale": true,
   "gerant": true,
   "dossier": "21.FCI",
   "ecran": {
    "loyerToutLAnnee": false,
    "caseLoyer": "reprend",
    "lienFraisKm": "https://altedisio-my.sharepoint.com/personal/fchelli_altedis_com/_layouts/15/Doc.aspx?sourcedoc=%7B7185398B-2882-44A7-AA73-5D40F0CD5F63%7D&file=Outil%20calcul%20frais%20km%20-%20FCI.xlsx&action=default&mobileredirect=true",
    "note": "Aucune facture de mission trouvée pour <an>, et pas de salaire pour toi. FCI paie surtout tes cotisations et le bureau."
   },
   "carte": {
    "role": "Conseil, participations, gérant",
    "ico": "societe",
    "couleur": "#7C3AED",
    "ordre": 2
   }
  },
  {
   "id": "chelsy",
   "nom": "Chelsy Invest",
   "court": "Chelsy",
   "principale": false,
   "gerant": false,
   "dossier": "22.Chelsy Invest",
   "ecran": {
    "loyerToutLAnnee": true,
    "caseLoyer": "continue",
    "note": "Les parts des SCI comptées en <an> sont celles de <anClos> (<partsSCI>)."
   },
   "carte": {
    "role": "Holding : parts de SCI, dépôt à terme",
    "ico": "holding",
    "couleur": "#0F766E",
    "ordre": 1
   }
  }
 ]
};
