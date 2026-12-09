import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG,
  RadarEngine,
  detectionProbability,
  detectionRangeKm,
  snrAt,
} from './radar';

describe('équation radar', () => {
  it('donne une portée utile réaliste pour une SER de 0,1 m²', () => {
    const range = detectionRangeKm(0.1, DEFAULT_CONFIG);
    expect(range).toBeGreaterThan(60);
    expect(range).toBeLessThan(75);
  });

  it('fait décroître le SNR de 12 dB quand la distance double', () => {
    const near = snrAt(20, 0.1, DEFAULT_CONFIG);
    const far = snrAt(40, 0.1, DEFAULT_CONFIG);
    expect(near - far).toBeCloseTo(12.04, 0);
  });

  it('réduit la portée quand le brouillage augmente', () => {
    const jammed = { ...DEFAULT_CONFIG, jammingDb: 10 };
    expect(detectionRangeKm(0.1, jammed)).toBeLessThan(detectionRangeKm(0.1, DEFAULT_CONFIG));
  });

  it('donne une probabilité de détection croissante avec le SNR', () => {
    expect(detectionProbability(30, 10)).toBeGreaterThan(detectionProbability(12, 10));
    expect(detectionProbability(16, 10)).toBeGreaterThan(0.5);
  });
});

describe('moteur de pistage', () => {
  it('détecte puis confirme une cible proche après deux tours de balayage', () => {
    const cfg = { ...DEFAULT_CONFIG, autoSpawn: false, sweepRpm: 30 };
    const engine = new RadarEngine(cfg);
    engine.missiles.push({
      id: 99,
      kind: 'Cible de test',
      x: 0,
      y: 10,
      vx: 0,
      vy: 0,
      speed: 1,
      rcs: 5,
      alt: 1000,
      born: 0,
    });

    for (let i = 0; i < 1400; i++) engine.step(0.005); // 7 s = 3,5 tours

    const track = engine.tracks.find((t) => t.missileId === 99);
    expect(track).toBeDefined();
    expect(track!.hits).toBeGreaterThanOrEqual(2);
    expect(track!.status).toBe('confirmee');
  });

  it('réinitialise temps, menaces et pistes', () => {
    const engine = new RadarEngine({ ...DEFAULT_CONFIG, autoSpawn: false });
    engine.spawnMissile();
    engine.step(1);
    engine.reset();
    expect(engine.missiles).toHaveLength(0);
    expect(engine.tracks).toHaveLength(0);
    expect(engine.time).toBe(0);
  });
});
