import { useCallback, useEffect, useRef, useState } from 'react';
import {
  DEFAULT_CONFIG,
  RadarEngine,
  type RadarConfig,
  type RadarSnapshot,
} from '../lib/radar';

/**
 * Pilote le moteur radar : une boucle d'animation calcule la simulation et un
 * instantané est publié vers React à fréquence réduite (l'écran, lui, est
 * dessiné en continu directement depuis le moteur).
 */
export function useRadar() {
  const engineRef = useRef<RadarEngine | null>(null);
  if (!engineRef.current) engineRef.current = new RadarEngine(DEFAULT_CONFIG);
  const engine = engineRef.current;

  const [config, setConfigState] = useState<RadarConfig>({ ...DEFAULT_CONFIG });
  const [snapshot, setSnapshot] = useState<RadarSnapshot>(() => engine.snapshot());
  const [running, setRunning] = useState(true);
  const runningRef = useRef(true);

  useEffect(() => {
    let raf = 0;
    let last = performance.now();
    let lastPublish = 0;

    const loop = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (runningRef.current) {
        engine.step(dt);
        if (now - lastPublish > 110) {
          setSnapshot(engine.snapshot());
          lastPublish = now;
        }
      }
      raf = requestAnimationFrame(loop);
    };

    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  const setRunningSafe = useCallback(
    (value: boolean) => {
      runningRef.current = value;
      setRunning(value);
      setSnapshot(engine.snapshot());
    },
    [engine],
  );

  const updateConfig = useCallback(
    (patch: Partial<RadarConfig>) => {
      setConfigState((prev) => {
        const next = { ...prev, ...patch };
        engine.setConfig(next);
        return next;
      });
      setSnapshot(engine.snapshot());
    },
    [engine],
  );

  const reset = useCallback(() => {
    engine.reset();
    setSnapshot(engine.snapshot());
  }, [engine]);

  const spawn = useCallback(() => {
    engine.spawnMissile();
    setSnapshot(engine.snapshot());
  }, [engine]);

  const newAttack = useCallback(() => {
    engine.reset();
    engine.spawnMissile();
    engine.spawnMissile();
    engine.spawnMissile();
    setSnapshot(engine.snapshot());
  }, [engine]);

  return { engine, config, snapshot, running, setRunning: setRunningSafe, updateConfig, reset, spawn, newAttack };
}
