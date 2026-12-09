import { useEffect, useRef, useState, type ReactNode } from 'react';

const inputText = (v: number): string => {
  if (!Number.isFinite(v)) return '';
  return String(Number(v.toPrecision(6)));
};

export interface NumFieldProps {
  label: string;
  value: number;
  onChange: (v: number) => void;
  unit?: string;
  min?: number;
  max?: number;
  width?: string;
  title?: string;
  factor?: number;
  digits?: string;
}

/** Champ numérique compact (accepte la virgule décimale). */
export function NumField({ label, value, onChange, unit, min, max, width = 'w-[66px]', title, factor = 1 }: NumFieldProps) {
  const [text, setText] = useState(inputText(value / factor));
  const [editing, setEditing] = useState(false);
  const ref = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!editing) setText(inputText(value / factor));
  }, [value, factor, editing]);

  const commit = (raw: string) => {
    const parsed = parseFloat(raw.replace(',', '.'));
    if (Number.isFinite(parsed)) {
      let v = parsed;
      if (min !== undefined) v = Math.max(min, v);
      if (max !== undefined) v = Math.min(max, v);
      onChange(v * factor);
      setText(inputText(v));
    } else {
      setText(inputText(value / factor));
    }
  };

  return (
    <label className="flex items-center justify-between gap-1.5" title={title}>
      <span className="label-xs whitespace-nowrap">{label}</span>
      <span className="flex items-center gap-1">
        <input
          ref={ref}
          type="text"
          inputMode="decimal"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onFocus={() => setEditing(true)}
          onBlur={(e) => {
            setEditing(false);
            commit(e.target.value);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              commit((e.target as HTMLInputElement).value);
              (e.target as HTMLInputElement).blur();
            }
          }}
          className={`field ${width} text-right`}
        />
        {unit ? <span className="w-10 shrink-0 text-[10px] leading-tight text-slate-400">{unit}</span> : null}
      </span>
    </label>
  );
}

export function SliderField({
  label,
  value,
  onChange,
  min,
  max,
  step,
  display,
  unit = '%',
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  display?: string;
  unit?: string;
}) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between">
        <span className="label-xs">{label}</span>
        <span className="text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
          {display ?? value}
          {unit}
        </span>
      </div>
      <input type="range" min={min} max={max} step={step ?? 1} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </div>
  );
}

export function Switch({
  label,
  checked,
  onChange,
  title,
  size = 'sm',
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  title?: string;
  size?: 'sm' | 'md';
}) {
  const md = size === 'md';
  return (
    <button
      type="button"
      title={title}
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className={`flex items-center gap-2 rounded-lg border font-medium transition ${
        md ? 'px-2.5 py-1.5 text-xs' : 'gap-1.5 px-1.5 py-1 text-[11px]'
      } ${
        checked
          ? 'border-indigo-500/40 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
          : 'border-slate-200 bg-white text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
      }`}
    >
      <span className={`relative shrink-0 rounded-full transition ${md ? 'h-3.5 w-6' : 'h-3 w-5'} ${checked ? 'bg-indigo-500' : 'bg-slate-300 dark:bg-slate-600'}`}>
        <span
          className={`absolute top-0.5 h-2 w-2 rounded-full bg-white transition-all ${checked ? (md ? 'left-3.5' : 'left-2.5') : 'left-0.5'}`}
        />
      </span>
      {label}
    </button>
  );
}

export function ToggleButton({
  label,
  active,
  onClick,
  title,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      title={title}
      onClick={onClick}
      className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
        active
          ? 'border-transparent bg-indigo-600 text-white shadow-sm'
          : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
      }`}
    >
      {label}
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
}: {
  options: { value: T; label: string; title?: string }[];
  value: T;
  onChange: (v: T) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800/70">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`rounded-[6px] font-medium transition ${
            size === 'sm' ? 'px-2 py-0.5 text-[11px]' : 'px-3 py-1.5 text-xs'
          } ${
            value === o.value
              ? 'bg-white text-indigo-700 shadow-sm dark:bg-slate-900 dark:text-indigo-300'
              : 'text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Block({
  title,
  x,
  y,
  w,
  h,
  children,
  live,
  tone = 'indigo',
}: {
  title: string;
  x: number;
  y: number;
  w: number;
  h: number;
  children: ReactNode;
  live?: ReactNode;
  tone?: 'indigo' | 'emerald' | 'amber' | 'sky' | 'slate';
}) {
  const tones: Record<string, string> = {
    indigo: 'border-t-indigo-500',
    emerald: 'border-t-emerald-500',
    amber: 'border-t-amber-500',
    sky: 'border-t-sky-500',
    slate: 'border-t-slate-400',
  };
  return (
    <div className={`absolute flex flex-col rounded-xl border border-t-[3px] border-slate-200 bg-white p-2.5 shadow-sm dark:border-slate-700 dark:bg-slate-900 ${tones[tone]}`} style={{ left: x, top: y, width: w, height: h }}>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="text-[11px] font-bold uppercase tracking-wide text-slate-600 dark:text-slate-300">{title}</h3>
        {live ? <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-slate-600 dark:bg-slate-800 dark:text-slate-300">{live}</span> : null}
      </div>
      <div className="flex flex-1 flex-col gap-1.5 overflow-hidden">{children}</div>
    </div>
  );
}

export function LiveValue({ label, value, unit, color }: { label: string; value: string; unit?: string; color?: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <span className="label-xs">{label}</span>
      <span className="font-mono text-xs tabular-nums" style={color ? { color } : undefined}>
        {value} {unit ? <span className="text-[10px] text-slate-400">{unit}</span> : null}
      </span>
    </div>
  );
}
