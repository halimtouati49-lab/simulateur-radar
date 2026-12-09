import { useCallback, useEffect, useState } from 'react';

export function useTheme() {
  const [dark, setDark] = useState<boolean>(() => {
    if (typeof document === 'undefined') return false;
    return document.documentElement.classList.contains('dark');
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try {
      localStorage.setItem('radarm-theme', dark ? 'dark' : 'light');
    } catch {
      /* stockage indisponible */
    }
  }, [dark]);

  const toggle = useCallback(() => setDark((v) => !v), []);
  return { dark, toggle };
}
