'use client';
/** Day / night. Follows the system until the person chooses; the choice is remembered in this browser. */
import { useEffect, useState } from 'react';

export const THEME_KEY = 'entoli:theme';
/** Runs before paint (in <head>) so the page never flashes the wrong theme. */
export const THEME_SCRIPT = `try{var t=localStorage.getItem('${THEME_KEY}');if(t==='dark'||t==='light')document.documentElement.dataset.theme=t}catch(e){}`;

export function ThemeToggle() {
  const [dark, setDark] = useState<boolean | null>(null);
  useEffect(() => {
    const set = document.documentElement.dataset.theme;
    setDark(set ? set === 'dark' : window.matchMedia('(prefers-color-scheme: dark)').matches);
  }, []);
  const flip = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? 'dark' : 'light';
    try { localStorage.setItem(THEME_KEY, next ? 'dark' : 'light'); } catch { /* private mode: this page only */ }
  };
  return (
    <button type="button" className="theme-btn" onClick={flip} aria-label={dark ? 'Switch to day mode' : 'Switch to night mode'} title={dark ? 'Day mode' : 'Night mode'}>
      <span aria-hidden="true">{dark === null ? '◐' : dark ? '☀' : '☾'}</span>
    </button>
  );
}
