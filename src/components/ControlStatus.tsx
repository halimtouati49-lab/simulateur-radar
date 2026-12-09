import type { Criterion } from '../lib/control';
import type { ServoImpact } from '../lib/radar';

/**
 * Bandeau de diagnostic de l'antenne, affiché au-dessus de l'écran radar :
 * trois voyants, l'effet sur les mesures, et pour chaque critère manqué le
 * réglage à corriger.
 */
export default function ControlStatus({
  criteria,
  impact,
  onOpen,
}: {
  criteria: Criterion[];
  impact: ServoImpact;
  onOpen: () => void;
}) {
  const failures = criteria.filter((c) => !c.ok);
  const tone =
    impact.state === 'instable'
      ? 'text-rose-600 dark:text-rose-400'
      : impact.state === 'degrade'
        ? 'text-amber-600 dark:text-amber-400'
        : 'text-emerald-600 dark:text-emerald-400';

  return (
    <div className="card mb-3 px-3 py-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Antenne · {impact.label}
        </span>
        {criteria.map((c) => (
          <span
            key={c.key}
            className={`chip ${
              c.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300'
            }`}
            title={c.detail}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${c.ok ? 'bg-emerald-500' : 'bg-rose-500'}`} />
            {c.label}
            <span className="font-normal opacity-70">{c.ok ? '✓' : '✗'}</span>
          </span>
        ))}
        <button type="button" className="btn ml-auto px-2 py-0.5 text-[10px]" onClick={onOpen}>
          Régler le PID
        </button>
      </div>

      <p className={`mt-1 text-[11px] leading-snug ${tone}`}>{impact.note}</p>

      {failures.length ? (
        <ul className="mt-0.5 space-y-0.5">
          {failures.map((f) => (
            <li key={f.key} className="text-[11px] leading-snug text-slate-500 dark:text-slate-400">
              <b className="text-slate-700 dark:text-slate-200">{f.label}</b> : {f.hint}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
