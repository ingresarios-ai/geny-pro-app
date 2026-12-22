import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { AdminPlansClient } from '@/components/AdminPlansClient';

export const dynamic = 'force-dynamic';

export default async function AdminPlansPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect('/login?next=/admin/planes');

  const { data: viewer } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .maybeSingle();

  if (viewer?.role !== 'admin') redirect('/admin');

  const { data: plans } = await supabase
    .from('membership_plans')
    .select('*')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true });

  return <AdminPlansClient initialPlans={plans || []} />;
}
