/**
 * Modèle simplifié d'un radar de surveillance et de pistage de missiles.
 *
 * L'écran est un PPI (Plan Position Indicator) : le radar tourne à vitesse
 * constante, illumine un secteur à chaque passage et ne « voit » une cible que
 * lorsque le faisceau la traverse. La détection dépend ensuite du rapport
 * signal / bruit (SNR) issu de l'équation radar, du seuil réglé et du brouillage.
 */

export const TAU = Math.PI * 2;
/** Constante de l'équation radar, calibrée pour une portée utile de l'ordre de 70 km. */
export const K_RADAR = 2.05e9;
/** Rayon de la zone protégée autour du radar (km). */
export const PROTECTED_RADIUS = 4;

export interface RadarConfig {
  /** Portée affichée sur l'écran (km). */
  maxRange: number;
  /** Seuil de détection (dB de SNR). */
  thresholdDb: number;
  /** Vitesse de rotation de l'antenne (tr/min). */
  sweepRpm: number;
  /** Puissance d'émission relative (1 = nominal). */
  power: number;
  /** Brouillage reçu (dB). */
  jammingDb: number;
  /** Gain d'affichage : intensité du bruit sur l'écran (%). */
  gain: number;
  /** Génération automatique de nouvelles menaces. */
  autoSpawn: boolean;
}

export const DEFAULT_CONFIG: RadarConfig = {
  maxRange: 80,
  thresholdDb: 10,
  sweepRpm: 15,
  power: 1,
  jammingDb: 0,
  gain: 45,
  autoSpawn: true,
};

export interface ThreatType {
  kind: string;
  /** Surface équivalente radar (m²). */
  rcs: number;
  /** Vitesse (km/s). */
  speed: number;
  /** Altitude typique (m). */
  alt: number;
}

export const THREAT_TYPES: ThreatType[] = [
  { kind: 'Missile balistique', rcs: 0.6, speed: 2.6, alt: 60000 },
  { kind: 'Missile hypersonique', rcs: 0.25, speed: 2.1, alt: 30000 },
  { kind: 'Missile de croisière', rcs: 0.09, speed: 1.2, alt: 8000 },
  { kind: 'Drone-kamikaze', rcs: 0.03, speed: 0.75, alt: 2000 },
];

export interface Missile {
  id: number;
  kind: string;
  /** Position en km, repère local : x = est, y = nord. */
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Vitesse (km/s). */
  speed: number;
  rcs: number;
  alt: number;
  born: number;
}

export type TrackStatus = 'detectee' | 'confirmee' | 'perdue';

export interface TrailDot {
  x: number;
  y: number;
  t: number;
}

export interface Track {
  id: number;
  missileId: number;
  kind: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  rcs: number;
  alt: number;
  /** Nombre d'échos reçus. */
  hits: number;
  snr: number;
  range: number;
  /** Azimut en radians, 0 = nord, sens horaire. */
  azimuth: number;
  speed: number;
  firstSeen: number;
  lastSeen: number;
  status: TrackStatus;
  alerted: boolean;
  dots: TrailDot[];
}

export interface RadarEvent {
  id: number;
  time: number;
  level: 'info' | 'alerte' | 'critique';
  text: string;
}

export interface RadarSnapshot {
  time: number;
  sweep: number;
  missiles: Missile[];
  tracks: Track[];
  events: RadarEvent[];
  threats: number;
  detections: number;
  confirmed: number;
  alerts: number;
  nextSpawnIn: number;
}

/**
 * Qualité de pointage de l'antenne, héritée de l'asservissement de vitesse.
 * Elle fixe les erreurs injectées dans les mesures du radar.
 */
export interface ServoImpact {
  state: 'nominal' | 'degrade' | 'instable';
  label: string;
  /** Écart systématique de gisement (°). */
  azBiasDeg: number;
  /** Dispersion du gisement d'un écho à l'autre (°). */
  azJitterDeg: number;
  /** Erreur relative de distance (%). */
  rangePct: number;
  /** Retard d'affichage d'un écho (s). */
  delayS: number;
  /** Phrase de synthèse affichée sur l'écran radar. */
  note: string;
}

export const NOMINAL_SERVO: ServoImpact = {
  state: 'nominal',
  label: 'pointage nominal',
  azBiasDeg: 0,
  azJitterDeg: 0,
  rangePct: 0,
  delayS: 0,
  note: 'Antenne précise et stable : distance, azimut et délai de détection sont justes.',
};

interface PendingEcho {
  /** Instant où l'écho arrive à l'écran (s). */
  at: number;
  m: Missile;
  range: number;
  az: number;
  snr: number;
}

/** Rapport signal / bruit reçu pour une cible à une distance donnée (dB). */
export function snrAt(rangeKm: number, rcs: number, cfg: RadarConfig): number {
  const r = Math.max(rangeKm, 0.5);
  const jamming = Math.pow(10, cfg.jammingDb / 10);
  const snr = (K_RADAR * cfg.power * rcs) / (Math.pow(r, 4) * jamming);
  return 10 * Math.log10(Math.max(snr, 1e-12));
}

