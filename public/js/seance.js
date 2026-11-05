/**
 * Séance : tout ce qui se passe entre « Démarrer » et « Arrêter ».
 * Possède le micro et la session du moteur en cours ; reconnecte après une coupure
 * et renouvelle la session sans coupure (limite de durée, réglages appliqués).
 * Aucun accès au DOM : l'interface est informée par onEvent(type, data).
 *
 * Événements :
 *   connecting · connected · reconnecting {attempt, reason} · reconnected
 *   renewed {reason: "scheduled" | "settings"} · renewFailed {error} · renewalScheduled {at | null}
 *   speech {speaking} · latency {ms} · status {text} · error {message}
 *   stopped {reason: "user" | "startFailed" | "rateLimit" | "fatal" | "lost", …}
 *
 * Un moteur (createMoteur(ctx)) expose : connect(), detachAudio(), replaceTrack(track),
 * close(), renewAfterMs (null = pas de renouvellement), et éventuellement updateVad(vad) et couper().
 */
const MAX_RECONNECT_ATTEMPTS = 8;
const RENEW_GRACE_MS = 5000; // l'ancienne session finit ses phrases avant fermeture
const RENEW_RETRY_MS = 30000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class Seance {
  constructor({ createMic, createMoteur, transcript, onEvent }) {
    this.createMic = createMic;
    this.createMoteur = createMoteur;
    this.transcript = transcript;
    this.onEvent = onEvent;
    this.mic = null;
    this.moteur = null;
    this.active = false;
    this.generation = 0; // change à chaque démarrage : les attentes d'une séance arrêtée s'annulent
    this.reconnecting = false;
    this.renewTimer = null;
    this.retired = new WeakSet(); // sessions remplacées : seules leurs phrases comptent encore
  }

  get running() {
    return this.active;
  }

  async start(micOptions) {
    if (this.active) return;
    this.active = true;
    const generation = ++this.generation;
    this.emit("connecting");

    try {
      const mic = (this.mic = this.createMic());
      await mic.open(micOptions);
      if (!this.alive(generation)) return mic.close();
      const moteur = await this.connect();
      if (!this.alive(generation)) return moteur.close();
      this.moteur = moteur;
      this.scheduleRenewal();
      this.emit("connected");
    } catch (error) {
      if (this.alive(generation)) this.end("startFailed", { error });
    }
  }

  stop() {
    this.end("user");
  }

  /** Renouvellement sans coupure : la nouvelle session est prête avant que l'ancienne ne se taise. */
  async renew(reason = "settings") {
    if (!this.active || this.reconnecting) return;
    clearTimeout(this.renewTimer);
    const generation = this.generation;
    const old = this.moteur;
    try {
      const next = await this.connect();
      if (!this.alive(generation) || this.moteur !== old) return next.close();
      if (old) {
        old.detachAudio();
        this.retired.add(old);
        setTimeout(() => old.close(), RENEW_GRACE_MS);
      }
      this.moteur = next;
      this.scheduleRenewal();
      this.emit("renewed", { reason });
    } catch (error) {
      if (!this.alive(generation)) return;
      this.emit("renewFailed", { error });
      this.renewTimer = setTimeout(() => this.renew("scheduled"), RENEW_RETRY_MS);
    }
  }

  /** VAD en direct : true si appliqué, false s'il faut renouveler la session. */
  updateVad(vad) {
    if (!this.active || !this.moteur?.updateVad) return false;
    this.moteur.updateVad(vad);
    return true;
  }

  /** Force une fin de phrase (bouton « Couper ») : false si rien à couper. */
  couper() {
    if (!this.active || this.reconnecting || !this.moteur?.couper) return false;
    return this.moteur.couper();
  }

  /** Change de micro à chaud ; false s'il n'y a pas de séance. */
  async changeMic(micOptions) {
    if (!this.mic) return false;
    const track = await this.mic.open(micOptions);
    await this.moteur?.replaceTrack(track);
    return true;
  }

  // ==========================================
  // Interne
  // ==========================================
  emit(type, data) {
    this.onEvent(type, data);
  }

  alive(generation) {
    return this.active && generation === this.generation;
  }

  end(reason, data = {}) {
    if (!this.active) return;
    this.active = false;
    this.reconnecting = false;
    clearTimeout(this.renewTimer);
    this.moteur?.close();
    this.moteur = null;
    this.mic?.close();
    this.mic = null;
    this.emit("stopped", { reason, ...data });
  }

  async connect() {
    const fromLive = (type, data) => {
      if (this.active && !this.retired.has(instance)) this.emit(type, data);
    };
    const instance = this.createMoteur({
      mic: this.mic,
      transcript: this.transcript,
      onSpeech: (speaking) => fromLive("speech", { speaking }),
      onLatency: (ms) => fromLive("latency", { ms }),
      onStatus: (text) => fromLive("status", { text }),
      onError: (message, { rateLimit, fatal } = {}) => {
        if (instance !== this.moteur) return;
        if (rateLimit) this.end("rateLimit", { message });
        else if (fatal) this.end("fatal", { message });
        else this.emit("error", { message });
      },
      onClosed: (reason) => {
        if (instance === this.moteur && this.active) this.reconnect(reason);
      },
    });
    try {
      await instance.connect();
      return instance;
    } catch (error) {
      instance.close();
      throw error;
    }
  }

  /** Reconnexion après coupure, avec délai croissant (1 s, 2 s, 4 s… max 15 s). */
  async reconnect(reason) {
    if (this.reconnecting || !this.active) return;
    this.reconnecting = true;
    const generation = this.generation;
    console.warn("⚠️ Reconnexion :", reason);
    clearTimeout(this.renewTimer);
    this.moteur?.close();
    this.moteur = null;

    for (let attempt = 0; this.alive(generation); attempt++) {
      if (attempt >= MAX_RECONNECT_ATTEMPTS) return this.end("lost", { cause: reason });
      this.emit("reconnecting", { attempt: attempt + 1, reason });
      await sleep(Math.min(15000, 1000 * 2 ** attempt));
      if (!this.alive(generation)) return;
      try {
        const next = await this.connect();
        if (!this.alive(generation)) return next.close();
        this.moteur = next;
        this.reconnecting = false;
        this.scheduleRenewal();
        this.emit("reconnected");
        return;
      } catch (error) {
        console.error("Échec reconnexion:", error);
      }
    }
  }

  scheduleRenewal() {
    clearTimeout(this.renewTimer);
    const ms = this.moteur?.renewAfterMs;
    if (!ms) return this.emit("renewalScheduled", { at: null });
    this.renewTimer = setTimeout(() => this.renew("scheduled"), ms);
    this.emit("renewalScheduled", { at: Date.now() + ms });
  }
}
