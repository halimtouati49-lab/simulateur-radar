import { useEffect, useState } from 'react';

const STEPS: { title: string; body: string[] }[] = [
  {
    title: 'Un écran de veille',
    body: [
      'Le radar tourne en permanence : le trait lumineux est le faisceau de l’antenne, qui balaie 360° à la vitesse choisie (tr/min).',
      'Les cercles indiquent la portée en kilomètres, les graduations donnent le gisement (000° = nord). Le cercle orange en pointillés est la zone protégée.',
    ],
  },
  {
    title: 'Ce que le radar voit',
    body: [
      'Une menace n’apparaît que si le faisceau l’a traversée ET si son écho dépasse le seuil de détection. Un missile trop lointain, trop petit (faible SER) ou noyé dans le brouillage reste invisible.',
      'Chaque écho laisse une petite traînée : on voit la cible avancer d’un tour d’antenne à l’autre.',
    ],
  },
  {
    title: 'De l’écho à la piste',
    body: [
      'Un premier écho crée une piste « détectée » (cyan). Deux échos suffisent à la confirmer : elle passe en rouge et déclenche une alerte sous 20 km.',
      'Ouvrez l’onglet « Pistes » pour lire distance, azimut, vitesse, SER, SNR et temps d’impact estimé, et suivre le journal des événements.',
    ],
  },
  {
    title: 'Régler le radar',
    body: [
      'Portée : l’échelle de l’écran. Gain : luminosité du bruit de réception, sans effet sur la détection.',
      'Seuil : monter le seuil élimine les faux échos mais réduit la portée. Puissance et brouillage modifient directement le SNR. Coupez « Menaces automatiques » pour travailler un scénario calme.',
    ],
  },
  {
    title: 'Analyser et s’entraîner',
    body: [
      'L’onglet « Analyse » trace la portée de détection selon la SER et la probabilité de détection selon le SNR.',
      '« Nouvelle attaque » relance un scénario de trois missiles. Essayez de régler le radar pour les détecter le plus tôt possible sans saturer l’écran de bruit.',
    ],
  },
];

export default function Tutorial({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    if (open) setStep(0);
  }, [open]);

  if (!open) return null;

  const current = STEPS[step];
  const last = step === STEPS.length - 1;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
      role="presentation"
    >
      <div
        className="card w-full max-w-lg p-5"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Tutoriel radar"
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono text-[10px] uppercase tracking-widest text-emerald-600 dark:text-emerald-400">
            Tutoriel · {step + 1}/{STEPS.length}
          </span>
          <button type="button" className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-200" onClick={onClose}>
            Fermer
          </button>
        </div>

        <h2 className="mb-2 text-lg font-bold">{current.title}</h2>
        <div className="space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
          {current.body.map((p) => (
            <p key={p}>{p}</p>
          ))}
        </div>

        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex gap-1.5">
            {STEPS.map((s, i) => (
              <button
                key={s.title}
                type="button"
                aria-label={`Étape ${i + 1}`}
                onClick={() => setStep(i)}
                className={`h-1.5 rounded-full transition-all ${i === step ? 'w-5 bg-indigo-500' : 'w-1.5 bg-slate-300 dark:bg-slate-600'}`}
              />
            ))}
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
              ◀ Précédent
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => (last ? onClose() : setStep((s) => s + 1))}
            >
              {last ? 'Terminer' : 'Suivant ▶'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
