import { useMemo, useState } from 'react';
import {
  DEFAULT_CONTROL,
  GAIN_RAD,
  GAIN_TRMIN,
  K2,
  MOTOR,
  TAU,
  TAU_DELAY,
  TAU_E,
  TAU_M,
  bodeMargins,
  evaluateCriteria,
  hasDerivative,
  hasIntegral,
  k1ForPrecision,
  openLoopBode,
  rampLagTheory,
  servoImpact,
  simulateLoop,
  staticErrorTheory,
  type BodePoint,
  type ControlConfig,
  type InputKind,
  type LoopSim,
  type Margins,
  type TracePoint,
} from '../lib/control';

const fr = (v: number, d = 1): string => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '∞');

const PRESETS: { label: string; cfg: ControlConfig; hint: string }[] = [
  { label: 'P seul', cfg: { mode: 'P', k1: 2, ti: 0.09, td: 0, a: 4, c: 500 }, hint: 'rapide mais erreur statique' },
  { label: 'PI', cfg: { mode: 'PI', k1: 2, ti: 0.09, td: 0, a: 4, c: 500 }, hint: 'annule l’erreur statique mais dépassement' },
  { label: 'PD', cfg: { mode: 'PD', k1: 2, ti: 0.09, td: 0.4, a: 4, c: 500 }, hint: 'amortit sans annuler l’erreur statique' },
  { label: 'PID', cfg: { ...DEFAULT_CONTROL }, hint: 'réglage de l’écran D_Syn' },
  { label: 'Instable', cfg: { ...DEFAULT_CONTROL, k1: 15 }, hint: 'K1 trop grand : l’antenne oscille' },
];

