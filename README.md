# RADAR-M — Détection et pistage de missiles

Simulateur pédagogique d'un radar de surveillance : un écran PPI (Plan Position
Indicator) balaie 360°, détecte des missiles qui convergent vers une zone
protégée, confirme leurs pistes et affiche le bilan de liaison.

Un second module asservit la vitesse de l'antenne (moteur à courant continu,
correcteur PID) et montre l'effet d'un mauvais réglage sur les mesures du radar.

Application 100 % statique — React 18 + TypeScript + Vite + Tailwind, écran
dessiné en `<canvas>`. Tous les calculs tournent dans le navigateur.

![Écran radar](docs/radar.png)

## Fonctionnalités

- **Écran PPI** : anneaux de portée, gisements, rémanence du faisceau, bruit de
  réception, échos et traînées des pistes, zone protégée.
- **Détection réaliste** : une cible n'apparaît que si le faisceau la traverse et
  si son SNR dépasse le seuil ; la probabilité de détection dépend du SNR.
- **Pistes** : détectée au premier écho, confirmée au deuxième, perdue après
  plusieurs tours sans écho. Dossier de poursuite : distance, azimut, vitesse,
  SER, SNR, altitude, temps d'impact estimé.
- **Réglages** : portée, gain d'affichage, seuil de détection, puissance
  d'émission, brouillage, vitesse de balayage, menaces automatiques.
- **Scénarios** : nouvelle attaque (trois missiles), ajout d'un missile, pause,
  remise à zéro, journal horodaté des événements.
- **Analyse** : portée de détection selon la SER, probabilité de détection selon
  le SNR, bilan de liaison et équation radar.
- **Asservissement** : boucle de vitesse du moteur d'antenne (MCC) d'après le
  fascicule de TP, correcteur PID filtré, diagrammes de Bode et lecture des
  trois caractéristiques — précision, stabilité, rapidité.
- **Diagnostic croisé** : le défaut d'asservissement fausse les coordonnées, la
  distance et le délai de détection affichés par le radar.
- **Tutoriel** intégré (5 étapes) et thème clair / sombre.

| Pistes | Analyse |
| --- | --- |
| ![Pistes](docs/pistes.png) | ![Analyse](docs/analyse.png) |

## Démarrage

Prérequis : Node.js 20 ou plus récent.

```bash
npm ci           # installe depuis le lockfile
npm run dev      # http://localhost:3000
npm run build    # typecheck + build statique dans dist/
npm run preview  # sert le build
npm test         # tests du modèle radar (Vitest)
```

## Le modèle radar

Le rapport signal / bruit suit l'équation radar simplifiée :

```
SNR(R) = 10·log₁₀( K · P · σ / (R⁴ · J) )
```

avec `K = 2,05 × 10⁹` (regroupe puissance crête, gain d'antenne, longueur
d'onde et pertes), `P` la puissance relative réglée, `σ` la SER de la cible (m²),
`R` la distance (km) et `J` le facteur de brouillage. Le SNR décroît en `1/R⁴` :
doubler la distance coûte 12 dB.

- **Portée de détection** : distance où `SNR(R) = seuil`.
- **Probabilité de détection** : sigmoïde centrée sur `seuil + 2 dB`, évaluée à
  chaque passage du faisceau.
- **Balayage** : l'antenne tourne à `tr/min` ; le faisceau n'illumine chaque
  azimut qu'une fois par tour.
- **Pistes** : 1 écho = détectée, 2 échos = confirmée, silence de 2,6 tours =
  perdue. Alerte automatique quand une piste confirmée passe sous 20 km.

Les menaces (missile balistique, hypersonique, de croisière, drone-kamikaze) ont
leur propre SER, vitesse et altitude ; leur trajectoire vise le centre de la zone
protégée.

## Asservissement de vitesse de l'antenne (d'après le fascicule TP)

L'onglet **Asservissement** transpose le TP « Automatique continue » (maquette
SYNUM 2) au moteur d'antenne : la consigne de vitesse Nc (tr/min) est comparée à
la mesure Nm, le correcteur PID élabore Sr, l'interface de puissance alimente le
moteur à courant continu, et charge + réducteur entraînent l'antenne.

Modèle de connaissance et correcteur :

```
R = 7,73 Ω · L = 0,83 mH · km = 43,8 mN·m/A · J = 3,5·10⁻⁴ kg·m²
f = 1,6·10⁻³ N·m·s/rad · r = 20 · τe = L/R = 0,11 ms (prise en compte)
τm = J/f = 0,22 s · τ = RJ/(Rf + km²) = 0,19 s · K = 586 tr/min par volt
G(s) = K/[(1 + τe s)(1 + τs)]   plante du 2e ordre
C(s) = K1·K2 [1 + 1/(Ti s) + Td s/(1 + Td s/a)]     K2 = 0,005 V/tr/min
```

![Asservissement](docs/asservissement.png)

- **Réglage de la maquette** : K1 = 2,000 · Ti = 0,090 s · Td = 0,400 s · a = 4 ·
  consigne 500 tr/min, avec les préréglages P seul, PI, PD, PID et « Instable ». Le
  P et le PD laissent l'erreur statique (classe 0) ; le PI et le PID l'annulent
  (classe 1).
