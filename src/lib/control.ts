/**
 * Asservissement de vitesse du moteur à courant continu qui entraîne l'antenne.
 *
 * Adaptation du fascicule de TP « Automatique continue » (maquette SYNUM 2) et
 * de l'écran D_Syn « PID Vitesse » :
 *  — modèle de connaissance de la MCC : R, L, km, J, f, alimentée en tension
 *    par l'interface de puissance (Um = Ku · Sr) ;
 *  — correcteur PID du SYNUM : actions P (K1·ε), I ((1/Ti)∫ε dt) et D filtrée
 *    (Td·dε/dt avec filtre Td/a), somme multipliée par K2 en V/tr/min ;
 *  — plante du 2e ordre : la constante de temps électrique L/R est prise en
 *    compte devant la constante de temps mécanique, d'où K/[(1 + τe s)(1 + τs)] ;
 *    le TP1 la négligeait, on la garde ici pour se rapprocher de la machine ;
 *  — lecture en boucle fermée de la précision (ε∞, traînage), de la stabilité
 *    (marges, dépassement, amortissement) et de la rapidité (tr5 %, ω0).
 */

import type { ServoImpact } from './radar';

export interface MotorParams {
  /** Résistance d'induit (Ω). */
  r: number;
  /** Inductance d'induit (H). */
  l: number;
  /** Constante de couple et de f.c.é.m. (N·m/A). */
  km: number;
  /** Inertie des parties tournantes ramenée au moteur (kg·m²). */
  j: number;
  /** Frottement fluide (N·m·s/rad). */
  f: number;
  /** Gain de l'interface de puissance en commande tension (V/V). */
  ku: number;
  /** Rapport de réduction moteur → antenne. */
  reduction: number;
}

export const MOTOR: MotorParams = {
  r: 7.73,
  l: 0.83e-3,
  km: 43.8e-3,
  j: 3.5e-4,
  f: 1.6e-3,
  ku: 1,
  reduction: 20,
};

const DENOM = MOTOR.r * MOTOR.f + MOTOR.km * MOTOR.km;
/** Constante de temps électrique L/R (s), prise en compte dans la plante. */
export const TAU_E = MOTOR.l / MOTOR.r;
/** Constante de temps mécanique J/f (s). */
export const TAU_M = MOTOR.j / MOTOR.f;
/** Constante de temps dominante RJ/(Rf + km²) (s). */
export const TAU = (MOTOR.r * MOTOR.j) / DENOM;
/** Gain statique de la plante (rad/s par volt). */
export const GAIN_RAD = (MOTOR.ku * MOTOR.km * MOTOR.reduction) / DENOM;
/** Gain statique de la plante (tr/min par volt). */
export const GAIN_TRMIN = (GAIN_RAD * 60) / (2 * Math.PI);
/** Tension maximale délivrée par l'interface de puissance (V). */
export const U_MAX = 24;
/**
 * Retard pur de la boucle numérique (s) : période d'échantillonnage de la
 * commande (500 Hz). C'est lui qui fait perdre la marge de phase quand K1 monte,
 * donc qui rend la boucle instable — le modèle du 1er ordre seul ne l'est jamais.
 */
export const TAU_DELAY = 0.002;
/** Gain de l'interface de puissance du SYNUM (V par tr/min). */
export const K2 = 0.005;

export type ControllerMode = 'P' | 'PI' | 'PD' | 'PID';

/** L'action intégrale existe en PI et en PID. */
export const hasIntegral = (m: ControllerMode): boolean => m === 'PI' || m === 'PID';
/** L'action dérivée existe en PD et en PID. */
export const hasDerivative = (m: ControllerMode): boolean => m === 'PD' || m === 'PID';

export interface ControlConfig {
  /** Structure du correcteur. */
  mode: ControllerMode;
  /** Gain proportionnel K1 du SYNUM (sans unité). */
  k1: number;
  /** Temps d'intégration Ti (s). */
  ti: number;
  /** Temps de dérivation Td (s). */
  td: number;
  /** Facteur de filtrage de l'action dérivée (a = 4 sur le SYNUM). */
  a: number;
  /** Consigne de vitesse (tr/min). */
  c: number;
}

