'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';

export function SidebarLink({ href, label, icon }: { href: string; label: string; icon: ReactNode }) {
  const pathname = usePathname();
  const active = pathname === href;
  return (
    <Link
      href={href}
      className={`group relative flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
        active
          ? 'bg-sidebar-active text-white'
          : 'text-sidebar-fg/75 hover:bg-sidebar-hover hover:text-sidebar-fg'
      }`}
    >
      {active && <span className="absolute left-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-r bg-brand" />}
      <span className={active ? 'text-brand-light' : 'text-sidebar-fg/60 group-hover:text-sidebar-fg'} aria-hidden>
        {icon}
      </span>
      {label}
    </Link>
  );
}
