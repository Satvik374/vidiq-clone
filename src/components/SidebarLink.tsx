'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function SidebarLink({ href, label, icon }: { href: string; label: string; icon: string }) {
  const active = usePathname() === href;
  return (
    <Link
      href={href}
      className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${active ? 'bg-white/10 text-white' : 'text-slate-300 hover:bg-white/5'}`}
    >
      <span aria-hidden>{icon}</span>
      {label}
    </Link>
  );
}
