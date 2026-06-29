import { SidebarLink } from './SidebarLink';

type U = { name: string | null; image: string | null };

export function Sidebar({ user }: { user: U }) {
  return (
    <aside className="flex h-screen w-64 flex-col bg-sidebar p-3 text-white">
      <div className="mb-4 flex items-center gap-2 px-2 py-1">
        <div className="h-7 w-7 rounded-lg bg-brand" />
        <span className="font-semibold">TubeBoost</span>
      </div>
      <nav className="space-y-1">
        <SidebarLink href="/chat" label="New Chat" icon="✏️" />
        <SidebarLink href="/feed" label="Feed" icon="◫" />
        <SidebarLink href="/optimize" label="Optimize" icon="⚡" />
        <SidebarLink href="/research" label="Research" icon="🔍" />
        <SidebarLink href="/competitors" label="Competitors" icon="👥" />
      </nav>
      <div className="mt-auto border-t border-white/10 pt-3">
        <div className="flex items-center gap-2 px-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {user.image && <img src={user.image} alt="" className="h-8 w-8 rounded-full" />}
          <span className="truncate text-sm">{user.name ?? 'My Channel'}</span>
        </div>
        <form action="/api/auth/logout" method="post" className="mt-2">
          <button className="w-full rounded-lg px-3 py-1.5 text-left text-xs text-slate-400 hover:bg-white/5 hover:text-white">
            Sign out
          </button>
        </form>
      </div>
    </aside>
  );
}
