import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { createAdminClient, createClient } from '@/lib/supabase/server';
import { evaluateMembershipAccess } from '@/lib/membership';

export const maxDuration = 30;

const MAX_FILE_BYTES = 2 * 1024 * 1024; // 2 MB strict cap per image
const MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export async function POST(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  const [{ data: profile }, { data: membership }] = await Promise.all([
    supabase
      .from('profiles')
      .select('id, role')
      .eq('id', user.id)
      .maybeSingle(),
    supabase
      .from('memberships')
      .select('status, source, plan_name, expires_at, grace_until')
      .eq('user_id', user.id)
      .maybeSingle(),
  ]);

  const access = evaluateMembershipAccess(profile, membership);
  if (!access.allowed || !profile) {
    return NextResponse.json({ error: access.reason }, { status: 403 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Formato de archivo inválido' }, { status: 400 });
  }

  const file = form.get('file');
  const kindRaw = String(form.get('kind') || 'account').trim().toLowerCase();
  const kind = kindRaw === 'playbook' ? 'playbook' : 'account';
  const entryDate = String(form.get('entryDate') || '').replace(/[^0-9-]/g, '').slice(0, 10) || 'sin-fecha';
  const cycleNumber = Math.max(1, Math.round(Number(form.get('cycleNumber') || 1)));

  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No se recibió ninguna imagen' }, { status: 400 });
  }

  const ext = MIME_TO_EXT[file.type.toLowerCase()];
  if (!ext) {
    return NextResponse.json(
      { error: 'Solo se permiten imágenes JPG, PNG o WebP.' },
      { status: 400 }
    );
  }

  if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
    return NextResponse.json(
      { error: 'La imagen supera el límite permitido de 2 MB.' },
      { status: 413 }
    );
  }

  const storagePath = `${user.id}/c${cycleNumber}/${entryDate}-${kind}-${crypto
    .randomUUID()
    .slice(0, 8)}.${ext}`;

  const buffer = Buffer.from(await file.arrayBuffer());
  const isJpeg =
    buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng =
    buffer.length >= 4 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47;
  const isWebp =
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  const magicValid =
    (ext === 'jpg' && isJpeg) ||
    (ext === 'png' && isPng) ||
    (ext === 'webp' && isWebp);

  if (!magicValid) {
    return NextResponse.json(
      { error: 'El archivo no corresponde a una imagen válida (JPG, PNG o WebP).' },
      { status: 400 }
    );
  }

  const db = createAdminClient() || supabase;

  const { error: uploadErr } = await db.storage
    .from('reto21-evidences')
    .upload(storagePath, buffer, {
      contentType: file.type,
      upsert: false,
      cacheControl: '31536000',
    });

  if (uploadErr) {
    return NextResponse.json(
      { error: `No se pudo subir la imagen: ${uploadErr.message}` },
      { status: 500 }
    );
  }

  const { data: pub } = db.storage.from('reto21-evidences').getPublicUrl(storagePath);

  return NextResponse.json({
    ok: true,
    url: pub.publicUrl,
    size: file.size,
  });
}
