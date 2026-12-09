import { TAU, TAU_E, bodeMargins, hasIntegral, type ControlConfig } from '../lib/control';
import { THREAT_TYPES, detectionProbability, detectionRangeKm, type RadarConfig } from '../lib/radar';

const W = 560;
const H = 210;

const fr = (v: number, digits = 1): string => v.toFixed(digits).replace('.', ',');

function RangeChart({ config }: { config: RadarConfig }) {
  const left = 46;
  const right = 14;
  const top = 12;
  const bottom = 28;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const xMin = 0.01;
  const xMax = 2;
  const yMax = 150;

  const px = (v: number) => left + (Math.log10(v / xMin) / Math.log10(xMax / xMin)) * plotW;
  const py = (v: number) => top + plotH - (Math.min(v, yMax) / yMax) * plotH;

  const path: string[] = [];
  for (let i = 0; i <= 80; i++) {
    const rcs = Math.pow(10, Math.log10(xMin) + (i / 80) * (Math.log10(xMax) - Math.log10(xMin)));
    path.push(`${px(rcs).toFixed(1)},${py(detectionRangeKm(rcs, config)).toFixed(1)}`);
  }
  const current = detectionRangeKm(0.1, config);

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full" role="img" aria-label="Portée de détection selon la SER">
      {[0, 50, 100, 150].map((v) => (
        <g key={v}>
          <line x1={left} x2={W - right} y1={py(v)} y2={py(v)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />
          <text x={left - 6} y={py(v) + 3} textAnchor="end" className="fill-slate-400" fontSize={9}>
            {v}
          </text>
        </g>
      ))}
      {[0.01, 0.1, 1].map((v) => (
        <g key={v}>
          <line x1={px(v)} x2={px(v)} y1={top} y2={top + plotH} className="stroke-slate-100 dark:stroke-slate-800" strokeWidth={1} />
          <text x={px(v)} y={H - 10} textAnchor="middle" className="fill-slate-400" fontSize={9}>
            {v < 1 ? fr(v, 2) : '1'}
          </text>
        </g>
      ))}
      <polyline points={path.join(' ')} fill="none" className="stroke-indigo-500" strokeWidth={2} strokeLinejoin="round" />
      <line
        x1={left}
        x2={W - right}
        y1={py(current)}
        y2={py(current)}
        strokeDasharray="4 4"
        className="stroke-emerald-500/70"
        strokeWidth={1}
      />
      {THREAT_TYPES.map((t) => (
        <circle
          key={t.kind}
          cx={px(t.rcs)}
          cy={py(detectionRangeKm(t.rcs, config))}
          r={3}
          className="fill-amber-500"
        >
          <title>{`${t.kind} · ${fr(t.rcs, 2)} m² → ${fr(detectionRangeKm(t.rcs, config), 0)} km`}</title>
        </circle>
      ))}
      <text x={W - right} y={top + 10} textAnchor="end" className="fill-slate-400" fontSize={9}>
        SER (m²) →
      </text>
      <text x={left} y={top + 10} className="fill-slate-400" fontSize={9}>
        portée (km)
      </text>
    </svg>
  );
}

function PdChart({ config }: { config: RadarConfig }) {
  const left = 46;
  const right = 14;
  const top = 12;
  const bottom = 28;
  const plotW = W - left - right;
  const plotH = H - top - bottom;
  const xMin = -10;
  const xMax = 30;

  const px = (v: number) => left + ((v - xMin) / (xMax - xMin)) * plotW;
  const py = (v: number) => top + plotH - v * plotH;

  const path: string[] = [];
  for (let i = 0; i <= 100; i++) {
    const snr = xMin + (i / 100) * (xMax - xMin);
    path.push(`${px(snr).toFixed(1)},${py(detectionProbability(snr, config.thresholdDb)).toFixed(1)}`);
  }

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-1 w-full" role="img" aria-label="Probabilité de détection selon le SNR">
      {[0, 0.25, 0.5, 0.75, 1].map((v) => (
        <g key={v}>
          <line x1={left} x2={W - right} y1={py(v)} y2={py(v)} className="stroke-slate-200 dark:stroke-slate-700" strokeWidth={1} />
          <text x={left - 6} y={py(v) + 3} textAnchor="end" className="fill-slate-400" fontSize={9}>
            {v * 100}
          </text>
        </g>
      ))}
      {[0, 10, 20, 30].map((v) => (
        <g key={v}>
          <line x1={px(v)} x2={px(v)} y1={top} y2={top + plotH} className="stroke-slate-100 dark:stroke-slate-800" strokeWidth={1} />
          <text x={px(v)} y={H - 10} textAnchor="middle" className="fill-slate-400" fontSize={9}>
            {v}
          </text>
        </g>
      ))}
      <line
        x1={px(config.thresholdDb)}
        x2={px(config.thresholdDb)}
        y1={top}
        y2={top + plotH}
        strokeDasharray="4 4"
        className="stroke-amber-500/80"
        strokeWidth={1}
      />
      <polyline points={path.join(' ')} fill="none" className="stroke-indigo-500" strokeWidth={2} strokeLinejoin="round" />
      <text x={W - right} y={top + 10} textAnchor="end" className="fill-slate-400" fontSize={9}>
        SNR (dB) →
      </text>
      <text x={left} y={top + 10} className="fill-slate-400" fontSize={9}>
        Pd (%)
      </text>
    </svg>
  );
}

