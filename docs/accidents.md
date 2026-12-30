# Accidents de circulation — premier lot (#37)

Les chocs effectivement ressentis par la moto ont maintenant deux niveaux selon la composante de vitesse propre perdue au contact (le solveur actuel ne mesure pas encore la masse et la vitesse relative de l'autre véhicule). Un contact inférieur à 2,5 m/s, une récupération automatique ou une simple poussée subie à l'arrêt n'engage pas de frais.

- Mineur : secousse, perte de confort limitée (maximum 7 points), aucun frais ; réponse avec un délai de 1,5 s empêchant le cumul en restant contre le même obstacle.
- Fort (à partir de 6,7 m/s, environ 24 km/h de vitesse normale perdue) : arrêt de sécurité de 2,5 s, message FR/EN et perte de confort de 11–20 points. Le joueur doit relâcher l'accélération avant de repartir ; il peut reculer, la récupération n'est pas bloquée.
- Réparation virtuelle de 150 ou 250 F en fonction de l'intensité, plafonnée à 600 F par journée. Montant communiqué au joueur, affiché dans le HUD et déduit une seule fois du bilan. Le modèle de sauvegarde de la tournée accepte les anciennes sauvegardes et conserve le montant, l'arrêt et le délai anti-cumul. Le mode classique reste sans reprise de journée en cours, comme avant.
- Pas de dégâts corporels illustrés, pas de récompense pour les accidents. Premier lot : pas encore de déformation des véhicules, de son dédié ni d'accident entre PNJ.

Vérifications : 58 tests unitaires (dont 2 scénarios dédiés à la sévérité, l'arrêt, le plafond et la sauvegarde), lint, typecheck, export statique. Chrome sur le PC, tests ciblés sur un segment réel avec sauvegarde initialisée et trafic figé pour isoler les contacts. À 40 km/h au HUD, choc contre taxi : 250 F, arrêt de 2,5 s, confort 81 %, accélérateur maintenu sans double débit, rechargement puis recul. Contact à 16 km/h via joystick tactile émulé : 96 % confort, aucun frais, aucune immobilisation. Le passage complet de la tournée avec ce lot et l'application sur téléphone physique restent à revalider. 
