import {
  Bookmark,
  Compass,
  GitCompareArrows,
  Grid2x2,
  Home,
  Moon,
  Search,
  Sun,
  User,
} from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useLibraryStore } from '../store/useLibraryStore';

interface AppShellProps {
  children: ReactNode;
  rightRail?: ReactNode;
  wide?: boolean;
}

const NAV_ITEMS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/compare', label: 'Compare', icon: GitCompareArrows },
  { to: '/saved', label: 'Saved', icon: Bookmark },
  { to: '/domains', label: 'Domains', icon: Grid2x2 },
  { to: '/profile', label: 'Profile', icon: User },
];

const MOBILE_TABS = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/explore', label: 'Explore', icon: Compass },
  { to: '/search', label: 'Search', icon: Search },
  { to: '/compare', label: 'Compare', icon: GitCompareArrows },
  { to: '/saved', label: 'Saved', icon: Bookmark },
];

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <Link to="/" className="flex items-center gap-2.5 group focus:outline-none">
      <div className="w-8 h-8 rounded-lg bg-zinc-900 dark:bg-zinc-100 flex items-center justify-center shrink-0">
        <svg viewBox="0 0 32 32" className="w-5 h-5" fill="none" aria-hidden="true">
          <rect
            x="4"
            y="4"
            width="24"
            height="24"
            rx="6"
            className="stroke-zinc-100 dark:stroke-zinc-900"
            strokeWidth="2"
          />
          <circle cx="11.5" cy="11.5" r="2.25" fill="#f97316" />
          <rect
            x="16"
            y="10"
            width="6.5"
            height="3"
            rx="1.5"
            className="fill-zinc-100 dark:fill-zinc-900"
          />
          <rect
            x="9.5"
            y="16.5"
            width="13"
            height="2.2"
            rx="1.1"
            className="fill-zinc-400 dark:fill-zinc-500"
          />
          <rect
            x="9.5"
            y="20.8"
            width="9"
            height="2.2"
            rx="1.1"
            className="fill-zinc-500 dark:fill-zinc-600"
          />
        </svg>
      </div>
      {!compact && (
        <span className="text-[18px] font-semibold tracking-tight text-zinc-950 dark:text-zinc-50">
          Datagram
        </span>
      )}
    </Link>
  );
}