export default function AnalysisPage({ config, control }: { config: RadarConfig; control: ControlConfig }) {
  const margins = bodeMargins(control);
  const orderRows: [string, string][] = [
    ['Correcteur', control.mode],
    ['Ordre de la plante', '2 — pôles τe et τ'],
    ['Ordre équivalent', '1 — τe négligeable'],
    ['Classe boucle ouverte', hasIntegral(control.mode) ? '1 — un intégrateur' : '0 — pas d’intégrateur'],
    ['Pulsation de coupure', Number.isFinite(margins.wc) ? `${fr(margins.wc, 0)} rad/s` : '—'],
    ['Marge de phase', Number.isFinite(margins.phaseMargin) ? `${fr(margins.phaseMargin, 1)} °` : '∞'],
  ];
  const rows: [string, string][] = [
    ['Puissance relative', `${Math.round(config.power * 100)} %`],
    ['Seuil de détection', `${config.thresholdDb} dB`],
    ['Brouillage', `${config.jammingDb} dB`],
    ['SER de référence', '0,1 m²'],
    ['Portée associée', `${fr(detectionRangeKm(0.1, config))} km`],
    ['Tour d’antenne', `${fr(60 / config.sweepRpm, 2)} s`],
  ];

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="flex min-w-0 flex-col gap-3">
        <div className="card p-3">
          <h2 className="text-sm font-bold">Portée de détection selon la SER</h2>
          <p className="mb-1 text-[11px] text-slate-400">
            Seuil {config.thresholdDb} dB · puissance {Math.round(config.power * 100)} % · brouillage {config.jammingDb} dB.
            Les points orange sont les menaces du scénario.
          </p>
          <RangeChart config={config} />
        </div>

        <div className="card p-3">
          <h2 className="text-sm font-bold">Probabilité de détection</h2>
          <p className="mb-1 text-[11px] text-slate-400">
            Probabilité qu’un écho soit retenu lors d’un passage du faisceau, en fonction du SNR reçu.
          </p>
          <PdChart config={config} />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <div className="card p-3">
          <h2 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">Bilan de liaison</h2>
          <dl className="space-y-1.5 text-[11px]">
            {rows.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1 dark:border-slate-800">
                <dt className="text-slate-400">{label}</dt>
                <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{value}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="card p-3">
          <h2 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">Équation radar</h2>
          <pre className="overflow-x-auto rounded-lg bg-slate-950 px-3 py-2 font-mono text-[11px] leading-relaxed text-emerald-300">
{`SNR(R) = 10·log₁₀( K · P · σ / (R⁴ · J) )

K = 2,05 × 10⁹
P = puissance relative
σ = SER de la cible (m²)
R = distance (km)
J = facteur de brouillage`}
          </pre>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
            Modèle pédagogique : la constante K regroupe la puissance crête, le gain d’antenne, la longueur d’onde et les
            pertes. Le SNR décroît en 1/R⁴ : doubler la distance coûte 12 dB, soit un facteur 16 en puissance. Les portées
            affichées sont indicatives.
          </p>
        </div>

        <div className="card p-3">
          <h2 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
            Asservissement — ordre et classe
          </h2>
          <dl className="space-y-1.5 text-[11px]">
            {orderRows.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1 dark:border-slate-800">
                <dt className="text-slate-400">{label}</dt>
                <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-200">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
            La MCC a deux pôles : l’induit (τe = L/R = {fr(TAU_E * 1000, 2)} ms) et la mécanique (τ = {fr(TAU, 2)} s). τ
            est {fr(TAU / TAU_E, 0)} fois plus grande : le pôle électrique est à {fr(1 / TAU_E, 0)} rad/s, très au-dessus
            de ωc. Sa phase ne pèse que{' '}
            {Number.isFinite(margins.wc)
              ? `${fr((Math.atan(margins.wc * TAU_E) * 180) / Math.PI, 1)}° à ωc`
              : 'quelques degrés'}
            , donc aux basses fréquences la réponse se lit comme celle d’un premier ordre K/(1 + τs).
          </p>
          <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
            {hasIntegral(control.mode)
              ? 'L’intégrateur du correcteur ajoute un pôle à l’origine : la boucle ouverte est de classe 1, l’erreur statique est nulle et la rampe ne laisse qu’un traînage fini.'
              : 'Sans intégrateur, en P ou PD, la boucle ouverte reste de classe 0 : une erreur statique subsiste et le traînage sur rampe est infini.'}
          </p>
        </div>
      </div>
    </div>
  );
}
