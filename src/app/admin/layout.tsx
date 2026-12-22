import { redirect } from 'next/navigation';
import { getServerViewer } from '@/lib/auth-server';
import { AdminShell } from '@/components/AdminShell';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { user, profile } = await getServerViewer();

  if (!user) {
    redirect('/login?next=/admin');
  }

  if (!profile || !['admin', 'mentor'].includes(profile.role)) {
    redirect('/');
  }

  return (
    <AdminShell
      isAdmin={profile.role === 'admin'}
      userName={profile.full_name || profile.email || 'Admin'}
      userEmail={profile.email || user.email || ''}
      userRole={profile.role}
    >
      {children}
    </AdminShell>
  );
}

