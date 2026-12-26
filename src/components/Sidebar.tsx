import { SidebarLink } from './SidebarLink';
import { ThemeToggle } from './ThemeToggle';
import {
  ChatIcon,
  FeedIcon,
  OptimizeIcon,
  ResearchIcon,
  CompetitorsIcon,
  LogoutIcon,
} from './icons';

type U = { name: string | null; image: string | null; email: string | null };

export function Sidebar({ user }: { user: U }) {
  return (
    <aside className="flex h-screen w-64 shrink-0 flex-col bg-sidebar p-3 text-sidebar-fg">
      <div className="mb-6 flex items-center gap-2.5 px-2 py-2">
        <div className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-brand to-brand-dark text-white shadow-sm">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="m10 8 6 4-6 4V8z" />
            <rect x="2" y="4" width="20" height="16" rx="3" fill="none" stroke="currentColor" strokeWidth="2" />
          </svg>
        </div>
        <span className="text-[15px] font-bold tracking-tight text-white">TubeBoost</span>
      </div>

      <nav className="space-y-1">
        <SidebarLink href="/chat" label="New Chat" icon={<ChatIcon />} freshOnActive />
        <SidebarLink href="/feed" label="Feed" icon={<FeedIcon />} />
        <SidebarLink href="/optimize" label="Optimize" icon={<OptimizeIcon />} />
        <SidebarLink href="/research" label="Research" icon={<ResearchIcon />} />
        <SidebarLink href="/competitors" label="Competitors" icon={<CompetitorsIcon />} />
      </nav>

      <div className="mt-auto space-y-2">
        <ThemeToggle />
        <div className="rounded-xl border border-white/5 bg-white/5 p-2.5">
          <div className="flex items-center gap-2.5">
            {user.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={user.image} alt="" className="h-9 w-9 rounded-full object-cover ring-2 ring-white/10" />
            ) : (
              <div className="grid h-9 w-9 place-items-center rounded-full bg-brand/20 text-sm font-semibold text-brand-light">
                {(user.name ?? 'U').charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-white">{user.name ?? 'My Channel'}</p>
              {user.email && <p className="truncate text-xs text-sidebar-fg/60">{user.email}</p>}
            </div>
          </div>
          <form action="/api/auth/logout" method="post" className="mt-2">
            <button className="flex w-full items-center justify-center gap-2 rounded-lg border border-white/5 px-3 py-1.5 text-xs font-medium text-sidebar-fg/70 transition-colors hover:bg-sidebar-hover hover:text-white">
              <LogoutIcon width={13} height={13} />
              Sign out
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}