/** Distance à laquelle le SNR égale le seuil, pour une SER donnée (km). */
export function detectionRangeKm(rcs: number, cfg: RadarConfig): number {
  const jamming = Math.pow(10, cfg.jammingDb / 10);
  const threshold = Math.pow(10, cfg.thresholdDb / 10);
  return Math.pow((K_RADAR * cfg.power * rcs) / (threshold * jamming), 0.25);
}

/** Probabilité de détection lors d'un passage du faisceau, en fonction du SNR. */
export function detectionProbability(snrDb: number, thresholdDb: number): number {
  return 1 / (1 + Math.exp(-(snrDb - thresholdDb - 2) / 1.5));
}

export function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

const fmt1 = (v: number): string => v.toFixed(1).replace('.', ',');
const norm = (a: number): number => ((a % TAU) + TAU) % TAU;
const bearing = (az: number): string => String(Math.round((az * 180) / Math.PI) % 360).padStart(3, '0');

/** Moteur de simulation : balayage, menaces, échos et pistes. */
export class RadarEngine {
  config: RadarConfig;
  time = 0;
  sweep = 0;
  missiles: Missile[] = [];
  tracks: Track[] = [];
  events: RadarEvent[] = [];
  private nextMissileId = 1;
  private nextTrackId = 4101;
  private nextEventId = 1;
  private spawnTimer = 6;
  /** Qualité de pointage imposée par la boucle de vitesse de l'antenne. */
  servo: ServoImpact = NOMINAL_SERVO;
  /** Échos en attente de peinture (retard dû à la lenteur de l'antenne). */
  private pending: PendingEcho[] = [];

  constructor(config: RadarConfig) {
    this.config = { ...config };
  }

  setConfig(config: RadarConfig): void {
    this.config = config;
  }

  setServo(servo: ServoImpact): void {
    this.servo = servo;
  }

  reset(): void {
    this.time = 0;
    this.sweep = 0;
    this.missiles = [];
    this.tracks = [];
    this.events = [];
    this.pending = [];
    this.spawnTimer = 6;
    this.log('info', 'Radar réinitialisé — balayage nominal, zone protégée sous surveillance.');
  }

  /** Crée une menace à la périphérie de l'écran, cap sur la zone protégée. */
  spawnMissile(): Missile {
    const type = THREAT_TYPES[Math.floor(Math.random() * THREAT_TYPES.length)];
    const az = Math.random() * TAU;
    const range = this.config.maxRange * (0.9 + Math.random() * 0.1);
    const x = Math.sin(az) * range;
    const y = Math.cos(az) * range;
    const tx = (Math.random() - 0.5) * 3;
    const ty = (Math.random() - 0.5) * 3;
    const dx = tx - x;
    const dy = ty - y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = type.speed * (0.9 + Math.random() * 0.2);
    const m: Missile = {
      id: this.nextMissileId++,
      kind: type.kind,
      x,
      y,
      vx: (dx / d) * speed,
      vy: (dy / d) * speed,
      speed,
      rcs: type.rcs * (0.85 + Math.random() * 0.3),
      alt: type.alt,
      born: this.time,
    };
    this.missiles.push(m);
    this.log('info', `Nouvelle menace : ${m.kind} — ${Math.round(range)} km / ${bearing(az)}°.`);
    return m;
  }

