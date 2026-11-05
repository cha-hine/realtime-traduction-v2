/**
 * Coupe forcée : quand l'orateur enchaîne sans la moindre pause, la détection de fin
 * de phrase ne se déclenche pas et la traduction arrive d'un bloc, bien après.
 * Passé un temps de parole continu, on coupe au premier creux de voix (fin de mot) ;
 * s'il n'y en a aucun, on coupe de force à la durée max.
 *
 * Sans DOM ni horloge : on lui donne l'heure (ms) et le niveau du micro (0-100).
 *   parole(now)         : début de parole détecté par le moteur
 *   silence()           : fin de parole : rien à couper
 *   segmentValide(now)  : un segment vient d'être validé ; si la parole continue, on repart de zéro
 *   tick(now, niveau)   : true s'il faut couper maintenant (le compteur repart alors de zéro)
 */
export const COUPURE_MS = 350; // son coupé par le bouton « Couper »
export const CREUX_MS = 80; // baisse de niveau assez longue pour être une fin de mot
export const FENETRE_MS = 3000; // avant la durée max, on cherche un creux pour couper proprement
export const MARGE_CREUX = 15; // points de niveau sous la moyenne de la voix pour parler de creux

export class CoupeForcee {
  constructor({ maxMs = 0 } = {}) {
    this.maxMs = maxMs;
    this.speaking = false;
    this.start = 0;
    this.moyenne = null;
    this.creuxDepuis = null;
  }

  setMax(ms) {
    this.maxMs = ms;
  }

  parole(now) {
    this.speaking = true;
    this.restart(now);
  }

  silence() {
    this.speaking = false;
    this.creuxDepuis = null;
  }

  segmentValide(now) {
    if (this.speaking) this.restart(now);
  }

  tick(now, niveau) {
    if (!this.speaking || !this.maxMs) return false;

    const creux = this.moyenne !== null && niveau < this.moyenne - MARGE_CREUX;
    if (creux) {
      this.creuxDepuis ??= now;
    } else {
      this.creuxDepuis = null;
      // Moyenne de la voix seule : les creux ne la font pas baisser.
      this.moyenne = this.moyenne === null ? niveau : this.moyenne * 0.95 + niveau * 0.05;
    }

    const elapsed = now - this.start;
    const debutFenetre = Math.max(this.maxMs - FENETRE_MS, this.maxMs / 2);
    const finDeMot = this.creuxDepuis !== null && now - this.creuxDepuis >= CREUX_MS;
    if (elapsed >= this.maxMs || (elapsed >= debutFenetre && finDeMot)) {
      this.restart(now);
      return true;
    }
    return false;
  }

  restart(now) {
    this.start = now;
    this.creuxDepuis = null;
  }
}
