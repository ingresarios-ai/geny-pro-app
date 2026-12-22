import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getServerViewer } from '@/lib/auth-server';
import { AdminPlansClient } from '@/components/AdminPlansClient';

export const dynamic = 'force-dynamic';

export default async function AdminPlansPage() {
  const { user, profile: viewer } = await getServerViewer();
  if (!user) redirect('/login?next=/admin/planes');

  if (viewer?.role !== 'admin') redirect('/admin');

  const supabase = await createClient();
  const { data: plans } = await supabase
    .from('membership_plans')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  return <AdminPlansClient initialPlans={plans || []} />;
}
