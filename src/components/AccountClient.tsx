'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarClock,
  Check,
  KeyRound,
  MessageCircle,
  Moon,
  Save,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { AVATARS, type AvatarCategory, getAvatarById } from '@/lib/avatars';
import {
  DIAL_CODE_OPTIONS,
  FEATURED_COUNTRIES,
  OTHER_COUNTRIES,
  detectIso2FromLocale,
  detectIso2FromTimezone,
  findCountryByIso2,
  resolveCountry,
  splitNormalizedPhone,
} from '@/lib/countries';
import { GENY_TOOLS } from '@/lib/tools';
import { RADAR_UNIVERSE_OPTIONS } from '@/lib/plans';
import { SignOutButton } from '@/components/SignOutButton';

export interface AccountClientProps {
  userId: string;
  email: string;
  role: string;
  roleLabel: string;
  planName: string;
  planTier: 'core' | 'pro';
  status: string;
  statusLabel: string;
  allowed: boolean;
  isGracePeriod: boolean;
  graceEndsAt: string | null;
  isExpiringSoon: boolean;
  expiresAt: string | null;
  daysUntilExpiry: number | null;
  startsAt: string | null;
  createdAt: string | null;
  sourceLabel: string;
  allowedTools: string[];
  radarUniverses: string[];
  aiDailyLimit: number;
  reto21MaxCycles: number | null;
  activeDaysCount: number;
  retoDays: number;
  tradesCount: number;
  generalScore: number | null;
  supportWhatsappUrl: string;
  renewUrl: string;
  detectedCountryIso2: string | null;
  initialProfile: {
    fullName: string;
    rankingAlias: string;
    avatarId: string;
    phone: string;
    country: string;
    rankingOptIn: boolean;
    learningPath: 'roadmap' | 'advanced' | null;
  };
}

const CAT_OPTIONS: Array<{ id: 'all' | AvatarCategory; label: string }> = [
  { id: 'all', label: 'Todos' },
  { id: 'femenino', label: 'Femenino' },
  { id: 'masculino', label: 'Masculino' },
  { id: 'emblema', label: 'Emblema' },
];