/** Réglage affiché sur l'écran D_Syn de la maquette. */
export const DEFAULT_CONTROL: ControlConfig = { mode: 'PID', k1: 2, ti: 0.09, td: 0.4, a: 4, c: 500 };

interface Cx {
  re: number;
  im: number;
}

const cMul = (a: Cx, b: Cx): Cx => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});

/** Correcteur C(jω) en V par tr/min : K1·K2 [1 + 1/(Ti jω) + Td jω/(1 + Td jω/a)]. */
export function correctorAt(cfg: ControlConfig, w: number): Cx {
  const omega = Math.max(w, 1e-9);
  const kp = cfg.k1 * K2;
  let re = 1;
  let im = 0;
  if (hasIntegral(cfg.mode) && cfg.ti > 0) im -= 1 / (omega * cfg.ti);
  if (hasDerivative(cfg.mode) && cfg.td > 0 && cfg.a > 0) {
    const u = (omega * cfg.td) / cfg.a;
    const v = omega * cfg.td;
    re += (v * u) / (1 + u * u);
    im += v / (1 + u * u);
  }
  return { re: kp * re, im: kp * im };
}

/** Plante G(jω) en tr/min par volt : K/[(1 + τe jω)(1 + τ jω)]. */
export function plantAt(w: number): Cx {
  // (1 + jωτe)(1 + jωτ) = 1 − ω²τeτ + jω(τe + τ)
  const re = 1 - w * w * TAU_E * TAU;
  const im = w * (TAU_E + TAU);
  const d = re * re + im * im;
  return { re: (GAIN_TRMIN * re) / d, im: (-GAIN_TRMIN * im) / d };
}

/** Boucle ouverte L(jω) = C(jω)·G(jω)·e^(−jω·Td), retard de la boucle numérique inclus. */
export function openLoopAt(cfg: ControlConfig, w: number): Cx {
  const loop = cMul(correctorAt(cfg, w), plantAt(w));
  const ph = -w * TAU_DELAY;
  return {
    re: loop.re * Math.cos(ph) - loop.im * Math.sin(ph),
    im: loop.re * Math.sin(ph) + loop.im * Math.cos(ph),
  };
}

export interface BodePoint {
  w: number;
  gainDb: number;
  phaseDeg: number;
}

/** Diagramme de Bode de la boucle ouverte, phase déroulée. */
export function openLoopBode(cfg: ControlConfig, wMin = 0.1, wMax = 1000, n = 800): BodePoint[] {
  const out: BodePoint[] = [];
  let prev = 0;
  for (let i = 0; i <= n; i++) {
    const w = wMin * Math.pow(wMax / wMin, i / n);
    const L = openLoopAt(cfg, w);
    const mag = Math.hypot(L.re, L.im);
    let phase = (Math.atan2(L.im, L.re) * 180) / Math.PI;
    if (i > 0) {
      while (phase - prev > 180) phase -= 360;
      while (phase - prev < -180) phase += 360;
    }
    prev = phase;
    out.push({ w, gainDb: 20 * Math.log10(Math.max(mag, 1e-12)), phaseDeg: phase });
  }
  return out;
}

export interface Margins {
  /** Pulsation de coupure à 0 dB (rad/s), NaN si absente. */
  wc: number;
  /** Marge de phase (°), Infinity si pas de coupure. */
  phaseMargin: number;
  /** Pulsation où la phase vaut −180° (rad/s), NaN si absente. */
  w180: number;
  /** Marge de gain (dB), Infinity si la phase n'atteint jamais −180°. */
  gainMargin: number;
  stable: boolean;
  /** Retard pur de la boucle numérique (s), inclus dans les marges. */
  delay: number;
}

