import { detectionRangeKm, type RadarConfig } from '../lib/radar';
import { SliderField, Switch } from './ui';

export default function Controls({
  config,
  onChange,
}: {
  config: RadarConfig;
  onChange: (patch: Partial<RadarConfig>) => void;
}) {
  const useful = detectionRangeKm(0.1, config);
  const usefulText = useful > config.maxRange ? `${useful.toFixed(0)} km (hors écran)` : `${useful.toFixed(1).replace('.', ',')} km`;

  return (
    <div className="card flex flex-col gap-3 p-3">
      <h2 className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">Réglages radar</h2>

      <section className="space-y-2.5">
        <h3 className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Écran</h3>
        <SliderField
          label="Portée"
          value={config.maxRange}
          min={30}
          max={150}
          step={5}
          display={String(config.maxRange)}
          unit=" km"
          onChange={(v) => onChange({ maxRange: v })}
        />
        <SliderField
          label="Gain d’affichage"
          value={config.gain}
          min={0}
          max={100}
          display={String(config.gain)}
          unit=" %"
          onChange={(v) => onChange({ gain: v })}
        />
      </section>

      <section className="space-y-2.5">
        <h3 className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Détection</h3>
        <SliderField
          label="Seuil de détection"
          value={config.thresholdDb}
          min={4}
          max={24}
          display={String(config.thresholdDb)}
          unit=" dB"
          onChange={(v) => onChange({ thresholdDb: v })}
        />
        <SliderField
          label="Puissance d’émission"
          value={Math.round(config.power * 100)}
          min={25}
          max={200}
          step={5}
          display={String(Math.round(config.power * 100))}
          unit=" %"
          onChange={(v) => onChange({ power: v / 100 })}
        />
        <SliderField
          label="Brouillage"
          value={config.jammingDb}
          min={0}
          max={30}
          display={String(config.jammingDb)}
          unit=" dB"
          onChange={(v) => onChange({ jammingDb: v })}
        />
      </section>

      <section className="space-y-2.5">
        <h3 className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Balayage</h3>
        <SliderField
          label="Vitesse de rotation"
          value={config.sweepRpm}
          min={6}
          max={30}
          display={String(config.sweepRpm)}
          unit=" tr/min"
          onChange={(v) => onChange({ sweepRpm: v })}
        />
      </section>

      <Switch
        label="Menaces automatiques"
        checked={config.autoSpawn}
        onChange={(v) => onChange({ autoSpawn: v })}
        size="md"
      />

      <p className="rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] leading-relaxed text-slate-500 dark:bg-slate-800/60 dark:text-slate-400">
        Portée utile pour une SER de 0,1 m² :<br />
        <b className="font-mono text-slate-700 dark:text-slate-200">{usefulText}</b>
      </p>
    </div>
  );
}
