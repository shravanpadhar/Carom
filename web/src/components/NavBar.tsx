import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';

export const GITHUB_URL = 'https://github.com/YOUR_GITHUB_USER/strikerzero';

const links = [
  { to: '/play', label: 'Play' },
  { to: '/lab', label: 'Lab' },
  { to: '/about', label: 'About' },
];

function Mark() {
  return (
    <svg width="26" height="26" viewBox="0 0 32 32" aria-hidden>
      <rect width="32" height="32" rx="6" fill="#6B3F1F" />
      <rect x="4" y="4" width="24" height="24" rx="2" fill="#E8D2A6" />
      <circle cx="16" cy="16" r="3.4" fill="#C62F45" />
      <circle cx="16" cy="22.5" r="3.6" fill="#E9E4D7" stroke="#C9962E" strokeWidth="1.2" />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden fill="currentColor">
      <path d="M12 .5a11.5 11.5 0 0 0-3.64 22.41c.58.1.79-.25.79-.56v-2c-3.2.7-3.88-1.37-3.88-1.37-.53-1.33-1.28-1.69-1.28-1.69-1.05-.71.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.17 1.18a11 11 0 0 1 5.77 0c2.2-1.49 3.17-1.18 3.17-1.18.63 1.59.23 2.76.11 3.05.74.81 1.19 1.83 1.19 3.09 0 4.41-2.7 5.38-5.26 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.67.8.56A11.5 11.5 0 0 0 12 .5Z" />
    </svg>
  );
}

export function NavBar() {
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const item = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-[44px] items-center rounded-ctl px-3 text-[15px] no-underline transition-colors ${isActive ? 'text-ink' : 'text-muted hover:text-ink'}`;
  return (
    <header className="border-b border-line/70">
      <nav aria-label="Main" className="mx-auto flex max-w-6xl items-center justify-between px-4 py-2 sm:px-6">
        <NavLink to="/" className="flex min-h-[44px] items-center gap-2.5 no-underline" aria-label="StrikerZero home">
          <Mark />
          <span className="font-display text-[19px] font-medium tracking-tight">StrikerZero</span>
        </NavLink>
        <div className="hidden items-center gap-1 sm:flex">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} className={item}>
              {({ isActive }) => (
                <span className={isActive ? 'border-b-2 border-accent pb-0.5' : 'pb-0.5'}>{l.label}</span>
              )}
            </NavLink>
          ))}
          <a href={GITHUB_URL} className="ml-1 flex h-11 w-11 items-center justify-center rounded-ctl text-muted hover:text-ink" aria-label="Source code on GitHub">
            <GitHubIcon />
          </a>
        </div>
        <button
          type="button"
          className="flex h-11 w-11 items-center justify-center rounded-ctl text-ink sm:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen((o) => !o)}
        >
          <span className="sr-only">{open ? 'Close menu' : 'Open menu'}</span>
          <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden stroke="currentColor" strokeWidth="1.8" fill="none">
            {open ? <path d="M6 6l12 12M18 6 6 18" /> : <path d="M4 7h16M4 12h16M4 17h16" />}
          </svg>
        </button>
      </nav>
      {open && (
        <div id="mobile-menu" className="border-t border-line px-4 pb-3 sm:hidden">
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} className={item}>
              {l.label}
            </NavLink>
          ))}
          <a href={GITHUB_URL} className="flex min-h-[44px] items-center px-3 text-muted no-underline">GitHub</a>
        </div>
      )}
    </header>
  );
}
