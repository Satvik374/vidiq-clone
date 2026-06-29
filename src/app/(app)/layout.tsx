import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth/currentUser';
import { Sidebar } from '@/components/Sidebar';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return (
    <div className="flex bg-canvas">
      <Sidebar user={{ name: user.name, image: user.image, email: user.email }} />
      <main className="h-screen flex-1 overflow-y-auto bg-canvas text-fg">{children}</main>
    </div>
  );
}