export function AppShell({ children, rightRail, wide = false }: AppShellProps) {
  const theme = useLibraryStore((s) => s.theme);
  const toggleTheme = useLibraryStore((s) => s.toggleTheme);
  const compareCount = useLibraryStore((s) => s.compareQueue.length);
  const savedCount = useLibraryStore((s) => Object.keys(s.savedItems).length);
  const location = useLocation();

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  return (
    <div className="min-h-screen bg-zinc-50 text-zinc-900 dark:bg-[#0d0f12] dark:text-zinc-100 transition-colors">
      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex fixed inset-y-0 left-0 z-30 w-[72px] xl:w-[244px] flex-col justify-between border-r border-zinc-200/80 dark:border-zinc-800/80 bg-white/95 dark:bg-[#111318]/95 backdrop-blur-sm px-3 xl:px-4 py-5">
        <div className="space-y-6">
          <div className="px-1.5 flex items-center justify-center xl:justify-start">
            <div className="hidden xl:block">
              <BrandMark />
            </div>
            <div className="xl:hidden">
              <BrandMark compact />
            </div>
          </div>

          <nav aria-label="Primary" className="space-y-1">
            {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  [
                    'flex items-center justify-center xl:justify-between gap-3 px-2.5 xl:px-3 py-2.5 rounded-xl text-[14px] transition-colors',
                    isActive
                      ? 'bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-950 font-medium'
                      : 'text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-950 dark:hover:text-zinc-100',
                  ].join(' ')
                }
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
                  <span className="hidden xl:inline">{label}</span>
                </span>
                {label === 'Compare' && compareCount > 0 && (
                  <span className="hidden xl:inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[11px] font-mono tabular-nums bg-orange-500 text-white">
                    {compareCount}
                  </span>
                )}
                {label === 'Saved' && savedCount > 0 && (
                  <span className="hidden xl:inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[11px] font-mono tabular-nums bg-zinc-200 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-200">
                    {savedCount}
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
        </div>

        <div className="space-y-2 border-t border-zinc-200/80 dark:border-zinc-800/80 pt-4">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="w-full flex items-center justify-center xl:justify-start gap-3 px-2.5 xl:px-3 py-2.5 rounded-xl text-[14px] text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800/70 hover:text-zinc-950 dark:hover:text-zinc-100 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? (
              <Sun className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
            ) : (
              <Moon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
            )}
            <span className="hidden xl:inline">
              {theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </span>
          </button>

          <div className="hidden xl:flex items-center justify-between px-3 pt-1 text-[11px] text-zinc-400 dark:text-zinc-500 font-mono">
            <span>9 live repos</span>
            <a href="/feed.xml" className="hover:text-zinc-700 dark:hover:text-zinc-300">
              RSS
            </a>
          </div>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-30 pt-safe bg-white/90 dark:bg-[#111318]/90 backdrop-blur-md border-b border-zinc-200/80 dark:border-zinc-800/80">
        <div className="h-14 px-4 flex items-center justify-between">
          <BrandMark />
          <div className="flex items-center gap-1.5">
            <Link
              to="/domains"
              aria-label="Browse domains"
              className="p-2 rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <Grid2x2 className="w-5 h-5" strokeWidth={1.75} />
            </Link>
            <Link
              to="/profile"
              aria-label="Profile and digest"
              className="p-2 rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              <User className="w-5 h-5" strokeWidth={1.75} />
            </Link>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle theme"
              className="p-2 rounded-lg text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800"
            >
              {theme === 'dark' ? (
                <Sun className="w-5 h-5" strokeWidth={1.75} />
              ) : (
                <Moon className="w-5 h-5" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <div className="md:pl-[72px] xl:pl-[244px] pb-20 md:pb-10">
        <div
          className={[
            'mx-auto px-3 sm:px-5 pt-4 md:pt-6',
            wide ? 'max-w-[1180px]' : 'max-w-[1060px]',
          ].join(' ')}
        >
          {rightRail ? (
            <div className="flex justify-center gap-8 items-start">
              <main className="w-full max-w-[470px] min-w-0">{children}</main>
              <aside className="hidden lg:block w-[320px] shrink-0 sticky top-6">{rightRail}</aside>
            </div>
          ) : (
            <main className="w-full min-w-0">{children}</main>
          )}
        </div>
      </div>

      {/* Mobile Bottom Navigation Tabs */}
      <nav
        aria-label="Mobile navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 dark:bg-[#111318]/95 backdrop-blur-md border-t border-zinc-200/80 dark:border-zinc-800/80 pb-safe"
      >
        <div className="grid grid-cols-5 h-14">
          {MOBILE_TABS.map(({ to, label, icon: Icon, end }) => {
            const active = end ? location.pathname === to : location.pathname.startsWith(to);
            return (
              <Link
                key={to}
                to={to}
                className={[
                  'relative flex flex-col items-center justify-center gap-0.5 text-[11px] transition-colors',
                  active
                    ? 'text-zinc-950 dark:text-zinc-50 font-medium'
                    : 'text-zinc-500 dark:text-zinc-400',
                ].join(' ')}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" strokeWidth={active ? 2.1 : 1.75} />
                  {label === 'Compare' && compareCount > 0 && (
                    <span className="absolute -top-1 -right-2 min-w-4 h-4 px-1 rounded-full bg-orange-500 text-white text-[10px] font-mono flex items-center justify-center">
                      {compareCount}
                    </span>
                  )}
                </div>
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