function formatDateEs(iso?: string | null): string {
  if (!iso) return '—';
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '—';
  return new Date(ms).toLocaleDateString('es-MX', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function statusBadgeClass(status: string, isGracePeriod: boolean): string {
  if (isGracePeriod || status === 'past_due') return 'badge past_due';
  if (status === 'active') return 'badge active';
  if (status === 'paused') return 'badge paused';
  return 'badge canceled';
}

export function AccountClient(props: AccountClientProps) {
  const {
    userId,
    email,
    role,
    roleLabel,
    planName,
    planTier,
    status,
    statusLabel,
    allowed,
    isGracePeriod,
    graceEndsAt,
    isExpiringSoon,
    expiresAt,
    daysUntilExpiry,
    startsAt,
    createdAt,
    sourceLabel,
    allowedTools,
    radarUniverses,
    aiDailyLimit,
    reto21MaxCycles,
    activeDaysCount,
    retoDays,
    tradesCount,
    generalScore,
    supportWhatsappUrl,
    renewUrl,
    detectedCountryIso2,
    initialProfile,
  } = props;

  const isStaff = role === 'admin' || role === 'mentor';

  const savedCountryMatch = resolveCountry(initialProfile.country);
  const geoCountryMatch = findCountryByIso2(detectedCountryIso2);
  const initialCountryName = savedCountryMatch?.name || geoCountryMatch?.name || '';
  const initialPhoneParts = splitNormalizedPhone(
    initialProfile.phone,
    savedCountryMatch?.dialCode || geoCountryMatch?.dialCode || ''
  );

  const [fullName, setFullName] = useState(initialProfile.fullName);
  const [rankingAlias, setRankingAlias] = useState(initialProfile.rankingAlias);
  const [avatarId, setAvatarId] = useState(initialProfile.avatarId || 'estratega');
  const [country, setCountry] = useState(initialCountryName);
  const [dialCode, setDialCode] = useState(initialPhoneParts.dialCode);
  const [phoneLocal, setPhoneLocal] = useState(initialPhoneParts.localNumber);
  const [autoDetectedDial, setAutoDetectedDial] = useState<boolean>(
    !initialProfile.phone.trim() && !savedCountryMatch && Boolean(geoCountryMatch?.dialCode)
  );
  const [rankingOptIn, setRankingOptIn] = useState(initialProfile.rankingOptIn);
  const [learningPath, setLearningPath] = useState<'roadmap' | 'advanced' | null>(
    initialProfile.learningPath
  );
  const [avatarCat, setAvatarCat] = useState<'all' | AvatarCategory>('all');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);

  const [isV3, setIsV3] = useState(false);
  const [v3Theme, setV3Theme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    let sessionPick: string | null = null;
    let storedTheme: 'light' | 'dark' = 'light';
    try {
      sessionPick = sessionStorage.getItem(`genyUiSessionPick:${userId}`);
      const t =
        localStorage.getItem(`genyV3Theme:${userId}`) ||
        localStorage.getItem('genyV3LastTheme');
      if (t === 'dark' || t === 'light') storedTheme = t;
    } catch {
      // ignore storage errors
    }

    if (sessionPick === 'classic' || sessionPick === 'guided') {
      document.documentElement.dataset.ui = sessionPick;
      delete document.documentElement.dataset.v3Theme;
      setIsV3(false);
      return;
    }

    document.documentElement.dataset.ui = 'v3';
    document.documentElement.dataset.v3Theme = storedTheme;
    setIsV3(true);
    setV3Theme(storedTheme);
  }, [userId]);

  useEffect(() => {
    // Fallback client-side location detection (timezone → browser locale) when server geo header is unavailable (e.g. localhost)
    if (country && dialCode) return;
    let detectedIso: string | null = null;
    try {
      detectedIso = detectIso2FromTimezone(Intl.DateTimeFormat().resolvedOptions().timeZone);
    } catch {
      detectedIso = null;
    }
    if (!detectedIso && typeof navigator !== 'undefined') {
      detectedIso = detectIso2FromLocale(navigator.language);
    }
    const detected = findCountryByIso2(detectedIso);
    if (!detected) return;
    if (!country) setCountry(detected.name);
    if (!dialCode) {
      setDialCode(detected.dialCode);
      setAutoDetectedDial(true);
    }
    // Run only once on mount to avoid overwriting manual clearing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleCountryChange(nextCountryName: string) {
    const prevCountry = resolveCountry(country);
    const nextCountry = resolveCountry(nextCountryName);
    setCountry(nextCountryName);
    if (nextCountry && (!dialCode || !phoneLocal || dialCode === prevCountry?.dialCode)) {
      setDialCode(nextCountry.dialCode);
      setAutoDetectedDial(false);
    }
  }

  function handlePhoneInput(raw: string) {
    if (raw.trim().startsWith('+') || raw.trim().startsWith('00')) {
      const parsed = splitNormalizedPhone(raw, dialCode);
      if (parsed.dialCode) {
        setDialCode(parsed.dialCode);
        setAutoDetectedDial(false);
      }
      setPhoneLocal(parsed.localNumber.slice(0, 15));
      return;
    }
    setPhoneLocal(raw.replace(/\D/g, '').slice(0, 15));
  }

  function toggleTheme() {
    const next: 'light' | 'dark' = v3Theme === 'dark' ? 'light' : 'dark';
    setV3Theme(next);
    document.documentElement.dataset.v3Theme = next;
    try {
      localStorage.setItem(`genyV3Theme:${userId}`, next);
      localStorage.setItem('genyV3LastTheme', next);
    } catch {
      // ignore storage errors
    }
  }

  const selectedAvatar = useMemo(() => getAvatarById(avatarId), [avatarId]);
  const visibleAvatars = useMemo(
    () => (avatarCat === 'all' ? AVATARS : AVATARS.filter((a) => a.cat === avatarCat)),
    [avatarCat]
  );

  const includedTools = useMemo(() => {
    const allowedSet = new Set(allowedTools);
    return GENY_TOOLS.filter((t) => {
      if (t.adminOnly && role !== 'admin') return false;
      return isStaff || allowedSet.has(t.key);
    });
  }, [allowedTools, role, isStaff]);

  const includedRadar = useMemo(() => {
    const set = new Set(radarUniverses);
    return RADAR_UNIVERSE_OPTIONS.filter((u) => isStaff || set.has(u.key));
  }, [radarUniverses, isStaff]);

  async function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);
    setSaving(true);

    try {
      const payload: Record<string, unknown> = {
        fullName,
        rankingAlias,
        avatarId,
        phoneDialCode: dialCode,
        phoneLocal,
        country,
        rankingOptIn,
      };
      if (learningPath !== null) {
        payload.learningPath = learningPath;
      }

      const res = await fetch('/api/account', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const json = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        profile?: {
          fullName: string;
          rankingAlias: string;
          avatarId: string;
          phone: string;
          country: string;
          rankingOptIn: boolean;
          learningPath: 'roadmap' | 'advanced' | null;
        };
      };

      if (!res.ok || !json.ok || !json.profile) {
        setFeedback({ kind: 'err', msg: json.error || 'No se pudieron guardar los cambios.' });
        setSaving(false);
        return;
      }

      const savedC = resolveCountry(json.profile.country);
      const nextParts = splitNormalizedPhone(json.profile.phone, savedC?.dialCode || dialCode);
      setFullName(json.profile.fullName);
      setRankingAlias(json.profile.rankingAlias);
      setAvatarId(json.profile.avatarId);
      setCountry(savedC?.name || json.profile.country || '');
      setDialCode(nextParts.dialCode);
      setPhoneLocal(nextParts.localNumber);
      setAutoDetectedDial(false);
      setRankingOptIn(json.profile.rankingOptIn);
      setLearningPath(json.profile.learningPath);

      // Mirror basic identity to localStorage so `/` picks it up immediately even offline.
      try {
        const lsKey = `genyPro:${userId}`;
        const raw = localStorage.getItem(lsKey);
        if (raw) {
          const parsed = JSON.parse(raw) as Record<string, unknown>;
          const firstToken = json.profile.fullName.trim().split(/\s+/)[0].slice(0, 30);
          if (firstToken) parsed.nombre = firstToken;
          parsed.alias = json.profile.rankingAlias;
          parsed.avatar = json.profile.avatarId;
          parsed.enRanking = json.profile.rankingOptIn;
          localStorage.setItem(lsKey, JSON.stringify(parsed));
        }
      } catch {
        // ignore storage errors
      }

      setFeedback({ kind: 'ok', msg: 'Cambios guardados correctamente.' });
    } catch {
      setFeedback({ kind: 'err', msg: 'Error de conexión. Intenta de nuevo.' });
    } finally {
      setSaving(false);
    }
  }

  const memberSince = formatDateEs(startsAt || createdAt);
  const expiresFormatted = isStaff
    ? 'Sin vencimiento (rol interno)'
    : expiresAt
      ? formatDateEs(expiresAt)
      : 'Sin fecha de vencimiento';

  return (
    <main className="acc-page">
      <div className="acc-shell">
        <header className="acc-topbar">
          <div className="acc-topbar-left">
            <a href="/" className="btn sm ghost">
              <ArrowLeft size={15} /> Volver a Geny Lab
            </a>
            <a href="/" className="acc-brand" aria-label="Ir al inicio de Geny Lab">
              <svg viewBox="0 0 46 40" aria-hidden="true">
                <path d="M23 2 44 38H33L23 20 13 38H2Z" fill="#8CFF2E" />
                <path d="M23 20 33 38H13Z" fill="#3E8F00" />
              </svg>
              <span className="acc-brand-text">
                GENY <span className="acc-brand-pro">LAB</span>
              </span>
            </a>
          </div>

          <div className="acc-topbar-right">
            <span className={`plan-pill ${planTier === 'pro' ? 'pro' : 'core'}`}>{planName}</span>
            {isV3 ? (
              <button
                type="button"
                className="btn sm ghost"
                onClick={toggleTheme}
                aria-label="Cambiar entre modo claro y oscuro"
              >
                {v3Theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                {v3Theme === 'dark' ? 'Claro' : 'Oscuro'}
              </button>
            ) : null}
            {isStaff ? (
              <a href="/admin" className="btn sm ghost">
                <ShieldCheck size={15} /> Cambiar a vista Admin
              </a>
            ) : null}
          </div>
        </header>

        <section className="acc-hero" aria-label="Resumen de cuenta">
          <div className="acc-hero-id">
            <div
              className="acc-hero-av"
              aria-hidden="true"
              dangerouslySetInnerHTML={{ __html: selectedAvatar.svg }}
            />
            <div className="acc-hero-meta">
              <h1 className="acc-hero-title">{fullName || email.split('@')[0] || 'Mi cuenta'}</h1>
              <div className="acc-hero-sub">
                {rankingAlias ? <span className="acc-alias-chip">@{rankingAlias}</span> : null}
                <span>{email}</span>
              </div>
              <div className="acc-hero-badges">
                <span className="acc-role-badge">
                  <ShieldCheck size={13} /> {roleLabel}
                </span>
                <span className={`plan-pill ${planTier === 'pro' ? 'pro' : 'core'}`}>{planName}</span>
                <span className={statusBadgeClass(status, isGracePeriod)}>{statusLabel}</span>
              </div>
            </div>
          </div>

          <div className="acc-hero-since">
            <span>Miembro desde</span>
            <strong>{memberSince}</strong>
          </div>
        </section>

        <div className="acc-grid">
          <div className="acc-col">
            <form className="acc-card" onSubmit={handleSave}>
              <div className="acc-card-head">
                <div>
                  <h2>Perfil e Identidad</h2>
                  <p>Personaliza cómo te ves dentro de Geny Lab, el Mapa de Ruta y el Reto 1K - 10K.</p>
                </div>
              </div>

              <div className="acc-av-section">
                <div className="acc-av-head">
                  <div className="acc-av-preview-meta">
                    <div
                      className="acc-av-mini"
                      aria-hidden="true"
                      dangerouslySetInnerHTML={{ __html: selectedAvatar.svg }}
                    />
                    <div>
                      <div className="acc-av-name">Avatar: {selectedAvatar.name}</div>
                      <div className="acc-av-trait">{selectedAvatar.trait}</div>
                    </div>
                  </div>
                  <div className="acc-av-cats" role="group" aria-label="Categorías de avatar">
                    {CAT_OPTIONS.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        className="acc-cat-btn"
                        aria-pressed={avatarCat === c.id}
                        onClick={() => setAvatarCat(c.id)}
                      >
                        {c.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="acc-av-grid" role="group" aria-label="Selecciona tu avatar">
                  {visibleAvatars.map((av) => (
                    <button
                      key={av.id}
                      type="button"
                      className="acc-av-tile"
                      aria-pressed={avatarId === av.id}
                      onClick={() => setAvatarId(av.id)}
                      title={`${av.name} — ${av.trait}`}
                    >
                      <span
                        className="acc-av-tile-img"
                        aria-hidden="true"
                        dangerouslySetInnerHTML={{ __html: av.svg }}
                      />
                      <span>{av.name}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="acc-form-grid">
                <label className="acc-field">
                  Nombre completo
                  <input
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    minLength={2}
                    maxLength={80}
                    required
                    placeholder="Tu nombre y apellido"
                  />
                </label>

                <label className="acc-field">
                  Seudónimo (Reto 1K - 10K / Ranking)
                  <input
                    type="text"
                    value={rankingAlias}
                    onChange={(e) => setRankingAlias(e.target.value)}
                    maxLength={24}
                    placeholder="Ej. ToroDisciplinado"
                  />
                  <small>De 2 a 24 caracteres. Se muestra en el ranking en lugar de tu correo.</small>
                </label>

                <label className="acc-field">
                  País
                  <select
                    value={country}
                    onChange={(e) => handleCountryChange(e.target.value)}
                    autoComplete="country-name"
                  >
                    <option value="">Selecciona tu país…</option>
                    <optgroup label="Países principales">
                      {FEATURED_COUNTRIES.map((c) => (
                        <option key={c.iso2} value={c.name}>
                          {c.flag} {c.name}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label="Otros países">
                      {OTHER_COUNTRIES.map((c) => (
                        <option key={c.iso2} value={c.name}>
                          {c.flag} {c.name}
                        </option>
                      ))}
                    </optgroup>
                  </select>
                  <small>Se usa para sincronizar tu código de área.</small>
                </label>

                <div className="acc-field">
                  <label htmlFor="acc-phone-local">Teléfono / WhatsApp</label>
                  <div className="acc-phone-row">
                    <select
                      id="acc-phone-dial"
                      aria-label="Código de área (lada)"
                      value={dialCode}
                      onChange={(e) => {
                        setDialCode(e.target.value);
                        setAutoDetectedDial(false);
                      }}
                    >
                      <option value="">Lada…</option>
                      {DIAL_CODE_OPTIONS.map((opt) => (
                        <option key={opt.dialCode} value={opt.dialCode} title={opt.label}>
                          {opt.shortLabel}
                        </option>
                      ))}
                    </select>
                    <input
                      id="acc-phone-local"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      value={phoneLocal}
                      onChange={(e) => handlePhoneInput(e.target.value)}
                      maxLength={25}
                      placeholder="Solo tu número (ej. 5512345678)"
                    />
                  </div>
                  <small>
                    {dialCode && phoneLocal
                      ? `Formato normalizado: ${dialCode} ${phoneLocal}`
                      : autoDetectedDial && dialCode
                        ? `Código ${dialCode} detectado por tu ubicación (puedes cambiarlo).`
                        : !dialCode
                          ? 'No se detectó tu código automáticamente; selecciónalo en la lista.'
                          : 'Escribe únicamente tu número sin el código de país.'}
                  </small>
                </div>

                <label className="acc-field span-2">
                  Correo electrónico (solo lectura)
                  <input type="email" value={email} readOnly />
                  <small>
                    Tu correo está vinculado a tu membresía. Si necesitas cambiarlo, contacta a soporte.
                  </small>
                </label>
              </div>

              <div className="acc-chips-block">
                <span className="acc-chips-lbl">Preferencia de aprendizaje</span>
                <div className="acc-path-group" role="group" aria-label="Preferencia de aprendizaje">
                  <button
                    type="button"
                    className="acc-path-opt"
                    aria-pressed={learningPath === 'roadmap'}
                    onClick={() => setLearningPath('roadmap')}
                  >
                    <strong>Ruta Guiada (Mapa de Ruta)</strong>
                    <span>Aprende paso a paso con lecciones y simuladores.</span>
                  </button>
                  <button
                    type="button"
                    className="acc-path-opt"
                    aria-pressed={learningPath === 'advanced'}
                    onClick={() => setLearningPath('advanced')}
                  >
                    <strong>Acceso Directo (Avanzado)</strong>
                    <span>Ir directo a bitácora, radar y herramientas.</span>
                  </button>
                </div>
              </div>

              <label className="acc-toggle-row">
                <input
                  type="checkbox"
                  checked={rankingOptIn}
                  onChange={(e) => setRankingOptIn(e.target.checked)}
                />
                <span>
                  <strong>Mostrarme en el Ranking oficial del Reto 1K - 10K</strong>
                  <small>
                    Solo se mostrará tu seudónimo y avatar, nunca tu correo ni información privada.
                  </small>
                </span>
              </label>

              <div className="acc-save-bar">
                <div>
                  {feedback ? (
                    <span className={`acc-feedback ${feedback.kind}`} role="status">
                      {feedback.kind === 'ok' ? (
                        <Check size={14} style={{ display: 'inline', verticalAlign: '-2px', marginRight: 5 }} />
                      ) : null}
                      {feedback.msg}
                    </span>
                  ) : null}
                </div>
                <button type="submit" className="btn" disabled={saving}>
                  <Save size={15} /> {saving ? 'Guardando…' : 'Guardar cambios'}
                </button>
              </div>
            </form>
          </div>

          <div className="acc-col">
            <section className="acc-card" aria-label="Membresía y vigencia">
              <div className="acc-card-head">
                <div>
                  <h2>Tipo de Cuenta y Vigencia</h2>
                  <p>Estado actual de tu membresía, límites y herramientas incluidas.</p>
                </div>
                <CalendarClock size={20} color="var(--lime)" aria-hidden="true" />
              </div>

              <dl className="acc-info-list">
                <div className="acc-info-row">
                  <dt>Tipo de cuenta</dt>
                  <dd>{roleLabel}</dd>
                </div>
                <div className="acc-info-row">
                  <dt>Plan</dt>
                  <dd>
                    <span className={`plan-pill ${planTier === 'pro' ? 'pro' : 'core'}`}>{planName}</span>
                  </dd>
                </div>
                <div className="acc-info-row">
                  <dt>Estado</dt>
                  <dd>
                    <span className={statusBadgeClass(status, isGracePeriod)}>{statusLabel}</span>
                  </dd>
                </div>
                <div className="acc-info-row">
                  <dt>Vigencia</dt>
                  <dd>
                    <span>{expiresFormatted}</span>
                    {!isStaff && isGracePeriod && graceEndsAt ? (
                      <span className="badge past_due">Gracia hasta {formatDateEs(graceEndsAt)}</span>
                    ) : null}
                    {!isStaff && !isGracePeriod && daysUntilExpiry !== null ? (
                      <span className={isExpiringSoon ? 'badge past_due' : 'badge active'}>
                        {daysUntilExpiry} {daysUntilExpiry === 1 ? 'día restante' : 'días restantes'}
                      </span>
                    ) : null}
                  </dd>
                </div>
                <div className="acc-info-row">
                  <dt>Origen de alta</dt>
                  <dd>{sourceLabel}</dd>
                </div>
                <div className="acc-info-row">
                  <dt>Ciclos Reto 1K - 10K</dt>
                  <dd>
                    {isStaff || reto21MaxCycles === null
                      ? 'Ilimitados'
                      : `Hasta ${reto21MaxCycles} ${reto21MaxCycles === 1 ? 'ciclo' : 'ciclos'}`}
                  </dd>
                </div>
                <div className="acc-info-row">
                  <dt>Límite diario Geny IA</dt>
                  <dd className="num">{aiDailyLimit} mensajes/día</dd>
                </div>
              </dl>

              <div className="acc-kpi-grid">
                <div className="acc-kpi">
                  <span>Días activos</span>
                  <strong className="num">{activeDaysCount}</strong>
                </div>
                <div className="acc-kpi">
                  <span>Reto 1K - 10K</span>
                  <strong className="num">{retoDays} {retoDays === 1 ? 'sesión' : 'sesiones'}</strong>
                </div>
                <div className="acc-kpi">
                  <span>Operaciones</span>
                  <strong className="num">{tradesCount}</strong>
                </div>
                <div className="acc-kpi">
                  <span>Puntaje general</span>
                  <strong className="num">{generalScore !== null ? `${generalScore}%` : '—'}</strong>
                </div>
              </div>

              <div className="acc-chips-block">
                <span className="acc-chips-lbl">Herramientas incluidas ({includedTools.length})</span>
                <div className="acc-chips">
                  {includedTools.map((t) => (
                    <span key={t.key} className="acc-chip">
                      {t.label}
                    </span>
                  ))}
                </div>
              </div>

              {includedRadar.length > 0 ? (
                <div className="acc-chips-block">
                  <span className="acc-chips-lbl">Universos del Radar</span>
                  <div className="acc-chips">
                    {includedRadar.map((u) => (
                      <span key={u.key} className="acc-chip">
                        {u.label}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              {(!isStaff && (planTier === 'core' || isExpiringSoon || isGracePeriod || !allowed) && renewUrl) ||
              supportWhatsappUrl ? (
                <div className="acc-actions">
                  {!isStaff &&
                  (planTier === 'core' || isExpiringSoon || isGracePeriod || !allowed) &&
                  renewUrl ? (
                    <a href={renewUrl} target="_blank" rel="noopener noreferrer" className="btn sm">
                      <Sparkles size={14} />{' '}
                      {!allowed || isGracePeriod || isExpiringSoon ? 'Renovar membresía' : 'Mejorar a Pro'}
                    </a>
                  ) : null}
                  {supportWhatsappUrl ? (
                    <a
                      href={supportWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn sm ghost"
                    >
                      <MessageCircle size={14} /> Soporte WhatsApp
                    </a>
                  ) : null}
                </div>
              ) : null}
            </section>

            <section className="acc-card" aria-label="Seguridad y sesión">
              <div className="acc-card-head">
                <div>
                  <h2>Seguridad y Sesión</h2>
                  <p>Gestiona tu contraseña o cierra tu sesión en este dispositivo.</p>
                </div>
              </div>
              <div className="acc-sec-row">
                <a href="/actualizar-clave" className="btn sm ghost">
                  <KeyRound size={15} /> Cambiar contraseña
                </a>
                <SignOutButton className="btn sm danger" />
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