function Led({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      role="img"
      aria-label={`${label} : ${ok ? 'critère atteint' : 'critère non atteint'}`}
      title={ok ? `${label} : critère atteint` : `${label} : critère non atteint`}
      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-full ${
        ok
          ? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.85)]'
          : 'bg-rose-500 shadow-[0_0_6px_rgba(244,63,94,0.85)]'
      }`}
    />
  );
}

function CriterionHeading({ ok, label, color }: { ok: boolean; label: string; color: string }) {
  return (
    <h3 className={`mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wide ${color}`}>
      <Led ok={ok} label={label} />
      {label}
      <span className="ml-auto font-semibold normal-case tracking-normal">{ok ? 'atteint' : 'non atteint'}</span>
    </h3>
  );
}

function GainSlider({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block">
      <div className="flex items-baseline justify-between gap-2">
        <span className="label-xs">{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-slate-600 dark:text-slate-300">
          {fr(value, 2)}
          {unit ? ` ${unit}` : ''}
        </span>
      </div>
      <input type="range" className="mt-1" min={min} max={max} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </label>
  );
}

function BlockDiagram({ cfg }: { cfg: ControlConfig }) {
  const kp = cfg.k1 * K2;
  return (
    <svg viewBox="0 0 660 214" className="mx-auto w-full max-w-3xl" role="img" aria-label="Schéma bloc de la boucle de vitesse du moteur d’antenne">
      <defs>
        <marker id="blk-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" className="fill-slate-500 dark:fill-slate-400" />
        </marker>
      </defs>

      <text x="8" y="28" className="fill-slate-500 dark:fill-slate-400" fontSize={10}>
        consigne de vitesse
      </text>
      <text x="10" y="68" className="fill-slate-700 dark:fill-slate-200" fontSize={13} fontWeight={700}>
        Nc
      </text>
      <text x="38" y="68" className="fill-slate-500 dark:fill-slate-400" fontSize={9}>
        tr/min
      </text>
      <line x1="30" y1="64" x2="54" y2="64" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth={1.5} markerEnd="url(#blk-arrow)" />

      <circle cx="68" cy="64" r="12" className="fill-white stroke-slate-500 dark:fill-slate-900 dark:stroke-slate-400" strokeWidth={1.5} />
      <text x="55" y="60" className="fill-slate-500 dark:fill-slate-400" fontSize={11}>+</text>
      <text x="55" y="82" className="fill-slate-500 dark:fill-slate-400" fontSize={11}>−</text>

      <line x1="80" y1="64" x2="102" y2="64" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth={1.5} markerEnd="url(#blk-arrow)" />
      <text x="91" y="56" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300" fontSize={11} fontWeight={600}>
        ε
      </text>

      <rect x="102" y="32" width="150" height="64" rx="8" className="fill-indigo-50 stroke-indigo-500 dark:fill-indigo-500/10" strokeWidth={1.5} />
      <text x="177" y="50" textAnchor="middle" className="fill-indigo-700 dark:fill-indigo-300" fontSize={12} fontWeight={700}>
        Correcteur PID
      </text>
      <text x="177" y="65" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400" fontSize={8.5}>
        K1·ε + (1/Ti)∫ε dt + Td·dε/dt
      </text>
      <text x="177" y="80" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400" fontSize={8.5}>
        dérivée filtrée par Td/a
      </text>

      <line x1="252" y1="64" x2="276" y2="64" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth={1.5} markerEnd="url(#blk-arrow)" />
      <text x="264" y="56" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300" fontSize={10} fontWeight={600}>
        Σ
      </text>

      <rect x="276" y="36" width="72" height="56" rx="8" className="fill-slate-50 stroke-slate-400 dark:fill-slate-800/60 dark:stroke-slate-500" strokeWidth={1.5} />
      <text x="312" y="56" textAnchor="middle" className="fill-slate-700 dark:fill-slate-200" fontSize={11} fontWeight={700}>
        K2
      </text>
      <text x="312" y="70" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400" fontSize={8.5}>
        0,005
      </text>
      <text x="312" y="81" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400" fontSize={8.5}>
        V/tr/min
      </text>

      <line x1="348" y1="64" x2="372" y2="64" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth={1.5} markerEnd="url(#blk-arrow)" />
      <text x="360" y="56" textAnchor="middle" className="fill-slate-600 dark:fill-slate-300" fontSize={10} fontWeight={600}>
        Sr
      </text>

      <rect x="372" y="32" width="184" height="64" rx="8" className="fill-emerald-50 stroke-emerald-600 dark:fill-emerald-500/10" strokeWidth={1.5} />
      <text x="464" y="50" textAnchor="middle" className="fill-emerald-700 dark:fill-emerald-300" fontSize={11} fontWeight={700}>
        MCC + charge + réducteur
      </text>
      <text x="464" y="64" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400" fontSize={8}>
        Ku·km·r / ((R + Lp)(Jp + f) + km²)
      </text>
      <text x="464" y="76" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400" fontSize={8}>
        R = {fr(MOTOR.r, 2)} Ω · L = {fr(MOTOR.l * 1000, 2)} mH · km = {fr(MOTOR.km * 1000, 1)} mN·m/A
      </text>
      <text x="464" y="88" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400" fontSize={8}>
        J = 3,5·10⁻⁴ kg·m² · f = 1,6·10⁻³ N·m·s/rad · r = {fr(MOTOR.reduction, 0)}
      </text>

      <line x1="556" y1="64" x2="614" y2="64" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth={1.5} markerEnd="url(#blk-arrow)" />
      <text x="626" y="68" className="fill-slate-700 dark:fill-slate-200" fontSize={13} fontWeight={700}>
        Nm
      </text>
      <text x="648" y="28" textAnchor="end" className="fill-slate-500 dark:fill-slate-400" fontSize={10}>
        vitesse d’antenne
      </text>

      <polyline points="586,64 586,166 68,166 68,78" fill="none" className="stroke-slate-500 dark:stroke-slate-400" strokeWidth={1.5} markerEnd="url(#blk-arrow)" />
      <text x="300" y="160" textAnchor="middle" className="fill-slate-500 dark:fill-slate-400" fontSize={10}>
        retour tachymétrique — codeur + interface capteur
      </text>

      <text x="10" y="192" className="fill-slate-400 dark:fill-slate-500" fontSize={8.5}>
        Plante du 2e ordre : τe = L/R = {fr(TAU_E * 1000, 2)} ms (prise en compte) · τm = J/f = {fr(TAU_M, 2)} s · τ = RJ/(Rf + km²) = {fr(TAU, 2)} s
      </text>
      <text x="10" y="205" className="fill-slate-400 dark:fill-slate-500" fontSize={8.5}>
        Boucle ouverte : K = {fr(GAIN_TRMIN, 0)} tr/min par volt ({fr(GAIN_RAD, 1)} rad/s par V) · interface ±24 V · boucle numérique à {fr(1 / TAU_DELAY / 1000, 1)} kHz (retard {fr(TAU_DELAY * 1000, 0)} ms) · Kp = K1·K2 = {fr(kp, 3)} V/tr/min
      </text>
    </svg>
  );
}

function ResponseChart({ sim }: { sim: LoopSim }) {
  const W = 620;
  const H = 240;
  const left = 48;
  const right = 14;
  const top = 16;
  const bottom = 30;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const xMax = Math.max(sim.xMax, 1e-3);
  const yMax =
    Math.max(1, ...sim.setpoint.map((p) => p.y), ...sim.output.map((p) => p.y)) * 1.1;
  const px = (t: number) => left + (Math.min(t, xMax) / xMax) * plotW;
  const py = (v: number) => top + plotH - (Math.max(0, Math.min(v, yMax)) / yMax) * plotH;
  const line = (pts: TracePoint[]) =>
    pts.map((p) => `${px(p.t).toFixed(1)},${py(p.y).toFixed(1)}`).join(' ');
  const rawStep = yMax / 5;
  const mag = Math.pow(10, Math.floor(Math.log10(Math.max(rawStep, 1))));
  const norm = rawStep / mag;
  const step = (norm <= 1.5 ? 1 : norm <= 3 ? 2 : norm <= 7 ? 5 : 10) * mag;
  const yTicks: number[] = [];
  for (let v = 0; v <= yMax; v += step) yTicks.push(v);
  const xTicks = [0, 0.25, 0.5, 0.75, 1].map((f) => f * xMax);
  const m = sim.metrics;
  const isStep = sim.kind === 'step';

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Réponse temporelle de la boucle de vitesse">
      {isStep && m.finalValue > 1 ? (
        <rect
          x={left}
          y={py(m.finalValue * 1.05)}
          width={plotW}
          height={Math.max(1, py(m.finalValue * 0.95) - py(m.finalValue * 1.05))}
          className="fill-emerald-500/10"
        />
      ) : null}

      {yTicks.map((v, i) => (
        <g key={`y${i}`}>
          <line x1={left} x2={W - right} y1={py(v)} y2={py(v)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />
          <text x={left - 6} y={py(v) + 3} textAnchor="end" className="fill-slate-400" fontSize={9}>
            {fr(v, 0)}
          </text>
        </g>
      ))}
      {xTicks.map((t, i) => (
        <g key={`x${i}`}>
          <line x1={px(t)} x2={px(t)} y1={top} y2={top + plotH} className="stroke-slate-100 dark:stroke-slate-800" strokeWidth={1} />
          <text x={px(t)} y={H - 10} textAnchor="middle" className="fill-slate-400" fontSize={9}>
            {fr(t, 2)}
          </text>
        </g>
      ))}

      {sim.ideal ? (
        <polyline points={line(sim.ideal)} fill="none" className="stroke-slate-300 dark:stroke-slate-600" strokeWidth={1.2} />
      ) : null}
      <polyline points={line(sim.setpoint)} fill="none" className="stroke-slate-400" strokeWidth={1.5} strokeDasharray="6 4" />
      <polyline
        points={line(sim.output)}
        fill="none"
        className="stroke-indigo-500"
        strokeWidth={sim.ideal ? 1.4 : 2.2}
        strokeLinejoin="round"
      />

      {isStep && Number.isFinite(m.settlingTime) && m.settlingTime < xMax ? (
        <g>
          <line
            x1={px(m.settlingTime)}
            x2={px(m.settlingTime)}
            y1={top}
            y2={top + plotH}
            strokeDasharray="3 3"
            className="stroke-emerald-500/80"
            strokeWidth={1}
          />
          <text
            x={px(m.settlingTime) + 4}
            y={top + 26}
            className="stroke-white fill-emerald-600 stroke-[3px] dark:stroke-slate-900 dark:fill-emerald-400"
            fontSize={9}
            paintOrder="stroke"
          >
            t5% = {fr(m.settlingTime, 3)} s
          </text>
        </g>
      ) : null}

      {!isStep && Number.isFinite(m.lagError) ? (
        <text x={W - right - 2} y={top + 10} textAnchor="end" className="fill-rose-600 dark:fill-rose-400" fontSize={9}>
          retard en fin de rampe : {fr(m.lagError, 0)} tr/min
        </text>
      ) : null}

      <text x={left} y={top - 4} className="fill-slate-400" fontSize={9}>
        Nm (tr/min)
      </text>
      <text x={W - right} y={top - 4} textAnchor="end" className="fill-slate-400" fontSize={9}>
        temps (s) →
      </text>
    </svg>
  );
}

function BodeGain({ points, margins }: { points: BodePoint[]; margins: Margins }) {
  const W = 620;
  const H = 200;
  const left = 44;
  const right = 14;
  const top = 14;
  const bottom = 26;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const lgMin = -1;
  const lgMax = 3;

  const px = (w: number) => left + ((Math.log10(w) - lgMin) / (lgMax - lgMin)) * plotW;
  const py = (g: number) => top + plotH - ((Math.max(-60, Math.min(g, 60)) + 60) / 120) * plotH;
  const poly = points.map((p) => `${px(p.w).toFixed(1)},${py(p.gainDb).toFixed(1)}`).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Diagramme de Bode en gain de la boucle ouverte">
      {[-60, -40, -20, 0, 20, 40, 60].map((g) => (
        <g key={g}>
          <line x1={left} x2={W - right} y1={py(g)} y2={py(g)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />
          <text x={left - 6} y={py(g) + 3} textAnchor="end" className="fill-slate-400" fontSize={9}>
            {g}
          </text>
        </g>
      ))}
      {[0.1, 1, 10, 100, 1000].map((w) => (
        <g key={w}>
          <line x1={px(w)} x2={px(w)} y1={top} y2={top + plotH} className="stroke-slate-100 dark:stroke-slate-800" strokeWidth={1} />
          <text x={px(w)} y={H - 9} textAnchor="middle" className="fill-slate-400" fontSize={9}>
            {fr(w, w < 1 ? 1 : 0)}
          </text>
        </g>
      ))}
      <line x1={left} x2={W - right} y1={py(0)} y2={py(0)} strokeDasharray="5 4" className="stroke-slate-400 dark:stroke-slate-500" strokeWidth={1} />
      <polyline points={poly} fill="none" className="stroke-indigo-500" strokeWidth={2.2} strokeLinejoin="round" />
      {Number.isFinite(margins.wc) && margins.wc <= 1000 ? (
        <g>
          <line x1={px(margins.wc)} x2={px(margins.wc)} y1={top} y2={top + plotH} strokeDasharray="3 3" className="stroke-amber-500" strokeWidth={1} />
          <circle cx={px(margins.wc)} cy={py(0)} r={3.5} className="fill-amber-500" />
          <text
            x={px(margins.wc) + 4}
            y={py(0) + 16}
            className="stroke-white fill-amber-600 stroke-[3px] dark:stroke-slate-900 dark:fill-amber-400"
            fontSize={9}
            paintOrder="stroke"
          >
            ωc = {fr(margins.wc, 1)} rad/s
          </text>
        </g>
      ) : null}
      <text x={left} y={top - 3} className="fill-slate-400" fontSize={9}>
        gain (dB)
      </text>
      <text x={W - right} y={top - 3} textAnchor="end" className="fill-slate-400" fontSize={9}>
        pulsation (rad/s) →
      </text>
    </svg>
  );
}

function BodePhase({ points, margins }: { points: BodePoint[]; margins: Margins }) {
  const W = 620;
  const H = 200;
  const left = 44;
  const right = 14;
  const top = 14;
  const bottom = 26;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const lgMin = -1;
  const lgMax = 3;

  const px = (w: number) => left + ((Math.log10(w) - lgMin) / (lgMax - lgMin)) * plotW;
  const py = (ph: number) => top + plotH - ((Math.max(-270, Math.min(ph, 0)) + 270) / 270) * plotH;
  const poly = points.map((p) => `${px(p.w).toFixed(1)},${py(p.phaseDeg).toFixed(1)}`).join(' ');
  const phaseAtWc = Number.isFinite(margins.wc) && margins.wc <= 1000
    ? points.reduce((best, p) => (Math.abs(p.w - margins.wc) < Math.abs(best.w - margins.wc) ? p : best), points[0])
    : null;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Diagramme de Bode en phase de la boucle ouverte">
      {[0, -90, -180, -270].map((ph) => (
        <g key={ph}>
          <line x1={left} x2={W - right} y1={py(ph)} y2={py(ph)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />
          <text x={left - 6} y={py(ph) + 3} textAnchor="end" className="fill-slate-400" fontSize={9}>
            {ph}°
          </text>
        </g>
      ))}
      {[0.1, 1, 10, 100, 1000].map((w) => (
        <g key={w}>
          <line x1={px(w)} x2={px(w)} y1={top} y2={top + plotH} className="stroke-slate-100 dark:stroke-slate-800" strokeWidth={1} />
          <text x={px(w)} y={H - 9} textAnchor="middle" className="fill-slate-400" fontSize={9}>
            {fr(w, w < 1 ? 1 : 0)}
          </text>
        </g>
      ))}
      <line x1={left} x2={W - right} y1={py(-180)} y2={py(-180)} strokeDasharray="5 4" className="stroke-rose-400/70" strokeWidth={1} />
      <polyline points={poly} fill="none" className="stroke-emerald-500" strokeWidth={2.2} strokeLinejoin="round" />
      {phaseAtWc ? (
        <g>
          <line x1={px(phaseAtWc.w)} x2={px(phaseAtWc.w)} y1={top} y2={top + plotH} strokeDasharray="3 3" className="stroke-amber-500" strokeWidth={1} />
          <circle cx={px(phaseAtWc.w)} cy={py(phaseAtWc.phaseDeg)} r={3.5} className="fill-amber-500" />
          <text
            x={px(phaseAtWc.w) + 4}
            y={py(phaseAtWc.phaseDeg) - 6}
            className="stroke-white fill-amber-600 stroke-[3px] dark:stroke-slate-900 dark:fill-amber-400"
            fontSize={9}
            paintOrder="stroke"
          >
            Mφ = {fr(margins.phaseMargin, 1)}°
          </text>
        </g>
      ) : null}
      <text x={left} y={top - 3} className="fill-slate-400" fontSize={9}>
        phase (°)
      </text>
      <text x={W - right} y={top - 3} textAnchor="end" className="fill-slate-400" fontSize={9}>
        pulsation (rad/s) →
      </text>
    </svg>
  );
}

export default function ControlPage({ cfg, onChange }: { cfg: ControlConfig; onChange: (cfg: ControlConfig) => void }) {
  const [kind, setKind] = useState<InputKind>('step');
  const [realistic, setRealistic] = useState(false);

  const step = useMemo(() => simulateLoop(cfg, 'step', { realistic }), [cfg, realistic]);
  const ramp = useMemo(() => simulateLoop(cfg, 'ramp', { amplitude: cfg.c, realistic }), [cfg, realistic]);
  const sim = kind === 'step' ? step : ramp;
  const bode = useMemo(() => openLoopBode(cfg), [cfg]);
  const margins = useMemo(() => bodeMargins(cfg), [cfg]);
  const impact = useMemo(() => servoImpact(cfg), [cfg]);
  const criteria = useMemo(() => evaluateCriteria(step.metrics, margins, impact), [step, margins, impact]);
  const crit = (key: 'precision' | 'stabilite' | 'rapidite') => criteria.find((c) => c.key === key)!;

  const set = (key: 'k1' | 'ti' | 'td' | 'a' | 'c') => (v: number) => onChange({ ...cfg, [key]: v });
  const lagTheory = rampLagTheory(cfg);
  const k1Needed = k1ForPrecision(1);

  const stableLabel = margins.stable ? 'stable' : 'instable';
  const stableClass = margins.stable
    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
    : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300';

  return (
    <div className="flex flex-col gap-3">
      <div className="card p-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-sm font-bold">Modèle du moteur d’antenne — boucle de vitesse</h2>
          <span className={`chip ${stableClass}`}>boucle {stableLabel}</span>
        </div>
        <p className="mb-1 text-[11px] text-slate-400">
          Fascicule TP « Automatique continue » (SYNUM 2) transposé à l’antenne : consigne Nc, correcteur PID,
          interface de puissance, moteur à courant continu et réducteur. La constante de temps électrique L/R
          n’est pas négligée : la plante est du 2e ordre, comme la machine réelle.
        </p>
        <BlockDiagram cfg={cfg} />
      </div>

      <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-3">
          <div className="card p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold">Réponse temporelle</h2>
              <div className="flex gap-1">
                {(
                  [
                    ['step', `Échelon ${fr(cfg.c, 0)} tr/min`],
                    ['ramp', 'Rampe 5 000 tr/min/s'],
                  ] as [InputKind, string][]
                ).map(([k, label]) => (
                  <button
                    key={k}
                    type="button"
                    className={`btn px-2 py-0.5 text-[10px] ${kind === k ? 'ring-1 ring-indigo-500 dark:ring-indigo-400' : ''}`}
                    onClick={() => setKind(k)}
                  >
                    {label}
                  </button>
                ))}
                <button
                  type="button"
                  className={`btn px-2 py-0.5 text-[10px] ${realistic ? 'ring-1 ring-emerald-500 dark:ring-emerald-400' : ''}`}
                  title="Vitesse lue sur un codeur 4096 points/tour, échantillonné à 100 Hz et bruité"
                  onClick={() => setRealistic((v) => !v)}
                >
                  {realistic ? 'Mesure réelle ✓' : 'Mesure réelle'}
                </button>
              </div>
            </div>
            <p className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-400">
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-4 rounded bg-indigo-500" /> {realistic ? 'mesure codeur' : 'vitesse Nm'}
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="inline-block h-0.5 w-4 rounded bg-slate-400" /> consigne
              </span>
              {sim.ideal ? (
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-0.5 w-4 rounded bg-slate-300 dark:bg-slate-600" /> modèle idéal
                </span>
              ) : null}
              {kind === 'step' ? (
                <span className="inline-flex items-center gap-1">
                  <span className="inline-block h-2 w-3 rounded bg-emerald-500/20" /> bande ±5 % du régime
                </span>
              ) : null}
            </p>
            <ResponseChart sim={sim} />
            <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
              {realistic
                ? 'Codeur 4096 points/tour lu à 100 Hz et bruité : d’où l’escalier. Le trait fin est le modèle continu. La loi de commande reste celle du TP.'
                : kind === 'step'
                  ? 'Échelon de consigne : la vitesse rejoint la consigne ; l’écart final mesure la précision.'
                  : 'Rampe de vitesse (essai de traînage) : l’intégrale garde un écart constant, le P seul laisse un retard qui grandit.'}
            </p>
          </div>

          <div className="card p-3">
            <h2 className="text-sm font-bold">Boucle ouverte — gain</h2>
            <p className="mb-1 text-[11px] text-slate-400">
              L(s) = C(s)·G(s) avec C(s) = K1·K2 [1 + 1/(Ti s) + Td s/(1 + Td s/a)]. La coupure à 0 dB donne ωc et la marge de phase.
            </p>
            <BodeGain points={bode} margins={margins} />
          </div>

          <div className="card p-3">
            <h2 className="text-sm font-bold">Boucle ouverte — phase</h2>
            <p className="mb-1 text-[11px] text-slate-400">
              La marge de phase Mφ se lit à ωc par rapport à −180° : plus elle est grande, plus le système est amorti.
            </p>
            <BodePhase points={bode} margins={margins} />
          </div>

          <div className="card p-3">
            <h2 className="mb-1 text-sm font-bold">Ordre et classe du système</h2>
            <dl className="space-y-1 text-[11px]">
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-400">Ordre de la plante</dt>
                <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">2 — pôles τe et τ</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-400">Ordre équivalent</dt>
                <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">1 — τe négligeable</dd>
              </div>
              <div className="flex items-baseline justify-between gap-2">
                <dt className="text-slate-400">Classe boucle ouverte</dt>
                <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                  {hasIntegral(cfg.mode) ? '1 — un intégrateur' : '0 — pas d’intégrateur'}
                </dd>
              </div>
            </dl>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
              La MCC a deux pôles : l’induit (τe = {fr(TAU_E * 1000, 2)} ms) et la mécanique (τ = {fr(TAU, 2)} s). τ est{' '}
              {fr(TAU / TAU_E, 0)} fois plus grande, donc le pôle électrique est à {fr(1 / TAU_E, 0)} rad/s, loin
              au-dessus de ωc = {Number.isFinite(margins.wc) ? `${fr(margins.wc, 0)} rad/s` : '—'}. Sa phase ne pèse que{' '}
              {Number.isFinite(margins.wc)
                ? `${fr((Math.atan(margins.wc * TAU_E) * 180) / Math.PI, 1)}° à ωc`
                : 'quelques degrés'}
              : aux basses fréquences la réponse se lit comme celle d’un premier ordre K/(1 + τs).
            </p>
            <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
              {hasIntegral(cfg.mode)
                ? 'L’intégrateur du correcteur ajoute un pôle à l’origine : la boucle ouverte est de classe 1, l’erreur statique est nulle et la rampe ne laisse qu’un traînage fini.'
                : 'Sans intégrateur la boucle ouverte reste de classe 0 : une erreur statique subsiste et le traînage sur rampe est infini.'}
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3">
          <div className="card p-3">
            <h2 className="mb-1 text-sm font-bold">Correcteur PID du SYNUM</h2>
            <div className="mb-2 flex flex-wrap gap-1">
              {PRESETS.map((p) => (
                <button key={p.label} type="button" className="btn px-2 py-1 text-[11px]" title={p.hint} onClick={() => onChange({ ...p.cfg })}>
                  {p.label}
                </button>
              ))}
            </div>
            <p className="mb-2 text-[10px] leading-relaxed text-slate-400">
              Structure active : <span className="font-semibold text-slate-600 dark:text-slate-300">{cfg.mode}</span> — sortie
              Sr = K2·(action P + action I + action D filtrée), K2 = {fr(K2, 3)} V/tr/min.
            </p>
            <div className="space-y-2">
              <GainSlider label="K1 — gain proportionnel" value={cfg.k1} min={0.1} max={20} step={0.1} onChange={set('k1')} />
              {hasIntegral(cfg.mode) ? (
                <GainSlider label="Ti — temps d’intégration" value={cfg.ti} min={0.02} max={2} step={0.01} unit="s" onChange={set('ti')} />
              ) : null}
              {hasDerivative(cfg.mode) ? (
                <>
                  <GainSlider label="Td — temps de dérivation" value={cfg.td} min={0} max={1} step={0.02} unit="s" onChange={set('td')} />
                  <GainSlider label="a — filtre de la dérivée" value={cfg.a} min={1} max={20} step={1} onChange={set('a')} />
                </>
              ) : null}
              <GainSlider label="C — consigne de vitesse" value={cfg.c} min={100} max={1000} step={50} unit="tr/min" onChange={set('c')} />
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
              K1 accélère mais laisse une erreur statique ; Ti l’annule au prix d’un dépassement ; Td amortit et accélère,
              le filtre a limitant le bruit haute fréquence (a = 4 sur la maquette).
            </p>
          </div>

          <div className="card p-3">
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-bold">Caractéristiques</h2>
              <span className="text-[10px] text-slate-400">seuils de la maquette</span>
            </div>

            <ul className="mb-2 space-y-1">
              {criteria.map((c) => (
                <li
                  key={c.key}
                  className={`flex gap-1.5 rounded-md border px-2 py-1 ${
                    c.ok
                      ? 'border-emerald-200 bg-emerald-50 dark:border-emerald-500/30 dark:bg-emerald-500/10'
                      : 'border-rose-200 bg-rose-50 dark:border-rose-500/30 dark:bg-rose-500/10'
                  }`}
                >
                  <span className="mt-0.5">
                    <Led ok={c.ok} label={c.label} />
                  </span>
                  <div className="min-w-0">
                    <div
                      className={`text-[11px] font-semibold ${
                        c.ok ? 'text-emerald-700 dark:text-emerald-300' : 'text-rose-700 dark:text-rose-300'
                      }`}
                    >
                      {c.label} — {c.ok ? 'atteint' : 'non atteint'}
                    </div>
                    <div className="font-mono text-[10px] leading-snug text-slate-500 dark:text-slate-400">{c.detail}</div>
                    <div className="text-[10px] leading-snug text-slate-500 dark:text-slate-400">
                      radar : {c.effect}
                    </div>
                  </div>
                </li>
              ))}
            </ul>

            <div className="mb-2 border-t border-slate-100 pt-2 dark:border-slate-800">
              <CriterionHeading ok={crit('precision').ok} label="Précision" color="text-indigo-600 dark:text-indigo-400" />
              <dl className="space-y-1 text-[11px]">
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Erreur statique ε∞</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{fr(step.metrics.staticErrorPct, 2)} %</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Erreur de traînage</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {Number.isFinite(lagTheory) ? `${fr(lagTheory, 0)} tr/min` : '∞'}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Gain statique Kf</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{fr(step.metrics.staticGain, 3)}</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Erreur si P seul</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{fr(staticErrorTheory(cfg.k1), 1)} %</dd>
                </div>
              </dl>
              <p className="mt-1 text-[10px] leading-relaxed text-slate-400">
                P seul ne peut pas annuler l’écart : la plante est de type 0, donc ε∞ = 100/(1 + K1·K2·K). Il faudrait
                K1 ≈ {fr(k1Needed, 0)} pour 1 %, un gain qui amplifierait le bruit du codeur. L’intégrale, de gain infini
                à ω = 0, annule l’écart sans ce gain.
              </p>
            </div>

            <div className="mb-2 border-t border-slate-100 pt-2 dark:border-slate-800">
              <CriterionHeading ok={crit('stabilite').ok} label="Stabilité" color="text-amber-600 dark:text-amber-400" />
              <dl className="space-y-1 text-[11px]">
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Marge de phase</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{fr(margins.phaseMargin, 1)} °</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Marge de gain</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {Number.isFinite(margins.gainMargin) ? `${fr(margins.gainMargin, 1)} dB` : '∞'}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Pôle électrique τe</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{fr(TAU_E * 1000, 2)} ms</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Retard de boucle</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{fr(TAU_DELAY * 1000, 0)} ms</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Dépassement D</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{fr(step.metrics.overshootPct, 1)} %</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Amortissement m</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {step.metrics.damping < 0.999 ? fr(step.metrics.damping, 2) : '≥ 1'}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Régime</dt>
                  <dd className="font-mono text-slate-700 dark:text-slate-200">{stableLabel}</dd>
                </div>
              </dl>
            </div>

            <div className="border-t border-slate-100 pt-2 dark:border-slate-800">
              <CriterionHeading ok={crit('rapidite').ok} label="Rapidité" color="text-emerald-600 dark:text-emerald-400" />
              <dl className="space-y-1 text-[11px]">
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Montée 10–90 %</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {Number.isFinite(step.metrics.riseTime) ? `${fr(step.metrics.riseTime, 3)} s` : '—'}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Réponse à 5 %</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{fr(step.metrics.settlingTime, 3)} s</dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Pulsation ω0</dt>
                  <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">
                    {Number.isFinite(step.metrics.omega0) ? `${fr(step.metrics.omega0, 1)} rad/s` : '—'}
                  </dd>
                </div>
                <div className="flex items-baseline justify-between gap-2">
                  <dt className="text-slate-400">Allure</dt>
                  <dd className="font-mono text-slate-700 dark:text-slate-200">{step.metrics.responseType}</dd>
                </div>
              </dl>
            </div>


          </div>
        </div>
      </div>
    </div>
  );
}