const interpAt = (pts: BodePoint[], w: number, pick: (p: BodePoint) => number): number => {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if ((a.w - w) * (b.w - w) <= 0) {
      if (b.w === a.w) return pick(a);
      const f = Math.log(w / a.w) / Math.log(b.w / a.w);
      return pick(a) + (pick(b) - pick(a)) * f;
    }
  }
  return pick(pts[pts.length - 1]);
};

/** Marges de stabilité lues sur le diagramme de Bode de la boucle ouverte. */
export function bodeMargins(cfg: ControlConfig): Margins {
  // balayage large : le gain du PID filtré ne retombe qu'au-delà de ωc
  const pts = openLoopBode(cfg, 0.02, 20000, 4000);
  let wc = NaN;
  let w180 = NaN;
  let worstGain = -Infinity;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (Number.isNaN(wc) && a.gainDb > 0 && b.gainDb <= 0) {
      const f = a.gainDb / (a.gainDb - b.gainDb);
      wc = a.w * Math.pow(b.w / a.w, f);
    }
    // le retard pur peut faire passer la phase sous −180° plusieurs fois :
    // on garde le croisement où le gain est le plus grand (cas le plus défavorable)
    if (a.phaseDeg > -180 && b.phaseDeg <= -180) {
      const f = (a.phaseDeg + 180) / (a.phaseDeg - b.phaseDeg);
      const w = a.w * Math.pow(b.w / a.w, f);
      const g = a.gainDb + (b.gainDb - a.gainDb) * f;
      if (g > worstGain) {
        worstGain = g;
        w180 = w;
      }
    }
  }
  const phaseMargin = Number.isNaN(wc) ? Infinity : 180 + interpAt(pts, wc, (p) => p.phaseDeg);
  const gainMargin = Number.isNaN(w180) ? Infinity : -interpAt(pts, w180, (p) => p.gainDb);
  return {
    wc,
    phaseMargin,
    w180,
    gainMargin,
    delay: TAU_DELAY,
    stable: !Number.isNaN(wc) && phaseMargin > 0 && (!Number.isFinite(gainMargin) || gainMargin > 0),
  };
}

export interface TracePoint {
  t: number;
  y: number;
}

export type ResponseType = 'apériodique' | 'oscillatoire' | 'instable';

export interface LoopMetrics {
  /** Consigne finale (tr/min). */
  setpoint: number;
  /** Vitesse finale atteinte (tr/min). */
  finalValue: number;
  /** Gain statique en boucle fermée Kf = Nm/Nc. */
  staticGain: number;
  /** Erreur statique de position (%). */
  staticErrorPct: number;
  /** Dépassement relatif au régime permanent (%). */
  overshootPct: number;
  /** Temps de montée 10 → 90 % du régime final (s). */
  riseTime: number;
  /** Temps de réponse à ±5 % du régime final (s). */
  settlingTime: number;
  /** Amortissement équivalent m (1 si apériodique). */
  damping: number;
  /** Pulsation propre estimée (rad/s). */
  omega0: number;
  /** Allure de la réponse. */
  responseType: ResponseType;
  /** Erreur de traînage en fin de rampe (tr/min), NaN sur un échelon. */
  lagError: number;
  divergent: boolean;
}

export type InputKind = 'step' | 'ramp';

export interface LoopSim {
  kind: InputKind;
  /** Consigne tracée (tr/min). */
  setpoint: TracePoint[];
  /** Vitesse de l'antenne (tr/min), mesurée si le mode réaliste est actif. */
  output: TracePoint[];
  /** Modèle continu idéal, fourni quand le mode réaliste est actif. */
  ideal?: TracePoint[];
  metrics: LoopMetrics;
  /** Durée tracée (s). */
  xMax: number;
}

