# Traduction temps réel

Sous-titrage en direct d'un majlis ou d'un séminaire : la parole de l'orateur est traduite en français et affichée sur le prompteur.

## Langage

**Séance** :
Tout ce qui se passe entre « Démarrer » et « Arrêter ». Une séance traverse plusieurs sessions sans que le public voie de coupure.
_Éviter_ : traduction (au sens de la période), connexion

**Moteur** :
Le modèle qui traduit (OpenAI Translate, OpenAI Realtime 2.1, Gemini Live).
_Éviter_ : fournisseur, provider

**Session** :
Une connexion ouverte avec un moteur. Une session a une durée limitée ; la séance en ouvre de nouvelles au besoin.
_Éviter_ : appel, call

**Renouvellement** :
Remplacement d'une session par une nouvelle, ouverte avant la fermeture de l'ancienne, qui termine ses phrases en cours. Sert aussi à appliquer des réglages modifiés.
_Éviter_ : rotation

**Reconnexion** :
Ouverture d'une nouvelle session après la perte inattendue de la précédente, avec une coupure.

**Segment** :
Une phrase traduite, d'abord en cours (affichée mot à mot) puis finalisée.
_Éviter_ : sous-titre, ligne

**Coupe forcée** :
Fin de segment provoquée par l'application et non par le moteur : au bout de la durée max de parole continue, ou par le bouton « Couper » (qui coupe le son un instant).
_Éviter_ : commit, flush

**Défilement** :
Le mouvement du texte sur le prompteur, de bas en haut. Il s'arrête quand il ne reste que deux phrases lisibles et accélère (rattrapage) quand la dernière phrase est encore sous l'écran.
_Éviter_ : scroll

**Instructions** :
Le texte qui décrit au moteur le contexte du majlis et la façon de traduire. Par défaut selon la langue parlée, ou personnalisées.
_Éviter_ : prompt
