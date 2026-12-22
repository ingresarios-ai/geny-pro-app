import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { VALID_AVATAR_IDS, sanitizeAlias } from '@/lib/avatars';
import {
  normalizePhoneNumber,
  resolveCountry,
  splitNormalizedPhone,
} from '@/lib/countries';

export const dynamic = 'force-dynamic';

interface AccountPatchBody {
  fullName?: unknown;
  rankingAlias?: unknown;
  avatarId?: unknown;
  phone?: unknown;
  phoneDialCode?: unknown;
  phoneLocal?: unknown;
  country?: unknown;
  rankingOptIn?: unknown;
  learningPath?: unknown;
}

function cleanText(raw: unknown, maxLen: number): string {
  return String(raw ?? '')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export async function PATCH(req: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }

  let body: AccountPatchBody;
  try {
    body = (await req.json()) as AccountPatchBody;
  } catch {
    return NextResponse.json({ error: 'Solicitud inválida.' }, { status: 400 });
  }

  const updates: {
    full_name?: string;
    ranking_alias?: string;
    avatar_id?: string;
    phone?: string;
    country?: string;
    ranking_opt_in?: boolean;
    learning_path?: string | null;
    updated_at: string;
  } = {
    updated_at: new Date().toISOString(),
  };

  let hasChange = false;

  if (body.fullName !== undefined) {
    const cleanName = cleanText(body.fullName, 80);
    if (cleanName.length < 2) {
      return NextResponse.json(
        { error: 'Escribe tu nombre completo (mínimo 2 caracteres).' },
        { status: 400 }
      );
    }
    updates.full_name = cleanName;
    hasChange = true;
  }

  if (body.rankingAlias !== undefined) {
    const rawAlias = String(body.rankingAlias ?? '').trim();
    if (!rawAlias) {
      updates.ranking_alias = '';
    } else {
      const cleanAlias = sanitizeAlias(rawAlias);
      if (cleanAlias.length < 2) {
        return NextResponse.json(
          { error: 'El seudónimo debe tener entre 2 y 24 caracteres.' },
          { status: 400 }
        );
      }
      updates.ranking_alias = cleanAlias;
    }
    hasChange = true;
  }

  if (body.avatarId !== undefined) {
    const cleanAvatar = String(body.avatarId ?? '').trim();
    if (!VALID_AVATAR_IDS.has(cleanAvatar)) {
      return NextResponse.json({ error: 'Avatar no válido.' }, { status: 400 });
    }
    updates.avatar_id = cleanAvatar;
    hasChange = true;
  }

  if (body.country !== undefined) {
    const rawCountry = cleanText(body.country, 60);
    if (!rawCountry) {
      updates.country = '';
    } else {
      const matched = resolveCountry(rawCountry);
      if (!matched) {
        return NextResponse.json(
          { error: 'Selecciona un país válido de la lista.' },
          { status: 400 }
        );
      }
      updates.country = matched.name;
    }
    hasChange = true;
  }

  if (body.phoneDialCode !== undefined || body.phoneLocal !== undefined) {
    const rawDial = String(body.phoneDialCode ?? '').trim();
    const rawLocal = String(body.phoneLocal ?? '');
    const normalized = normalizePhoneNumber(rawDial, rawLocal);
    if (!normalized.ok) {
      return NextResponse.json({ error: normalized.error }, { status: 400 });
    }
    updates.phone = normalized.value;
    hasChange = true;
  } else if (body.phone !== undefined) {
    const rawPhone = cleanText(body.phone, 30);
    if (!rawPhone) {
      updates.phone = '';
    } else {
      const countryFallback = updates.country ? resolveCountry(updates.country)?.dialCode : '';
      const parsed = splitNormalizedPhone(rawPhone, countryFallback);
      const normalized = normalizePhoneNumber(parsed.dialCode, parsed.localNumber);
      if (!normalized.ok) {
        return NextResponse.json({ error: normalized.error }, { status: 400 });
      }
      updates.phone = normalized.value;
    }
    hasChange = true;
  }

  if (body.rankingOptIn !== undefined) {
    if (typeof body.rankingOptIn !== 'boolean') {
      return NextResponse.json({ error: 'Valor inválido para visibilidad en ranking.' }, { status: 400 });
    }
    updates.ranking_opt_in = body.rankingOptIn;
    hasChange = true;
  }

  if (body.learningPath !== undefined) {
    if (body.learningPath === null || body.learningPath === '') {
      updates.learning_path = null;
    } else if (body.learningPath === 'roadmap' || body.learningPath === 'advanced') {
      updates.learning_path = body.learningPath;
    } else {
      return NextResponse.json({ error: 'Ruta de aprendizaje no válida.' }, { status: 400 });
    }
    hasChange = true;
  }

  if (!hasChange) {
    return NextResponse.json({ error: 'No hay cambios para guardar.' }, { status: 400 });
  }

  const { data: updated, error: updateErr } = await supabase
    .from('profiles')
    .update(updates)
    .eq('id', user.id)
    .select('full_name, ranking_alias, avatar_id, phone, country, ranking_opt_in, learning_path')
    .single();

  if (updateErr || !updated) {
    return NextResponse.json(
      { error: updateErr?.message || 'No se pudo actualizar tu perfil.' },
      { status: 500 }
    );
  }

  // Best-effort sync to user_app_state.state so returning to `/` reflects the new identity immediately.
  if (
    updates.full_name !== undefined ||
    updates.ranking_alias !== undefined ||
    updates.avatar_id !== undefined ||
    updates.ranking_opt_in !== undefined
  ) {
    try {
      const { data: appStateRow } = await supabase
        .from('user_app_state')
        .select('state')
        .eq('user_id', user.id)
        .maybeSingle();

      if (
        appStateRow?.state &&
        typeof appStateRow.state === 'object' &&
        !Array.isArray(appStateRow.state)
      ) {
        const nextState = { ...(appStateRow.state as Record<string, unknown>) };
        if (updates.full_name !== undefined) {
          const firstToken = updates.full_name.trim().split(/\s+/)[0].slice(0, 30);
          if (firstToken) nextState.nombre = firstToken;
        }
        if (updates.ranking_alias !== undefined) {
          nextState.alias = updates.ranking_alias;
        }
        if (updates.avatar_id !== undefined) {
          nextState.avatar = updates.avatar_id;
        }
        if (updates.ranking_opt_in !== undefined) {
          nextState.enRanking = updates.ranking_opt_in;
        }
        await supabase
          .from('user_app_state')
          .update({
            state: nextState as unknown as import('@/lib/database.types').Json,
            updated_at: updates.updated_at,
          })
          .eq('user_id', user.id);
      }
    } catch {
      // Non-fatal sync
    }
  }

  // Best-effort sync to ranking_entries so `/api/ranking` reflects alias/opt-in changes immediately.
  if (updates.ranking_opt_in === false || updates.ranking_alias !== undefined) {
    try {
      if (updates.ranking_opt_in === false) {
        await supabase.from('ranking_entries').delete().eq('user_id', user.id);
      } else if (updates.ranking_alias !== undefined && updated.ranking_opt_in) {
        const nextAlias = (updates.ranking_alias || updated.full_name || 'Trader anónimo').slice(0, 40);
        await supabase
          .from('ranking_entries')
          .update({ alias: nextAlias })
          .eq('user_id', user.id);
      }
    } catch {
      // Non-fatal sync
    }
  }

  return NextResponse.json({
    ok: true,
    profile: {
      fullName: updated.full_name,
      rankingAlias: updated.ranking_alias,
      avatarId: updated.avatar_id,
      phone: updated.phone,
      country: updated.country,
      rankingOptIn: updated.ranking_opt_in,
      learningPath:
        updated.learning_path === 'roadmap' || updated.learning_path === 'advanced'
          ? updated.learning_path
          : null,
    },
  });
}