export interface SimOptions {
  /** Amplitude de l'échelon (tr/min). */
  amplitude?: number;
  /** Pente de la rampe (tr/min par s). */
  rate?: number;
  duration?: number;
  dt?: number;
  /** Mesure réelle : commande échantillonnée à 100 Hz, retard, codeur quantifié et bruité. */
  realistic?: boolean;
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const zetaFromOvershoot = (osPct: number): number => {
  if (osPct <= 0.5) return 1;
  const d = Math.min(osPct / 100, 0.99);
  return clamp(-Math.log(d) / Math.sqrt(Math.PI * Math.PI + Math.log(d) * Math.log(d)), 0, 1);
};

/**
 * Réponse temporelle de la boucle de vitesse, échelon ou rampe.
 * Plante du 2e ordre : induit (τe = L/R) puis mécanique (τ), deux lags en
 * cascade, chacun intégré sous forme exacte (entrée maintenue sur le pas dt).
 */
export function simulateLoop(cfg: ControlConfig, kind: InputKind = 'step', opts: SimOptions = {}): LoopSim {
  const amplitude = opts.amplitude ?? cfg.c;
  const rate = opts.rate ?? 5000;
  const duration = opts.duration ?? 1.2;
  const dt = opts.dt ?? 1e-4;
  const steps = Math.max(1, Math.round(duration / dt));
  const stride = Math.max(1, Math.floor(steps / 300));
  const consigne = (t: number) => (kind === 'step' ? amplitude : Math.min(rate * t, 12000));

  // Retard pur d'un échantillon de la boucle numérique, appliqué à la commande.
  const delaySteps = Math.max(1, Math.round(TAU_DELAY / dt));
  const uPipe: number[] = new Array(delaySteps).fill(0);

  const setpoint: TracePoint[] = [];
  const output: TracePoint[] = [];
  const ideal: TracePoint[] = [];
  const ys: number[] = [];
  const ts: number[] = [];
  const realistic = opts.realistic ?? false;

  // Chaîne de mesure : codeur 4096 points/tour lu toutes les 10 ms (100 Hz).
  const Tmeas = 0.01;
  const measStride = Math.max(1, Math.round(Tmeas / dt));
  const countsPerRev = 4096;
  const quant = 60 / (countsPerRev * Tmeas);
  const rnd = mulberry32(0x5eed);
  const measure = (v: number) => Math.round(v / quant) * quant + (rnd() - 0.5) * 2 * quant;

  // deux pôles de la plante : électrique (courant d'induit) puis mécanique
  const decayElec = Math.exp(-dt / TAU_E);
  const decayMec = Math.exp(-dt / TAU);
  let x = 0;
  let y = 0;
  let integral = 0;
  let dFilt = 0;
  let ePrev = 0;
  let divergent = false;
  let uHeld = 0;
  let measured = 0;

  /** Loi de commande du SYNUM ; dTd est déjà la dérivée Td·dε/dt. */
  const command = (e: number, stepDt: number, dTd: number): number => {
    let u: number;
    if (cfg.mode === 'P') {
      u = cfg.k1 * K2 * e;
    } else {
      const iTerm = cfg.ti > 0 ? integral / cfg.ti : 0;
      const dTerm = hasDerivative(cfg.mode) && cfg.td > 0 ? dFilt : 0;
      u = cfg.k1 * K2 * (e + iTerm + dTerm);
    }
    const uSat = clamp(u, -U_MAX, U_MAX);

    if (hasIntegral(cfg.mode) && cfg.ti > 0) {
      // anti-emballement : on n'intègre pas quand la commande sature dans le sens de l'erreur
      const blocked = (uSat >= U_MAX && e > 0) || (uSat <= -U_MAX && e < 0);
      if (!blocked) integral += e * stepDt;
    }
    if (hasDerivative(cfg.mode) && cfg.td > 0) {
      const tauD = cfg.td / Math.max(cfg.a, 1);
      const alpha = Math.min(1, stepDt / Math.max(tauD, 1e-9));
      dFilt += (dTd - dFilt) * alpha;
    }
    ePrev = e;
    return uSat;
  };

  for (let i = 0; i <= steps; i++) {
    const t = i * dt;
    const c = consigne(t);

    const e = c - y;
    const dTd = hasDerivative(cfg.mode) && cfg.td > 0 ? (cfg.td * (e - ePrev)) / dt : 0;
    uHeld = command(e, dt, dTd);
    uPipe.push(uHeld);
    const uPlant = uPipe.shift() ?? 0;

    x = uPlant + (x - uPlant) * decayElec;
    const ySteady = GAIN_TRMIN * x;
    y = ySteady + (y - ySteady) * decayMec;
    if (realistic) {
      if (i % measStride === 0) measured = measure(y);
      ideal.push({ t, y });
    }
    const shown = realistic ? measured : y;

    if (i % stride === 0) {
      setpoint.push({ t, y: c });
      output.push({ t, y: shown });
    }
    // les indicateurs restent calculés sur le modèle continu, la mesure ne sert qu'au tracé
    ys.push(y);
    ts.push(t);
    if (!Number.isFinite(y) || Math.abs(y) > 40 * amplitude) {
      divergent = true;
      break;
    }
  }

  const finalValue = ys[ys.length - 1] ?? 0;
  const finalTime = ts[ts.length - 1] ?? duration;
  // gain et erreur statiques théoriques : l'action intégrale annule l'écart,
  // un correcteur P seul laisse 1/(1 + K1·K2·K) — indépendant de la durée simulée.
  const loopGain = cfg.k1 * K2 * GAIN_TRMIN;
  // sans intégrateur (P ou PD) la boucle fermée garde une erreur statique
  const staticGain = hasIntegral(cfg.mode) ? 1 : loopGain / (1 + loopGain);
  const staticErrorPct = divergent ? 100 : Math.max(0, (1 - staticGain) * 100);

  let overshootPct = 0;
  let peakTime = 0;
  let riseTime = NaN;
  let settlingTime = NaN;

  if (kind === 'step') {
    let peak = ys[0] ?? 0;
    for (let i = 1; i < ys.length; i++) {
      if (ys[i] > peak) {
        peak = ys[i];
        peakTime = ts[i];
      }
    }
    overshootPct = finalValue > 1 ? Math.max(0, ((peak - finalValue) / finalValue) * 100) : 0;

    let t10 = NaN;
    let t90 = NaN;
    for (let i = 0; i < ys.length; i++) {
      if (Number.isNaN(t10) && ys[i] >= 0.1 * finalValue) t10 = ts[i];
      if (Number.isNaN(t90) && ys[i] >= 0.9 * finalValue) {
        t90 = ts[i];
        break;
      }
    }
    riseTime = Number.isNaN(t10) || Number.isNaN(t90) ? NaN : t90 - t10;

    settlingTime = finalTime;
    for (let i = ys.length - 1; i >= 0; i--) {
      if (Math.abs(ys[i] - finalValue) > 0.05 * Math.abs(finalValue)) {
        settlingTime = ts[Math.min(i + 1, ts.length - 1)];
        break;
      }
      settlingTime = ts[i];
    }
  }

  const damping = kind === 'step' ? zetaFromOvershoot(overshootPct) : NaN;
  const omega0 =
    kind === 'step'
      ? overshootPct > 2 && damping > 0 && damping < 1 && peakTime > 0
        ? Math.PI / (peakTime * Math.sqrt(1 - damping * damping))
        : Number.isFinite(riseTime)
          ? 2.2 / riseTime
          : NaN
      : NaN;

  const responseType: ResponseType = divergent
    ? 'instable'
    : overshootPct > 5
      ? 'oscillatoire'
      : 'apériodique';

  return {
    kind,
    setpoint,
    output,
    ideal: realistic ? ideal : undefined,
    xMax: finalTime,
    metrics: {
      setpoint: amplitude,
      finalValue,
      staticGain,
      staticErrorPct,
      overshootPct,
      riseTime,
      settlingTime,
      damping,
      omega0,
      responseType,
      lagError: kind === 'ramp' ? consigne(finalTime) - finalValue : NaN,
      divergent,
    },
  };
}

/** Erreur statique théorique d'un correcteur P seul : ε∞ = 100/(1 + K1·K2·K). */
export function staticErrorTheory(k1: number): number {
  return 100 / (1 + k1 * K2 * GAIN_TRMIN);
}

/** Gain K1 qu'il faudrait à un correcteur P seul pour tenir l'erreur demandée (%). */
export function k1ForPrecision(limitPct = 1): number {
  return (100 / Math.max(limitPct, 1e-6) - 1) / (K2 * GAIN_TRMIN);
}

/** Erreur de traînage théorique sur une rampe (tr/min) : ∞ avec un correcteur P. */
export function rampLagTheory(cfg: ControlConfig, rate = 5000): number {
  if (!hasIntegral(cfg.mode) || cfg.ti <= 0) return Infinity;
  return (rate * cfg.ti) / (cfg.k1 * K2 * GAIN_TRMIN);
}

/** Seuils d'acceptation des trois caractéristiques de la boucle. */
export const CRITERIA = {
  /** Erreur statique maximale tolérée (%). */
  staticErrorPct: 1,
  /** Marge de phase minimale (°). */
  phaseMarginDeg: 45,
  /** Dépassement maximal toléré (%). */
  overshootPct: 10,
  /** Temps de montée 10–90 % maximal (s). */
  riseTime: 0.3,
  /** Temps de réponse à ±5 % maximal (s). */
  settlingTime: 0.5,
} as const;

export interface Criterion {
  key: 'precision' | 'stabilite' | 'rapidite';
  label: string;
  /** true = critère atteint (voyant vert), false = non atteint (voyant rouge). */
  ok: boolean;
  /** Justification chiffrée affichée sous le voyant. */
  detail: string;
  /** Conséquence sur la mesure radar, en clair. */
  effect: string;
  /** Ce qui cloche et le réglage à changer (vide si le critère est atteint). */
  hint: string;
}

const fmt = (v: number, d: number): string => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '∞');

