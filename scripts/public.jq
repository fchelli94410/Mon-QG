# Ce qu'un robot a le droit d'écrire dans un journal public de GitHub (22/12, lot journaux-filtre-2 : 167 journaux montraient des
# noms de fichiers, des montants et des mails). Règle : un robot nomme chaque champ qu'il montre et le passe par une de ces fonctions ;
# un champ nouveau n'est donc jamais montré tout seul. Lancé par scripts/public.sh et scripts/lire-qg.sh.

# Phrase fixe à la place d'un message d'erreur : toujours dans cet ordre, jamais le texte autour. Pas de message = rien. Ses propres
# phrases sont reconnues (lire-qg.sh l'applique une première fois) ; le code HTTP qu'écrit lire-qg.sh en tête est redit, chiffres seulement.
def raison:
  if . == null or . == "" or . == [] then ""
  else tostring as $m | ($m | ascii_downcase) as $t
  | ([$m | capture("\\A(réponse de Mon QG refusée ou illisible|jeton GitHub refusé ou illisible) \\(HTTP (?<c>[0-9]{1,3})(, coupé)?\\)") | "HTTP \(.c) : "] | first // "")
  + if ($t | test("\\b(25006|53100)\\b|la base refuse d'écrire|read-only|lecture seule|disque plein|disk full")) then "la base refuse d'écrire"
    elif ($t | test("\\b402\\b|quota")) then "quota dépassé"
    elif ($t | test("timeout|timed out|délai|abort|trop lent")) then "trop lent"
    elif ($t | test("indisponible|\\b503\\b")) then "service indisponible"
    else "cause non affichée ici" end
  end;

# Année, année-mois, jour, ou jour et heure : la chaîne entière, rien après.
def date: type == "string" and test("\\A20[0-9]{2}(-[0-9]{2}(-[0-9]{2}(T[0-9]{2}:[0-9]{2}(:[0-9]{2}([.][0-9]{1,6})?)?(Z|[+]00:00)?)?)?)?\\z");

# Une valeur : nombre, oui/non, vide et date telles quelles ; liste ou objet = son nombre d'éléments ; tout autre texte est caché.
def sur:
  if type == "number" or type == "boolean" or type == "null" or date then .
  elif type == "array" or type == "object" then length
  else "texte privé" end;

# Un objet dont on montre seulement les clés nommées, chacune passée par « sur ».
def compteurs($cles):
  if type == "object" then . as $o | reduce $cles[] as $c ({}; if $o | has($c) then .[$c] = ($o[$c] | sur) else . end)
  else sur end;

# Place de la base et de ses disques (api/_taille_base.js), sans le nom des disques.
def place:
  if type != "object" then sur
  else compteurs(["ok", "mo", "limite_mo", "alerte", "lecture_seule"])
    + {disques: (.disque | if type == "array" then map(compteurs(["libre_mo", "total_mo"])) else sur end)}
    + (if .erreur then {erreur: (.erreur | raison)} else {} end)
  end;

# Contrôle de bout en bout (api/_garde.js, controle) : nom d'étape seulement s'il est dans cette liste, sinon son rang.
def etape($rang):
  if type == "string" and (test("\\A(écran (jour|programme|projets|idees|metriques)|schéma de la base|OneDrive|base commune|calculs perso|partie [0-9]{1,2})\\z"))
  then . else "étape \($rang)" end;
def controles:
  if type == "object" and (.controles | type) == "array" then
    .controles | to_entries[] | .key as $i | .value | if type == "object" then
      "\(.nom | etape($i + 1)) : \(if .ok == true and (.ms | type) == "number" and .ms > 45000 then "RATÉ trop lent" elif .ok == true then "ok" else "RATÉ " + (.erreur | raison) end) (\(.ms | sur) ms)" else "étape \($i + 1) : illisible" end
  else "réponse illisible" end;
def ratees: # pourquoi le contrôle est raté : nombre d'étapes, sinon la phrase fixe de l'appel raté
  if type != "object" then "réponse illisible"
  elif (.rates | type) == "array" and (.rates | length) > 0 then "\(.rates | length) étape(s) ratée(s)"
  else (.erreur // .message | raison) | if . == "" then "liste des contrôles absente ou vide" else . end end;
def lentes: # plus de 20 s (TEMPS_REEL_MS) ; plus de 45 s (LIMITE_ETAPE_MS) : ratée, dit au-dessus
  if type == "object" and (.controles | type) == "array" then
    .controles | to_entries[] | .key as $i | .value | select(type == "object" and .ok == true and (.ms | type) == "number" and .ms > 20000 and .ms <= 45000)
    | "::warning::\(.nom | etape($i + 1)) : lent (\(.ms / 1000 | round) s)"
  else empty end;

# Raisons comptées par motif (lot journaux-pieces-1) : le motif vient du DÉBUT écrit par nos programmes, jamais du texte libre qui suit ;
# ce texte n'est montré que par la phrase fixe de « raison ». Autre chose qu'une liste ou qu'un texte = « autre ».
def compter(f): if . == null then {} else (if type == "array" then . else [null] end) | reduce (.[] | f) as $m ({}; .[$m] += 1) end;
def reste($debut): ([match("\\A" + $debut).length] | first) as $n | if $n then .[$n:] else null end;
def cause($motif): (raison) as $r | if $r == "" then $motif else "\($motif) : \($r)" end;

# Conservation (api/_conservation.js, verifierPieces).
def motif_empreintes:
  if type != "string" then "autre"
  elif test("\\A[0-9]+ pièce\\(s\\) altérée\\(s\\)") then "altérée"
  elif test("\\A[0-9]+ pièce\\(s\\) disparue\\(s\\)") then "disparue"
  elif test("\\A0 vérifiée") then "0 vérifiée"
  else "autre" end;

# Fiches retirées (api/_pieces_taux.js, retirerFichesSupprimees).
def motif_retrait:
  (if type == "object" then .raison else . end) | if type != "string" then "autre"
  elif startswith("fichier encore dans OneDrive") then "fichier encore dans OneDrive"
  elif startswith("fiche non effacée") then "fiche non effacée"
  elif startswith("aucune fiche") then "aucune fiche"
  elif startswith("erreur : ") then (reste("erreur : ") | cause("erreur"))
  else "autre" end;
def erreur_retrait: if type == "string" and startswith("donner 1 à 10 identifiants") then "donner 1 à 10 identifiants" else raison end;

# Export du mois (api/_export_mensuel.js ; relireExport de api/_conservation.js ; verifierPDF de api/_export_pdf.js).
def est_pdf: test("\\A(en-tête %PDF absent|fin %%EOF absente|table des objets |objet [0-9]+ pas à sa place|pages : )");
def motif_export:
  if type != "string" then "autre" else . as $m
  | (reste("base des pièces non lue \\(")) as $base | (reste("décisions [^ (]+ non lues \\(")) as $dec | (reste("FEC [0-9]{4} [^ (]+ : non lu \\(")) as $fec
  | (reste("dossier OneDrive non relu \\(")) as $dos | (reste("[^:\\n(]+[.](csv|pdf|txt) : ")) as $fic
  | if startswith("arrêté à 40 s") then "arrêté à 40 s"
    elif $base then ($base | cause("base des pièces non lue"))
    elif $dec then ([capture("\\Adécisions (?<s>(gestion-[a-z][a-z0-9]{1,11}|lmnp)-20[0-9]{2}) ") | " " + .s] | first // "") as $s | ($dec | cause("décisions\($s) non lues"))
    elif test("\\AFEC [0-9]{4} [^ (]+ : (non lu|refusé) \\(") then
      ([capture("\\AFEC (?<s>20[0-9]{2} [a-z][a-z0-9]{1,11}) ") | " " + .s] | first // "") as $s | if $fec then ($fec | cause("FEC\($s) non lu")) else "FEC\($s) refusé" end
    elif $dos then ($dos | cause("relecture OneDrive"))
    elif startswith("PDF : ") then "PDF"
    elif $fic then $fic
      | if startswith("absent du dossier après dépôt") or test("\\A[0-9]+ octets dans OneDrive") then "relecture OneDrive"
        elif startswith("déjà là, ") then (reste("déjà là, [^(]*\\(") | cause("relecture OneDrive"))
        elif . == "absent" or test("\\A([0-9]+ lignes relues |montant ou sens illisible |totaux relus |débit [0-9.,-]+ ≠ )") then "relecture CSV"
        elif est_pdf then "PDF"
        else cause("dépôt") end
    else "autre" end
  end;
