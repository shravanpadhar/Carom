import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { NavBar, GITHUB_URL } from './NavBar';
import { useOnline } from '../lib/hooks';

export const AUTHOR = 'Shravan Padhar';
export const LINKEDIN_URL = 'https://www.linkedin.com/in/shravanpadhar/';

export function AppShell({ children }: { children: ReactNode }) {
  const online = useOnline();
  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only-focusable fixed left-3 top-3 z-50 rounded-ctl bg-accent px-3 py-2 font-medium text-[#1a1408]">
        Skip to content
      </a>
      <NavBar />
      {!online && (
        <div role="status" className="border-b border-line bg-surface-2 px-4 py-2 text-center text-sm">
          You’re offline. The game still works; explanations need internet.
        </div>
      )}
      <main id="main" tabIndex={-1} className="flex-1 focus:outline-none">
        {children}
      </main>
      <footer className="border-t border-line/70">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-sm text-muted sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            Built by {AUTHOR}. Trained on free Kaggle CPUs, served from Vercel, played in your browser.
          </p>
          <div className="flex gap-4">
            <a className="link" href={GITHUB_URL}>GitHub</a>
            <a className="link" href={LINKEDIN_URL}>LinkedIn</a>
            <Link className="link" to="/about">How it works</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