/** Compare la réponse simulée et les marges aux seuils : un voyant par critère. */
export function evaluateCriteria(metrics: LoopMetrics, margins: Margins, impact: ServoImpact): Criterion[] {
  const precisionOk = !metrics.divergent && metrics.staticErrorPct <= CRITERIA.staticErrorPct;
  const stabilityOk =
    margins.stable &&
    margins.phaseMargin >= CRITERIA.phaseMarginDeg &&
    metrics.overshootPct <= CRITERIA.overshootPct;
  const rapidityOk =
    Number.isFinite(metrics.riseTime) &&
    metrics.riseTime <= CRITERIA.riseTime &&
    metrics.settlingTime <= CRITERIA.settlingTime;

  return [
    {
      key: 'precision',
      label: 'Précision',
      ok: precisionOk,
      detail: `erreur ${fmt(metrics.staticErrorPct, 1)} % (max ${fmt(CRITERIA.staticErrorPct, 0)} %)`,
      effect: precisionOk
        ? 'distance et azimut restent justes'
        : `distance faussée de ${fmt(impact.rangePct, 0)} %, azimut décalé de ${fmt(impact.azBiasDeg, 0)}°`,
      hint: precisionOk ? '' : 'P ou PD ne peut pas annuler l’écart : passez en PI ou PID.',
    },
    {
      key: 'stabilite',
      label: 'Stabilité',
      ok: stabilityOk,
      detail: `marge de phase ${fmt(margins.phaseMargin, 0)}° (min ${fmt(CRITERIA.phaseMarginDeg, 0)}°) · dépassement ${fmt(metrics.overshootPct, 0)} % (max ${fmt(CRITERIA.overshootPct, 0)} %)`,
      effect: stabilityOk
        ? 'les échos restent nets'
        : `échos dispersés de ±${fmt(impact.azJitterDeg, 0)}° : coordonnées fausses`,
      hint: stabilityOk
        ? ''
        : !margins.stable
          ? 'la boucle oscille : baissez K1 ou augmentez Ti.'
          : margins.phaseMargin < CRITERIA.phaseMarginDeg
            ? 'marge de phase trop faible : baissez K1.'
            : 'trop de dépassement : augmentez Td.',
    },
    {
      key: 'rapidite',
      label: 'Rapidité',
      ok: rapidityOk,
      detail: `montée ${fmt(metrics.riseTime, 2)} s (max ${fmt(CRITERIA.riseTime, 2)} s) · réponse à 5 % ${fmt(metrics.settlingTime, 2)} s (max ${fmt(CRITERIA.settlingTime, 2)} s)`,
      effect: rapidityOk
        ? 'la détection arrive au premier tour'
        : `détection retardée de ${fmt(impact.delayS, 1)} s`,
      hint: rapidityOk ? '' : 'trop lent : baissez Ti, et K1 si la boucle oscille.',
    },
  ];
}

