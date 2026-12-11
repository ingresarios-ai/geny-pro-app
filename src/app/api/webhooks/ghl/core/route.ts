import { handleGhlInboundWebhook } from '@/lib/ghl-inbound';

export const maxDuration = 60;

export async function POST(request: Request) {
  return handleGhlInboundWebhook(request, 'core');
}
