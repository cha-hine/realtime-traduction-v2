/**
 * Défilement du prompteur, sans DOM : la vue mesure, le défilement décide de la position.
 * - vitesse indépendante de la fréquence de l'écran (px/frame calibré à 60 i/s)
 * - arrêt quand l'avant-dernière phrase atteint le haut (on garde 2 phrases lisibles)
 * - ralenti en douceur sur les derniers pixels avant l'arrêt
 * - rattrapage auto : accélère si la dernière phrase est encore sous l'écran
 *
 * Mesures (coordonnées dans la liste, avant décalage) :
 *   { height, anchorTop, lastTop, lastHeight }
 *   anchor = avant-dernière phrase (la dernière s'il n'y en a qu'une)
 */
export class Defilement {
  constructor(height) {
    this.y = height; // décalage de la liste : commence sous l'écran
    this.velocity = 0;
  }

  /** La liste était vide : la prochaine phrase part du bas de l'écran. */
  repartir(height) {
    this.y = height;
  }

  /** Compense le retrait d'une phrase en haut de la liste. */
  decaler(dy) {
    this.y += dy;
  }

  /** Avance de dtMs millisecondes ; renvoie la nouvelle position. */
  avancer({ height, anchorTop, lastTop, lastHeight }, { speed, catchUp }, dtMs) {
    const dt = Math.min(100, dtMs) / (1000 / 60); // en "frames à 60 i/s"
    const distanceToStop = this.y + anchorTop; // > 0 tant que l'avant-dernière n'est pas en haut
    const overflow = this.y + lastTop + lastHeight - height;
    const catchingUp = catchUp && overflow > 0 && this.y + lastTop > 0;

    let target;
    if (catchingUp) {
      target = Math.max(speed, Math.min(14, speed + overflow * 0.02));
    } else if (distanceToStop <= 0) {
      target = 0;
    } else {
      // Ralentit en douceur sur les derniers pixels avant l'arrêt
      target = Math.min(speed, Math.max(0.15, distanceToStop * 0.12));
    }

    // Accélérations / ralentissements progressifs (~120 ms) au lieu d'à-coups
    this.velocity += (target - this.velocity) * (1 - Math.exp(-0.14 * dt));
    let step = this.velocity * dt;
    if (!catchingUp && distanceToStop > 0) step = Math.min(step, distanceToStop); // pile à l'arrêt
    if (!catchingUp && distanceToStop <= 0) step = 0;

    this.y -= step;
    return this.y;
  }
}