- **Ordre et classe** : la MCC a deux pôles, `τe = 0,11 ms` et `τ = 0,19 s`. τ est
  1 760 fois plus grande, le pôle électrique est à 9 300 rad/s, très au-dessus de
  `ωc ≈ 154 rad/s` : sa phase ne pèse que 1° à ωc, donc le système se lit comme un
  premier ordre `K/(1 + τs)`. L'onglet **Analyse** affiche l'ordre, la classe et ces
  valeurs à chaque réglage.
- **Plante du 2e ordre** : l'inductance d'induit n'est plus négligée. Le pôle
  électrique `τe = L/R = 0,11 ms` ajoute du retard en haute fréquence : la marge
  de phase perd 1° au réglage nominal, puis 5° vers K1 = 12. La marge devient
  négative dès K1 ≈ 10, contre 12 pour le modèle du 1er ordre du TP1 : la machine
  réelle décroche un peu plus tôt.
- **Boucle ouverte** : diagrammes de Bode en gain et en phase de `L(s)`, pulsation
  de coupure `ωc` et marges. La boucle numérique (500 Hz, retard pur de 2 ms) est
  incluse : c'est ce retard qui fait perdre la marge de phase quand K1 monte,
  puis qui rend la boucle instable (marge négative au-delà de K1 ≈ 10).
- **Réponse temporelle** : échelon de consigne (précision) ou rampe à
  5 000 tr/min/s (erreur de traînage), avec temps de réponse à 5 %.
- **Mesure réelle** : la vitesse est lue sur un codeur 4096 points/tour,
  échantillonné à 100 Hz et bruité (escalier et bruit visibles), et comparée au
  modèle continu. La loi de commande reste celle du TP.
- **Précision** : erreur statique ε∞ et erreur de traînage. P seul ne peut pas
  annuler l'écart : la plante est de type 0, donc `ε∞ = 100/(1 + K1·K2·K)`, soit
  14,6 % à K1 = 2. Pour 1 % il faudrait K1 ≈ 34, un gain qui amplifierait le bruit
  du codeur ; l'action intégrale, de gain infini à ω = 0, annule l'écart.
- **Stabilité** : marge de phase, marge de gain, dépassement D et amortissement m.
- **Rapidité** : temps de montée 10–90 %, temps de réponse à 5 %, pulsation ω0 et
  allure de la réponse.
- **Voyants** : un signal vert / rouge par caractéristique, recalculé à chaque
  réglage — précision (erreur statique ≤ 1 %), stabilité (Mφ ≥ 45°,
  dépassement ≤ 10 %), rapidité (montée ≤ 0,30 s, réponse à 5 % ≤ 0,50 s).

### Effet d'un mauvais réglage sur le radar

Le bandeau « Antenne » au-dessus de l'écran radar reprend les trois voyants et
traduit chaque défaut en erreur de mesure :

| Critère manqué | Effet sur l'écran radar |
| --- | --- |
| Précision (ε∞ ≠ 0) | distance fausse jusqu'à 40 %, azimut décalé jusqu'à 15° |
| Stabilité (Mφ trop faible) | échos dispersés : chaque point tombe jusqu'à ±20° de sa vraie place |
| Rapidité (réponse lente) | détection et confirmation retardées, jusqu'à 2 s |

La position mesurée est celle que l'antenne donne réellement : décalage fixe,
dispersion d'un écho à l'autre et erreur de distance sont injectés dans la piste.
Une croix grise marque la position vraie de la cible, reliée à l'écho par un
trait pointillé, pour voir l'écart.

![Diagnostic de l'asservissement sur l'écran radar](docs/radar-asservissement.png)

## Hypothèses et limites

- Modèle pédagogique, pas un outil de défense réelle : pas de poursuite Doppler,
  pas de clutter terrain, pas d'intercepteur.
- La position des pistes est rafraîchie à chaque écho, avec une traînée ; entre
  deux tours, l'écho affiché est le dernier point détecté.
- Les portées dépendent des réglages et de la SER ; les valeurs sont indicatives.
- L'asservissement suit les hypothèses du TP : modèle linéarisé, interface de
  puissance limitée à ±24 V, moteur et charge de la maquette SYNUM 2 transposés à
  l'antenne. Seule différence : la constante de temps électrique L/R est prise en
  compte (plante du 2e ordre), alors que le TP1 la néglige.
- La mesure « codeur » du graphe ne reboucle pas : elle illustre la quantification
  et le bruit, la commande restant calculée sur le modèle continu.

## Structure

```
src/
  lib/radar.ts        moteur de simulation (balayage, échos, pistes)
  lib/control.ts      modèle MCC, PID filtré, Bode, simulation, critères
  hooks/              boucle d'animation et thème
  components/         écran PPI, pages, bandeaux, tutoriel
docs/                 captures d'écran
sites/                worker de publication Freebuff
```

## Déploiement

Le build Vite est entièrement statique (`base: './'`), donc déployable tel quel
sur GitHub Pages, Vercel ou tout hébergement de fichiers. Le workflow
`.github/workflows/deploy.yml` publie automatiquement `dist/` sur GitHub Pages à
chaque push sur `main`. Le worker `sites/worker.js` et `deploy.json` servent à la
publication sur Freebuff Sites.

## Licence

MIT — voir [LICENSE](LICENSE).
