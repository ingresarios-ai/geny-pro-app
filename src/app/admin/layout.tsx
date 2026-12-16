import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AdminShell } from '@/components/AdminShell';

export const dynamic = 'force-dynamic';

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login?next=/admin');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('id, email, full_name, role')
    .eq('id', user.id)
    .maybeSingle();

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

