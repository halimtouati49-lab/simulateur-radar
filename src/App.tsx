import { useEffect, useMemo, useState } from 'react';
import AnalysisPage from './components/AnalysisPage';
import ControlPage from './components/ControlPage';
import ControlStatus from './components/ControlStatus';
import Controls from './components/Controls';
import RadarScope from './components/RadarScope';
import TracksPage from './components/TracksPage';
import Tutorial from './components/Tutorial';
import { useRadar } from './hooks/useRadar';
import { useTheme } from './hooks/useTheme';
import {
  DEFAULT_CONTROL,
  bodeMargins,
  evaluateCriteria,
  servoImpact,
  simulateLoop,
  type ControlConfig,
} from './lib/control';
import { formatDuration } from './lib/radar';

type Tab = 'scope' | 'pistes' | 'analyse' | 'boucle';

const TABS: { id: Tab; label: string }[] = [
  { id: 'scope', label: 'Écran radar' },
  { id: 'pistes', label: 'Pistes' },
  { id: 'analyse', label: 'Analyse' },
  { id: 'boucle', label: 'Asservissement' },
];

export default function App() {
  const radar = useRadar();
  const { dark, toggle } = useTheme();
  const [tab, setTab] = useState<Tab>('scope');
  const [tutoOpen, setTutoOpen] = useState<boolean>(() => localStorage.getItem('radarm-tuto-seen') !== '1');
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [controlCfg, setControlCfg] = useState<ControlConfig>({ ...DEFAULT_CONTROL });

  // Diagnostic partagé : la configuration du PID alimente aussi l'écran radar.
  const impact = useMemo(() => servoImpact(controlCfg), [controlCfg]);
  const controlCriteria = useMemo(
    () => evaluateCriteria(simulateLoop(controlCfg, 'step').metrics, bodeMargins(controlCfg), impact),
    [controlCfg, impact],
  );

  // Le moteur radar mesure avec les défauts de l'antenne en cours de réglage.
  useEffect(() => {
    radar.engine.setServo(impact);
  }, [radar.engine, impact]);

  const closeTuto = () => {
    setTutoOpen(false);
    localStorage.setItem('radarm-tuto-seen', '1');
  };

  const snap = radar.snapshot;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/85 backdrop-blur dark:border-slate-800 dark:bg-slate-950/85">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-3 px-4 py-2">
          <div className="flex items-center gap-2">
            <div className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-emerald-500 to-sky-600 text-sm font-black text-white shadow-sm">
              R
            </div>
            <div className="leading-tight">
              <h1 className="text-sm font-bold tracking-tight">RADAR-M</h1>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">Détection et pistage de missiles · site protégé</p>
            </div>
          </div>

          <nav className="ml-auto flex items-center gap-1 rounded-lg bg-slate-100 p-0.5 dark:bg-slate-800/70">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`rounded-[6px] px-3 py-1.5 text-xs font-medium transition ${
                  tab === t.id
                    ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300'
                    : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>

          <button type="button" className="btn px-2.5" onClick={() => setTutoOpen(true)} title="Revoir le tutoriel">
            ? Tuto
          </button>

          <button
            type="button"
            className="btn px-2"
            onClick={toggle}
            title={dark ? 'Passer en thème clair' : 'Passer en thème sombre'}
            aria-label="Basculer le thème"
          >
            {dark ? '☀' : '☾'}
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 pb-12 pt-3">
        <div className="card mb-3 flex flex-wrap items-center gap-2 px-3 py-2">
          <button
            type="button"
            className={`btn ${radar.running ? '' : 'btn-primary'}`}
            onClick={() => radar.setRunning(!radar.running)}
            title={radar.running ? 'Figer la simulation' : 'Reprendre la simulation'}
          >
            {radar.running ? '❚❚ Pause' : '▶ Reprendre'}
          </button>
          <button type="button" className="btn" onClick={radar.newAttack} title="Réinitialise et lance trois missiles">
            Nouvelle attaque
          </button>
          <button type="button" className="btn" onClick={radar.spawn}>
            + Missile
          </button>
          <button type="button" className="btn" onClick={radar.reset}>
            RAZ
          </button>

          <div className="mx-1 hidden h-6 w-px bg-slate-200 sm:block dark:bg-slate-700" />

          <span className="chip border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            Menaces <b className="tabular-nums">{snap.threats}</b>
          </span>
          <span className="chip border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <span className="h-1.5 w-1.5 rounded-full bg-teal-500" />
            Détectées <b className="tabular-nums">{snap.detections}</b>
          </span>
          <span className="chip border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
            Confirmées <b className="tabular-nums">{snap.confirmed}</b>
          </span>
          {snap.alerts > 0 ? (
            <span className="chip border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/10 dark:text-rose-300">
              {snap.alerts} alerte(s)
            </span>
          ) : null}

          {radar.config.autoSpawn && snap.nextSpawnIn >= 0 ? (
            <span className="hidden text-[10px] text-slate-400 sm:inline">
              prochaine menace dans {Math.ceil(snap.nextSpawnIn)} s
            </span>
          ) : null}

          <span className="ml-auto font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            T+{formatDuration(snap.time)}
          </span>
        </div>

        {tab === 'scope' && (
          <>
          <ControlStatus criteria={controlCriteria} impact={impact} onOpen={() => setTab('boucle')} />
          <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="card flex min-w-0 items-start justify-center p-2 sm:p-3">
              <RadarScope engine={radar.engine} config={radar.config} />
            </div>
            <div className="flex min-w-0 flex-col gap-3">
              <Controls config={radar.config} onChange={radar.updateConfig} />
              <div className="card p-3 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                <h2 className="mb-1 text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Lecture de l’écran
                </h2>
                <p>
                  Le faisceau tourne à {radar.config.sweepRpm} tr/min. Chaque point lumineux est un écho ; une piste devient{' '}
                  <b className="text-rose-600 dark:text-rose-400">confirmée</b> après deux échos. Un écho est mesuré par
                  l’antenne : si l’asservissement est mauvais, sa position affichée s’écarte de la vraie (croix grise).
                </p>
              </div>
            </div>
          </div>
          </>
        )}

        {tab === 'pistes' && <TracksPage snapshot={snap} selectedId={selectedId} onSelect={setSelectedId} />}
        {tab === 'analyse' && <AnalysisPage config={radar.config} control={controlCfg} />}
        {tab === 'boucle' && <ControlPage cfg={controlCfg} onChange={setControlCfg} />}

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3 text-[11px] text-slate-400 dark:border-slate-800">
          <p>
            PPI 360° · équation radar en 1/R⁴ · pistes confirmées après 2 échos · zone protégée 4 km.
          </p>
          <p>
            {snap.tracks.length} piste(s) · {snap.threats} menace(s) · balayage {radar.config.sweepRpm} tr/min
          </p>
        </footer>
      </main>

      <Tutorial open={tutoOpen} onClose={closeTuto} />
    </div>
  );
}
