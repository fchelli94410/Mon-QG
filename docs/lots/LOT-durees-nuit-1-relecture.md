Verdict : pro

Base : 08bdcc3a8e772bf4c6353b46a21c19ca5dc7243a
Relu : a42270230f9d297801eeb6462a2d687a3ce6d681

Deux relectures par deux agents neufs qui n'ont pas écrit le code. La première (a63617f5ebbb2e52b) a dit « non » : un robot quotidien coupé la veille était mal dit. Corrigé, avec un test. La seconde (a1816103e6b11cb8e), sur le code final : « pro », 0 grave, 0 moyen, 3 faibles.

Restent, dits :
- égalité de minutes entre un passage réussi et un passage coupé pile à son maximum : très rare ;
- un robot de config sans champ « minutes » donnerait « undefined min » : bloqué par le test des limites ;
- pieces.yml : seule la tâche « taux » est suivie.