  /** Avance la simulation de dt secondes. */
  step(dt: number): void {
    if (dt <= 0) return;
    this.time += dt;
    const prevSweep = this.sweep;
    this.sweep += (this.config.sweepRpm / 60) * TAU * dt;

    if (this.config.autoSpawn) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0 && this.missiles.length < 5) {
        this.spawnMissile();
        this.spawnTimer = 8 + Math.random() * 7;
      }
    }

    for (const m of [...this.missiles]) {
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      if (Math.hypot(m.x, m.y) < 2.5) {
        this.missiles = this.missiles.filter((other) => other !== m);
        this.tracks = this.tracks.filter((t) => t.missileId !== m.id);
        this.log('critique', `Impact simulé — ${m.kind} au centre de la zone protégée.`);
      }
    }

    // Échos retardés par la lenteur de l'antenne : ils arrivent à l'écran plus tard.
    if (this.pending.length) {
      const due = this.pending.filter((p) => p.at <= this.time);
      if (due.length) {
        this.pending = this.pending.filter((p) => p.at > this.time);
        for (const p of due) this.paint(p.m, p.range, p.az, p.snr);
      }
    }

    for (const m of this.missiles) this.checkBeam(m, prevSweep);

    const period = 60 / this.config.sweepRpm;
    for (const t of [...this.tracks]) {
      if (t.status === 'perdue') {
        if (this.time - t.lastSeen > 22) this.tracks = this.tracks.filter((other) => other !== t);
        continue;
      }
      if (t.status === 'confirmee' && !t.alerted && t.range < 20) {
        t.alerted = true;
        this.log(
          'alerte',
          `Alerte — P${t.id} à ${fmt1(t.range)} km, impact estimé dans ${Math.max(1, Math.round(t.range / t.speed))} s.`,
        );
      }
      if (this.time - t.lastSeen > period * 2.6 + 0.5) {
        t.status = 'perdue';
        this.log('info', `Piste P${t.id} perdue — plus d’écho depuis ${fmt1(this.time - t.lastSeen)} s.`);
      }
    }
  }

  /** Évalue une détection si le faisceau vient de traverser l'azimut de la cible. */
  private checkBeam(m: Missile, prevSweep: number): void {
    const az = norm(Math.atan2(m.x, m.y));
    const n0 = Math.floor(prevSweep / TAU) - 1;
    const n1 = Math.floor(this.sweep / TAU) + 1;
    for (let n = n0; n <= n1; n++) {
      const ang = az + n * TAU;
      if (ang > prevSweep && ang <= this.sweep) {
        const range = Math.hypot(m.x, m.y);
        const snr = snrAt(range, m.rcs, this.config);
        if (snr < this.config.thresholdDb - 8) return;
        if (Math.random() > detectionProbability(snr, this.config.thresholdDb)) return;
        if (this.servo.delayS >= 0.05) {
          this.pending.push({ at: this.time + this.servo.delayS, m, range, az, snr });
        } else {
          this.paint(m, range, az, snr);
        }
        return;
      }
    }
  }

  /** Ajoute ou rafraîchit la piste associée à une menace détectée. */
  private paint(m: Missile, range: number, az: number, snr: number): void {
    // Défauts du pointage : décalage fixe, dispersion d'un écho à l'autre et
    // erreur de distance. Le radar affiche ces valeurs faussées, pas la vérité.
    const jitter = ((Math.random() - 0.5) * 2 * this.servo.azJitterDeg * Math.PI) / 180;
    const azMeas = norm(az + (this.servo.azBiasDeg * Math.PI) / 180 + jitter);
    const rangeMeas = Math.max(0.3, range * (1 + this.servo.rangePct / 100));
    const x = Math.sin(azMeas) * rangeMeas;
    const y = Math.cos(azMeas) * rangeMeas;
    const speedMeas = m.speed * (1 + this.servo.rangePct / 100);
    const existing = this.tracks.find((t) => t.missileId === m.id);
    if (!existing) {
      const track: Track = {
        id: this.nextTrackId++,
        missileId: m.id,
        kind: m.kind,
        x,
        y,
        vx: m.vx,
        vy: m.vy,
        rcs: m.rcs,
        alt: m.alt,
        hits: 1,
        snr,
        range: rangeMeas,
        azimuth: azMeas,
        speed: speedMeas,
        firstSeen: this.time,
        lastSeen: this.time,
        status: 'detectee',
        alerted: false,
        dots: [{ x, y, t: this.time }],
      };
      this.tracks.push(track);
      this.log(
        'info',
        `Piste P${track.id} détectée — ${m.kind}, ${fmt1(rangeMeas)} km / ${bearing(azMeas)}°, SNR ${fmt1(snr)} dB.`,
      );
      return;
    }

    const wasConfirmed = existing.status === 'confirmee';
    existing.x = x;
    existing.y = y;
    existing.vx = m.vx;
    existing.vy = m.vy;
    existing.hits += 1;
    existing.snr = snr;
    existing.range = rangeMeas;
    existing.azimuth = azMeas;
    existing.speed = speedMeas;
    existing.lastSeen = this.time;
    existing.status = existing.hits >= 2 ? 'confirmee' : 'detectee';
    existing.dots.push({ x, y, t: this.time });
    if (existing.dots.length > 10) existing.dots.shift();

    if (existing.hits === 2 && !wasConfirmed) {
      this.log(
        'alerte',
        `Piste P${existing.id} confirmée — ${existing.kind}, ${fmt1(rangeMeas)} km / ${bearing(azMeas)}°, ${fmt1(speedMeas)} km/s.`,
      );
    }
  }

  private log(level: RadarEvent['level'], text: string): void {
    this.events.unshift({ id: this.nextEventId++, time: this.time, level, text });
    if (this.events.length > 50) this.events.length = 50;
  }

  snapshot(): RadarSnapshot {
    const active = this.tracks.filter((t) => t.status !== 'perdue');
    return {
      time: this.time,
      sweep: this.sweep,
      missiles: this.missiles.map((m) => ({ ...m })),
      tracks: this.tracks.map((t) => ({ ...t, dots: t.dots.map((d) => ({ ...d })) })),
      events: this.events.slice(0, 40),
      threats: this.missiles.length,
      detections: active.length,
      confirmed: active.filter((t) => t.status === 'confirmee').length,
      alerts: this.events.filter((e) => e.level !== 'info').length,
      nextSpawnIn: this.config.autoSpawn ? Math.max(0, this.spawnTimer) : -1,
    };
  }
}
