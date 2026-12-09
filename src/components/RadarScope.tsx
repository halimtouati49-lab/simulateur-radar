import { useEffect, useRef } from 'react';
import { PROTECTED_RADIUS, TAU, type RadarConfig, type RadarEngine } from '../lib/radar';

const GREEN = '52, 211, 153';

/**
 * Écran PPI dessiné en continu (canvas) : anneaux de portée, gisements,
 * rémanence du faisceau, bruit de réception et échos des pistes.
 */
export default function RadarScope({ engine, config }: { engine: RadarEngine; config: RadarConfig }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;

    const frame = () => {
      const rect = wrap.getBoundingClientRect();
      const size = Math.max(240, Math.min(rect.width, rect.height || rect.width));
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const dots = Math.round(size * dpr);
      if (canvas.width !== dots) {
        canvas.width = dots;
        canvas.height = dots;
      }

      const w = size;
      const cx = w / 2;
      const cy = w / 2;
      const R = w / 2 - 16;
      const cfg = engine.config;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, w);

      const bg = ctx.createRadialGradient(cx, cy, 0, cx, cy, R);
      bg.addColorStop(0, '#071a13');
      bg.addColorStop(0.65, '#04120d');
      bg.addColorStop(1, '#020a07');
      ctx.fillStyle = bg;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.clip();

      // Bruit de réception : plus le gain et le brouillage montent, plus la
      // neige est dense.
      const noise = Math.round(30 + cfg.gain * 1.6 + cfg.jammingDb * 12);
      for (let i = 0; i < noise; i++) {
        const a = Math.random() * TAU;
        const r = Math.sqrt(Math.random()) * R;
        const alpha = 0.04 + Math.random() * (0.05 + cfg.jammingDb * 0.008);
        ctx.fillStyle = `rgba(${GREEN}, ${alpha.toFixed(3)})`;
        ctx.fillRect(cx + Math.sin(a) * r, cy - Math.cos(a) * r, 1.6, 1.6);
      }

      // Anneaux de portée.
      ctx.lineWidth = 1;
      for (let i = 1; i <= 4; i++) {
        const r = (R * i) / 4;
        ctx.strokeStyle = `rgba(${GREEN}, ${i === 4 ? 0.28 : 0.15})`;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, TAU);
        ctx.stroke();
        ctx.fillStyle = `rgba(${GREEN}, 0.45)`;
        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(`${Math.round((cfg.maxRange * i) / 4)} km`, cx + 8, cy - r + 11);
      }

      // Croix et graduations de gisement.
      ctx.strokeStyle = `rgba(${GREEN}, 0.09)`;
      ctx.beginPath();
      ctx.moveTo(cx, cy - R);
      ctx.lineTo(cx, cy + R);
      ctx.moveTo(cx - R, cy);
      ctx.lineTo(cx + R, cy);
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let deg = 0; deg < 360; deg += 10) {
        const a = (deg * Math.PI) / 180;
        const major = deg % 30 === 0;
        const inner = R - (major ? 8 : 4);
        ctx.strokeStyle = `rgba(${GREEN}, ${major ? 0.32 : 0.15})`;
        ctx.beginPath();
        ctx.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner);
        ctx.lineTo(cx + Math.sin(a) * R, cy - Math.cos(a) * R);
        ctx.stroke();
        if (major && deg % 180 !== 0) {
          ctx.fillStyle = `rgba(${GREEN}, 0.5)`;
          ctx.font = '9px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillText(String(deg).padStart(3, '0'), cx + Math.sin(a) * (R - 19), cy - Math.cos(a) * (R - 19));
        }
      }

      // Zone protégée.
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(4, (PROTECTED_RADIUS / cfg.maxRange) * R), 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);

      // Rémanence + faisceau.
      const ang = ((engine.sweep % TAU) + TAU) % TAU;
      const ca = ang - Math.PI / 2;
      const slices = 36;
      const span = 0.95;
      for (let i = 0; i < slices; i++) {
        const a0 = ca - ((i + 1) * span) / slices;
        const a1 = ca - (i * span) / slices;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, R, a0, a1);
        ctx.closePath();
        ctx.fillStyle = `rgba(${GREEN}, ${(0.13 * (1 - i / slices)).toFixed(3)})`;
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(110, 231, 183, 0.9)';
      ctx.lineWidth = 1.6;
      ctx.shadowColor = 'rgba(52, 211, 153, 0.9)';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.sin(ang) * R, cy - Math.cos(ang) * R);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Échos et pistes.
      const period = 60 / cfg.sweepRpm;
      const visible = engine.tracks.filter((t) => engine.time - t.lastSeen < period * 2.6 + 0.5);
      for (const t of visible) {
        const color = t.status === 'confirmee' ? '248, 113, 113' : '94, 234, 212';

        t.dots.forEach((d, i) => {
          const alpha = ((i + 1) / t.dots.length) * 0.45;
          ctx.fillStyle = `rgba(${color}, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(cx + (d.x / cfg.maxRange) * R, cy - (d.y / cfg.maxRange) * R, 1.8, 0, TAU);
          ctx.fill();
        });

        const tx = cx + (t.x / cfg.maxRange) * R;
        const ty = cy - (t.y / cfg.maxRange) * R;
        const vx = (t.vx * 3) / cfg.maxRange * R;
        const vy = (t.vy * 3) / cfg.maxRange * R;

        ctx.strokeStyle = `rgba(${color}, 0.55)`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(tx, ty);
        ctx.lineTo(tx + vx, ty - vy);
        ctx.stroke();

        ctx.shadowColor = `rgba(${color}, 0.9)`;
        ctx.shadowBlur = 14;
        ctx.fillStyle = `rgb(${color})`;
        ctx.beginPath();
        ctx.arc(tx, ty, t.status === 'confirmee' ? 4 : 3, 0, TAU);
        ctx.fill();
        ctx.shadowBlur = 0;

        ctx.strokeStyle = `rgba(${color}, 0.9)`;
        ctx.beginPath();
        const r = t.status === 'confirmee' ? 8 : 6.5;
        ctx.moveTo(tx - r, ty);
        ctx.lineTo(tx - 3.5, ty);
        ctx.moveTo(tx + 3.5, ty);
        ctx.lineTo(tx + r, ty);
        ctx.moveTo(tx, ty - r);
        ctx.lineTo(tx, ty - 3.5);
        ctx.moveTo(tx, ty + 3.5);
        ctx.lineTo(tx, ty + r);
        ctx.stroke();

        ctx.fillStyle = `rgba(${color}, 0.95)`;
        ctx.font = '10px ui-monospace, SFMono-Regular, Menlo, monospace';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(`P${t.id}`, tx + 10, ty - 6);

        // Vérité terrain : si l'antenne est mal réglée, l'écart entre la position
        // mesurée (écho) et la vraie position (croix grise) se voit d'un coup d'œil.
        const truth = engine.servo.state === 'nominal' ? undefined : engine.missiles.find((m) => m.id === t.missileId);
        if (truth) {
          const gx = cx + (truth.x / cfg.maxRange) * R;
          const gy = cy - (truth.y / cfg.maxRange) * R;
          ctx.setLineDash([2, 3]);
          ctx.strokeStyle = 'rgba(203, 213, 225, 0.65)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(gx, gy);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.beginPath();
          ctx.moveTo(gx - 4, gy);
          ctx.lineTo(gx + 4, gy);
          ctx.moveTo(gx, gy - 4);
          ctx.lineTo(gx, gy + 4);
          ctx.stroke();
          ctx.fillStyle = 'rgba(203, 213, 225, 0.8)';
          ctx.font = '8px ui-monospace, SFMono-Regular, Menlo, monospace';
          ctx.fillText('vérité', gx + 6, gy + 9);
        }
      }

      ctx.fillStyle = 'rgba(251, 191, 36, 0.9)';
      ctx.beginPath();
      ctx.arc(cx, cy, 2.5, 0, TAU);
      ctx.fill();

      ctx.restore();

      ctx.strokeStyle = `rgba(${GREEN}, 0.25)`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, TAU);
      ctx.stroke();

      raf = requestAnimationFrame(frame);
    };

    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [engine]);

  return (
    <div
      ref={wrapRef}
      className="relative mx-auto aspect-square w-full max-w-[660px] overflow-hidden rounded-xl border border-emerald-900/70 bg-[#020a07] shadow-inner"
    >
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <div className="pointer-events-none absolute left-2.5 top-2 font-mono text-[10px] uppercase tracking-wider text-emerald-300/60">
        PPI · 360°
      </div>
      <div className="pointer-events-none absolute right-2.5 top-2 font-mono text-[10px] text-emerald-300/60">
        PORTÉE {config.maxRange} km
      </div>
      <div className="pointer-events-none absolute bottom-2 left-2.5 font-mono text-[10px] text-emerald-300/60">
        BALAYAGE {config.sweepRpm} tr/min · {engine.servo.label.toUpperCase()}
      </div>
      <div className="pointer-events-none absolute bottom-2 right-2.5 font-mono text-[10px] text-emerald-300/60">
        SEUIL {config.thresholdDb} dB
      </div>
    </div>
  );
}