/**
 * Effet du réglage de l'asservissement sur les mesures du radar.
 * Le gisement et la distance sont lus sur l'antenne : une antenne imprécise,
 * lente ou instable fausse les deux et retarde la détection.
 */
export function servoImpact(cfg: ControlConfig): ServoImpact {
  const metrics = simulateLoop(cfg, 'step').metrics;
  const margins = bodeMargins(cfg);
  const errorPct = metrics.divergent ? 100 : metrics.staticErrorPct;
  // en dessous de 15° de marge de phase, la boucle oscille en pratique
  const unstable = metrics.divergent || !margins.stable || margins.phaseMargin < 15;

  const azBiasDeg = clamp(errorPct * 0.6, 0, 15);
  const azJitterDeg = unstable
    ? clamp(8 + metrics.overshootPct * 0.15, 8, 20)
    : margins.phaseMargin < CRITERIA.phaseMarginDeg
      ? 2.5
      : 0.3;
  const rangePct = clamp(errorPct * 0.8, 0, 40);
  // Seule une antenne plus lente que le seuil de rapidité retarde les échos.
  const delayS = metrics.divergent ? 2 : clamp((metrics.settlingTime - CRITERIA.settlingTime) * 3, 0, 2);
  const precisionOk = errorPct <= CRITERIA.staticErrorPct;
  const rapidityOk = Number.isFinite(metrics.riseTime) && metrics.riseTime <= CRITERIA.riseTime;
  const state: ServoImpact['state'] = unstable
    ? 'instable'
    : !precisionOk || !rapidityOk || metrics.overshootPct > CRITERIA.overshootPct || delayS > 0
      ? 'degrade'
      : 'nominal';

  const faults: string[] = [];
  if (!precisionOk) faults.push(`distance fausse de ${fmt(rangePct, 0)} %, azimut décalé de ${fmt(azBiasDeg, 0)}°`);
  if (unstable) faults.push(`échos dispersés de ±${fmt(azJitterDeg, 0)}°`);
  else if (margins.phaseMargin < CRITERIA.phaseMarginDeg) faults.push(`échos dispersés de ±${fmt(azJitterDeg, 0)}°`);
  if (delayS > 0) faults.push(`détection retardée de ${fmt(delayS, 1)} s`);

  const prefix = unstable
    ? 'Antenne instable'
    : !precisionOk
      ? 'Antenne imprécise'
      : delayS > 0
        ? 'Antenne trop lente'
        : 'Antenne peu amortie';
  const note =
    faults.length === 0
      ? 'Antenne précise et stable : distance, azimut et délai de détection sont justes.'
      : `${prefix} : ${faults.join(' · ')}.`;

  return {
    state,
    label: state === 'instable' ? 'pointage instable' : state === 'degrade' ? 'pointage dégradé' : 'pointage nominal',
    azBiasDeg,
    azJitterDeg,
    rangePct,
    delayS,
    note,
  };
}
