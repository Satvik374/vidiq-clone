import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { Sidebar } from '@/components/Sidebar';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return (
    <div className="flex">
      <Sidebar user={{ name: user.name, image: user.image }} />
      <main className="h-screen flex-1 overflow-y-auto bg-slate-50">{children}</main>
    </div>
  );
}
