import { formatDuration, type RadarSnapshot, type Track } from '../lib/radar';

const STATUS: Record<Track['status'], { label: string; cls: string }> = {
  detectee: { label: 'Détectée', cls: 'bg-teal-500/10 text-teal-700 ring-1 ring-teal-500/30 dark:text-teal-300' },
  confirmee: { label: 'Confirmée', cls: 'bg-rose-500/10 text-rose-700 ring-1 ring-rose-500/30 dark:text-rose-300' },
  perdue: { label: 'Perdue', cls: 'bg-slate-500/10 text-slate-500 ring-1 ring-slate-400/30' },
};

const fmt1 = (v: number): string => v.toFixed(1).replace('.', ',');
const fmt2 = (v: number): string => v.toFixed(2).replace('.', ',');
const bearing = (az: number): string => String(Math.round((az * 180) / Math.PI) % 360).padStart(3, '0');

function StatusChip({ status }: { status: Track['status'] }) {
  const meta = STATUS[status];
  return <span className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${meta.cls}`}>{meta.label}</span>;
}

export default function TracksPage({
  snapshot,
  selectedId,
  onSelect,
}: {
  snapshot: RadarSnapshot;
  selectedId: number | null;
  onSelect: (id: number) => void;
}) {
  const tracks = [...snapshot.tracks].sort((a, b) => a.range - b.range);
  const selected = tracks.find((t) => t.id === selectedId) ?? tracks[0];

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="card min-w-0 p-3">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Pistes radar</h2>
          <span className="text-[11px] text-slate-400">
            {tracks.length} piste(s) en mémoire · {snapshot.threats} menace(s) active(s)
          </span>
        </div>

        {tracks.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">
            Aucune piste. Lancez une attaque ou attendez la prochaine menace.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wide text-slate-400">
                <tr>
                  <th className="py-1 pr-2 font-semibold">Piste</th>
                  <th className="py-1 pr-2 font-semibold">Menace</th>
                  <th className="py-1 pr-2 font-semibold">Distance</th>
                  <th className="py-1 pr-2 font-semibold">Azimut</th>
                  <th className="py-1 pr-2 font-semibold">Vitesse</th>
                  <th className="py-1 pr-2 font-semibold">SER</th>
                  <th className="py-1 pr-2 font-semibold">SNR</th>
                  <th className="py-1 font-semibold">Statut</th>
                </tr>
              </thead>
              <tbody>
                {tracks.map((t) => (
                  <tr
                    key={t.id}
                    onClick={() => onSelect(t.id)}
                    className={`cursor-pointer border-t border-slate-100 dark:border-slate-800 ${
                      selected?.id === t.id
                        ? 'bg-indigo-50/70 dark:bg-indigo-500/10'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <td className="py-1.5 pr-2 font-mono font-semibold">P{t.id}</td>
                    <td className="py-1.5 pr-2">{t.kind}</td>
                    <td className="py-1.5 pr-2 font-mono tabular-nums">{fmt1(t.range)} km</td>
                    <td className="py-1.5 pr-2 font-mono tabular-nums">{bearing(t.azimuth)}°</td>
                    <td className="py-1.5 pr-2 font-mono tabular-nums">{fmt1(t.speed)} km/s</td>
                    <td className="py-1.5 pr-2 font-mono tabular-nums">{fmt2(t.rcs)} m²</td>
                    <td className="py-1.5 pr-2 font-mono tabular-nums">{fmt1(t.snr)} dB</td>
                    <td className="py-1.5">
                      <StatusChip status={t.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3">
        {selected ? (
          <div className="card p-3">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">Détail de la piste</h2>
              <StatusChip status={selected.status} />
            </div>
            <div className="font-mono text-2xl font-bold">P{selected.id}</div>
            <p className="mb-2 text-xs text-slate-500 dark:text-slate-400">{selected.kind}</p>

            <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
              {[
                ['Distance', `${fmt1(selected.range)} km`],
                ['Azimut', `${bearing(selected.azimuth)}°`],
                ['Vitesse', `${fmt1(selected.speed)} km/s`],
                ['Altitude', `${(selected.alt / 1000).toFixed(0)} km`],
                ['SER', `${fmt2(selected.rcs)} m²`],
                ['SNR reçu', `${fmt1(selected.snr)} dB`],
                ['Échos', String(selected.hits)],
                ['Impact estimé', `${Math.max(1, Math.round(selected.range / selected.speed))} s`],
              ].map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1 dark:border-slate-800">
                  <dt className="text-slate-400">{label}</dt>
                  <dd className="font-mono tabular-nums">{value}</dd>
                </div>
              ))}
            </dl>

            <p className="mt-2 text-[10px] leading-relaxed text-slate-400">
              Une piste est confirmée après deux échos. Le temps d’impact suppose une trajectoire directe vers le centre.
            </p>
          </div>
        ) : (
          <div className="card p-3 text-xs text-slate-400">
            Sélectionnez une piste pour afficher son dossier de poursuite.
          </div>
        )}

        <div className="card flex min-h-[200px] flex-col p-3">
          <h2 className="mb-2 text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">Journal</h2>
          <div className="flex-1 space-y-1.5 overflow-y-auto pr-1 text-[11px]">
            {snapshot.events.length === 0 ? (
              <p className="text-slate-400">Aucun événement.</p>
            ) : (
              snapshot.events.map((e) => (
                <div key={e.id} className="flex gap-2 leading-snug">
                  <span className="shrink-0 font-mono text-slate-400">{formatDuration(e.time)}</span>
                  <span
                    className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                      e.level === 'critique' ? 'bg-rose-500' : e.level === 'alerte' ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                  />
                  <span className="text-slate-600 dark:text-slate-300">{e.text}</span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
