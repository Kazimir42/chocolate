'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const stroke = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' };

const TABS = [
  {
    href: '/',
    label: 'Séance',
    match: (p) => p === '/' || p.startsWith('/libre'),
    icon: (
      <>
        <circle cx="12" cy="13" r="8" />
        <path d="M12 9v4l2.5 2M9 2h6" />
      </>
    ),
  },
  {
    href: '/steps',
    label: 'Programme',
    match: (p) => p.startsWith('/steps'),
    icon: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  },
  {
    href: '/progres',
    label: 'Progrès',
    match: (p) => ['/progres', '/exercice', '/seances', '/poids'].some((r) => p.startsWith(r)),
    icon: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
  },
  {
    href: '/reglages',
    label: 'Réglages',
    match: (p) => p.startsWith('/reglages') || p.startsWith('/catalogue'),
    icon: (
      <>
        <path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0" />
        <circle cx="16" cy="6" r="2" />
        <circle cx="10" cy="12" r="2" />
        <circle cx="18" cy="18" r="2" />
      </>
    ),
  },
];

/**
 * Bottom navigation. Hidden during a workout: the timer takes the screen.
 */
export function TabBar() {
  const pathname = usePathname() || '/';
  return (
    <nav
      aria-label="Navigation principale"
      className="shrink-0 w-full bg-surface border-t border-line grid grid-cols-4 pb-[env(safe-area-inset-bottom)]"
    >
      {TABS.map((tab) => {
        const active = tab.match(pathname);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? 'page' : undefined}
            className={`flex flex-col items-center justify-center gap-1 min-h-[60px] text-[11px] ${active ? 'text-work' : 'text-muted'}`}
          >
            <svg viewBox="0 0 24 24" className="size-6" aria-hidden="true" {...stroke}>
              {tab.icon}
            </svg>
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}

/**
 * Page frame for every screen outside the workout: scrolling content above
 * the tab bar, optional back link.
 */
export function Screen({ title, eyebrow, back, children, aside }) {
  return (
    <div className="flex h-dvh flex-col bg-bg">
      <main className="flex-1 min-h-0 overflow-y-auto">
        <div className="mx-auto w-full max-w-md flex flex-col gap-3 px-5 pt-5 pb-8">
          {back && (
            <Link href={back.href} className="flex items-center gap-1.5 text-xs text-muted min-h-[44px] self-start">
              <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true" {...stroke} strokeWidth={2}>
                <path d="M15 18l-6-6 6-6" />
              </svg>
              {back.label}
            </Link>
          )}
          {(title || aside) && (
            <div className="flex items-end justify-between gap-3">
              <div className="flex flex-col gap-1.5 min-w-0">
                {eyebrow && <p className="eyebrow">{eyebrow}</p>}
                {title && <h1 className="display-name text-[38px] leading-[1.1] text-ink break-words">{title}</h1>}
              </div>
              {aside}
            </div>
          )}
          {children}
        </div>
      </main>
      <TabBar />
    </div>
  );
}

/** Row of a list card, optionally a link with a chevron. */
export function Row({ href, children, last = false, className = '' }) {
  const cls = `flex items-center gap-3 px-3.5 py-3 min-h-[44px] ${last ? '' : 'border-b border-line'} ${className}`;
  if (!href) return <div className={cls}>{children}</div>;
  return (
    <Link href={href} className={cls}>
      {children}
      <svg viewBox="0 0 24 24" className="size-3.5 text-muted shrink-0" aria-hidden="true" {...stroke} strokeWidth={2}>
        <path d="M9 6l6 6-6 6" />
      </svg>
    </Link>
  );
}
