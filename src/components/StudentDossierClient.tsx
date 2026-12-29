'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type {
  MembershipRow,
  MentorNoteRow,
  ProfileRow,
  Reto21EntryRow,
  UserAppStateRow,
  UserEventRow,
} from '@/lib/database.types';
import {
  PLAN_NAMES,
  PLAN_OPTIONS,
  STATUS_LABELS,
  addOneYearDateInput,
  resolveEffectiveMembershipStatus,
  resolvePlanTier,
} from '@/lib/membership';
import {
  DIAL_CODE_OPTIONS,
  FEATURED_COUNTRIES,
  OTHER_COUNTRIES,
  normalizePhoneNumber,
  resolveCountry,
  splitNormalizedPhone,
} from '@/lib/countries';
import {
  ArrowLeft,
  MessageCircle,
  Send,
  Trash2,
  CheckCircle2,
  XCircle,
  Save,
  ExternalLink,
  Mail,
  KeyRound,
  Copy,
} from 'lucide-react';

function generateTempPassword(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789abcdefghjkmnpqrstuvwxyz';
  const bytes = new Uint8Array(7);
  crypto.getRandomValues(bytes);
  let suffix = '';
  for (let i = 0; i < bytes.length; i++) {
    suffix += alphabet[bytes[i] % alphabet.length];
  }
  return `Geny-${suffix}`;
}

const DIAG_LABELS: Record<string, [string, string[]]> = {
  registro: ['Registro de gastos', ['Nunca', 'A veces', 'Siempre']],
  ahorro: ['Porcentaje de ahorro', ['Nada', 'Menos del 10 %', '10 a 20 %', 'Más del 20 %']],
  fondo: ['Fondo de emergencia', ['No', '1 a 3 meses', 'Más de 3 meses']],
  exp: ['Experiencia operando', ['Ninguna', 'Menos de 1 año', '1 a 3 años', 'Más de 3 años']],
  plan: ['Plan de trading', ['No', 'En la cabeza', 'Sí, escrito']],
  bit: ['Uso de bitácora', ['No', 'A veces', 'Siempre']],
  perdida: ['Reacción tras pérdida', ['Busco recuperarla rápido', 'Me frustro y paro', 'La analizo con calma']],
  rutina: ['Rutina pre-mercado', ['No', 'A veces', 'Todos los días']],
  sueno: ['Horas de sueño', ['Menos de 6', '6 a 7', 'Más de 7']],
};

const REGLAS_MAP: Record<string, string> = {
  sinstop: 'Operó sin stop',
  movistop: 'Movió el stop',
  sobreop: 'Sobreoperó',
  tamano: 'Tamaño excesivo',
  revancha: 'Revancha',
  fomo: 'Entró por FOMO',
  fuera: 'Fuera de horario/setup',
  riesgo: 'Pasó riesgo máx. del día',
};

export function StudentDossierClient({
  isAdmin,
  profile,
  membership,
  appState,
  events,
  initialNotes,
  aiCountRecent,
  reto21Entries = [],
  plans = [],
}: {
  isAdmin: boolean;
  profile: ProfileRow;
  membership: MembershipRow | null;
  appState: UserAppStateRow | null;
  events: UserEventRow[];
  initialNotes: MentorNoteRow[];
  aiCountRecent: number;
  reto21Entries?: Reto21EntryRow[];
  plans?: Array<{ id: string; slug: string; name: string; description: string }>;
}) {
  const router = useRouter();
  const rawPlanName =
    membership?.plan_name?.trim() ||
    PLAN_NAMES[resolvePlanTier(membership?.plan_name, profile.role)];
  const planChoices = plans.length > 0
    ? plans.map((p) => ({
        value: p.name,
        label: p.name,
        summary: p.description || '',
      }))
    : PLAN_OPTIONS.map((opt) => ({
        value: opt.value as string,
        label: opt.label as string,
        summary: opt.summary as string,
      }));
  const matchedChoice = planChoices.find(
    (c) => c.value.trim().toLowerCase() === rawPlanName.toLowerCase()
  );
  const initialPlanName = matchedChoice ? matchedChoice.value : rawPlanName;
  if (!matchedChoice && initialPlanName) {
    planChoices.push({
      value: initialPlanName,
      label: initialPlanName,
      summary: 'Plan actual',
    });
  }
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Editable membership & account state (no geolocation in Admin)
  const savedCountryMatch = resolveCountry(profile.country);
  const legacyCountry =
    !savedCountryMatch && profile.country.trim() ? profile.country.trim() : '';
  const initialPhoneParts = splitNormalizedPhone(
    profile.phone,
    savedCountryMatch?.dialCode || ''
  );

  const [fullName, setFullName] = useState(profile.full_name);
  const [email, setEmail] = useState(profile.email);
  const [country, setCountry] = useState(savedCountryMatch?.name || profile.country || '');
  const [phoneDial, setPhoneDial] = useState(initialPhoneParts.dialCode);
  const [phoneLocal, setPhoneLocal] = useState(initialPhoneParts.localNumber);
  const [role, setRole] = useState(profile.role);
  const [aiLimit, setAiLimit] = useState(
    profile.daily_ai_limit_override != null ? String(profile.daily_ai_limit_override) : ''
  );
  const [status, setStatus] = useState(membership?.status || 'inactive');
  const [source, setSource] = useState(membership?.source || 'manual');
  const [planName, setPlanName] = useState<string>(initialPlanName);
  const [startsAt, setStartsAt] = useState(
    (membership?.starts_at || profile.created_at).slice(0, 10)
  );
  const [expiresAt, setExpiresAt] = useState(
    membership?.expires_at ? membership.expires_at.slice(0, 10) : ''
  );
  const [newPassword, setNewPassword] = useState('');
  const [resendBusy, setResendBusy] = useState(false);
  const [tempPwdBusy, setTempPwdBusy] = useState(false);
  const [tempAccessMsg, setTempAccessMsg] = useState('');

  // Mentor notes state
  const [notes, setNotes] = useState<MentorNoteRow[]>(initialNotes);
  const [noteText, setNoteText] = useState('');
  const [noteTag, setNoteTag] = useState('seguimiento');

  const rawState = ((appState?.state && typeof appState.state === 'object'
    ? appState.state
    : {}) || {}) as Record<string, unknown>;
  const isDemo = appState ? appState.is_demo : true;
  const trades = Array.isArray(rawState.trades)
    ? (rawState.trades as Array<Record<string, unknown>>)
    : [];
  const metas = Array.isArray(rawState.metas)
    ? (rawState.metas as Array<Record<string, unknown>>)
    : [];
  const pedem = ((rawState.pedem && typeof rawState.pedem === 'object'
    ? rawState.pedem
    : {}) || {}) as Record<string, boolean>;
  const diag = ((rawState.diag && typeof rawState.diag === 'object'
    ? rawState.diag
    : {}) || {}) as Record<string, unknown>;
  const diagResp = ((diag.resp && typeof diag.resp === 'object'
    ? diag.resp
    : {}) || {}) as Record<string, unknown>;
  const r21 = ((rawState.r21 && typeof rawState.r21 === 'object'
    ? rawState.r21
    : {}) || {}) as Record<string, unknown>;
  const r21Dias = ((r21.dias && typeof r21.dias === 'object'
    ? r21.dias
    : {}) || {}) as Record<string, Record<string, unknown>>;

  const brokenRulesCount: Record<string, number> = {};
  Object.values(r21Dias).forEach((d) => {
    if (!d?.cerrado) return;
    const rev = (d.rev as Record<string, unknown>) || {};
    const reglas = Array.isArray(rev.reglas) ? (rev.reglas as string[]) : [];
    reglas.forEach((k) => {
      brokenRulesCount[k] = (brokenRulesCount[k] || 0) + 1;
    });
  });

  const cleanWhatsapp =
    phoneLocal.replace(/\D/g, '').length >= 6
      ? `${phoneDial || ''}${phoneLocal}`.replace(/[^\d]/g, '')
      : '';

  function handleCountryChange(nextCountryName: string) {
    const prevCountry = resolveCountry(country);
    const nextCountry = resolveCountry(nextCountryName);
    setCountry(nextCountryName);
    if (nextCountry && (!phoneDial || !phoneLocal || phoneDial === prevCountry?.dialCode)) {
      setPhoneDial(nextCountry.dialCode);
    }
  }

  function handlePhoneInput(raw: string) {
    if (raw.trim().startsWith('+') || raw.trim().startsWith('00')) {
      const parsed = splitNormalizedPhone(raw, phoneDial);
      if (parsed.dialCode) setPhoneDial(parsed.dialCode);
      setPhoneLocal(parsed.localNumber.slice(0, 15));
      return;
    }
    setPhoneLocal(raw.replace(/\D/g, '').slice(0, 15));
  }

  const effectiveStatus = resolveEffectiveMembershipStatus(
    status,
    role,
    expiresAt ? expiresAt + 'T23:59:59Z' : null
  );

  async function handleSaveAccount(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (startsAt && expiresAt && expiresAt < startsAt) {
      setErrorMsg('La fecha de baja no puede ser anterior a la fecha de alta.');
      return;
    }
    const normalizedPhone = normalizePhoneNumber(phoneDial, phoneLocal);
    if (!normalizedPhone.ok) {
      setErrorMsg(normalizedPhone.error);
      return;
    }
    setBusy(true);
    setFeedback('');
    setErrorMsg('');

    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          userId: profile.id,
          fullName,
          email: email !== profile.email ? email : undefined,
          phone: normalizedPhone.value,
          country,
          role,
          dailyAiLimitOverride: aiLimit === '' ? null : Number(aiLimit),
          status,
          source,
          planName,
          startsAt: startsAt ? new Date(startsAt + 'T12:00:00Z').toISOString() : undefined,
          expiresAt: expiresAt ? new Date(expiresAt + 'T23:59:59Z').toISOString() : null,
          newPassword: newPassword || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudieron guardar los cambios');
      } else {
        setNewPassword('');
        setFeedback('Ficha y membresía actualizadas correctamente.');
        router.refresh();
      }
    } catch {
      setErrorMsg('Error de conexión.');
    } finally {
      setBusy(false);
    }
  }

  async function handleResendAccessEmail() {
    setResendBusy(true);
    setFeedback('');
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/users/resend-access', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          userId: profile.id,
          email: profile.email,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo reenviar el correo de acceso.');
      } else {
        const sentTo = data.email || profile.email;
        setFeedback(
          data.mode === 'invite'
            ? `Invitación de bienvenida reenviada a ${sentTo}.`
            : `Correo para crear/restablecer contraseña enviado a ${sentTo}.`
        );
        router.refresh();
      }
    } catch {
      setErrorMsg('Error de red al reenviar el correo.');
    } finally {
      setResendBusy(false);
    }
  }

  function handleGenerateTempPassword() {
    setErrorMsg('');
    setNewPassword(generateTempPassword());
  }

  async function copyTempAccessMessage(text: string) {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
        setFeedback('Mensaje de acceso copiado al portapapeles.');
        return;
      }
    } catch {
      // Clipboard may be blocked on non-HTTPS/unfocused contexts
    }
    setFeedback('Contraseña temporal asignada. Copia el mensaje del recuadro verde abajo.');
  }

  async function handleApplyTempPasswordAndCopy() {
    const trimmed = newPassword.trim();
    if (trimmed.length > 0 && trimmed.length < 8) {
      setErrorMsg(
        'La contraseña debe tener al menos 8 caracteres, o déjala vacía para generar una automática.'
      );
      return;
    }

    const confirmed = window.confirm(
      `¿Asignar una nueva contraseña temporal a ${profile.email}? Esto reemplazará cualquier contraseña anterior del usuario.`
    );
    if (!confirmed) return;

    const pwd = trimmed.length >= 8 ? trimmed : generateTempPassword();
    setNewPassword(pwd);
    setTempPwdBusy(true);
    setFeedback('');
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          userId: profile.id,
          newPassword: pwd,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudo asignar la contraseña temporal.');
        return;
      }

      const loginUrl = `${window.location.origin}/login`;
      const msg = `Hola ${profile.full_name}, ya tienes listo tu acceso a Geny Lab:\n\nAcceso: ${loginUrl}\nCorreo: ${profile.email}\nContraseña temporal: ${pwd}\n\nDespués de entrar podrás cambiarla si lo deseas.`;
      setTempAccessMsg(msg);
      setNewPassword('');
      await copyTempAccessMessage(msg);
      router.refresh();
    } catch {
      setErrorMsg('Error de conexión al asignar la contraseña temporal.');
    } finally {
      setTempPwdBusy(false);
    }
  }

  async function handleSyncGhl() {
    setBusy(true);
    setFeedback('');
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/ghl', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'sync_user', userId: profile.id }),
      });
      const data = await res.json();
      if (!res.ok) setErrorMsg(data.error || 'No se pudo enviar a GHL');
      else setFeedback('Estado completo del alumno enviado al Webhook de GHL.');
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  async function handleAddNote(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!noteText.trim()) return;
    setBusy(true);
    try {
      const res = await fetch('/api/admin/notes', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          studentId: profile.id,
          note: noteText,
          tag: noteTag,
        }),
      });
      const data = await res.json();
      if (res.ok && data.note) {
        setNotes((prev) => [data.note, ...prev]);
        setNoteText('');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteNote(id: string) {
    setBusy(true);
    try {
      const res = await fetch(`/api/admin/notes?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        setNotes((prev) => prev.filter((n) => n.id !== id));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="vhead" style={{ marginTop: 0 }}>
        <div>
          <Link
            href="/admin/alumnos"
            className="inline muted"
            style={{ fontSize: 13, textDecoration: 'none', marginBottom: 6 }}
          >
            <ArrowLeft size={14} /> Volver al listado de alumnos
          </Link>
          <h1>{profile.full_name}</h1>
          <p>
            {profile.email} · Etapa actual: <b style={{ color: 'var(--lime)' }}>{profile.stage}</b> · Alta:{' '}
            {startsAt || profile.created_at.slice(0, 10)} · Baja:{' '}
            {expiresAt || 'Sin límite'}
          </p>
        </div>

        <div className="inline">
          {cleanWhatsapp ? (
            <a
              href={`https://wa.me/${cleanWhatsapp}`}
              target="_blank"
              rel="noopener noreferrer"
              className="btn sm ghost"
              style={{ borderColor: 'rgba(0,255,148,.45)', color: 'var(--profit)' }}
            >
              <MessageCircle size={15} /> WhatsApp
            </a>
          ) : null}
          <button type="button" className="btn sm ghost" onClick={handleSyncGhl} disabled={busy}>
            <Send size={15} /> Sincronizar con GHL
          </button>
        </div>
      </div>

      {feedback ? <p className="r21ok">{feedback}</p> : null}
      {errorMsg ? <p className="r21alert">{errorMsg}</p> : null}

      <div className="adm-kpis">
        <div className="adm-kpi">
          <span className="lbl">Membresía</span>
          <span className="val" style={{ fontSize: 19, display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
            <span className={`plan-pill ${resolvePlanTier(planName, role)}`}>
              {planName || PLAN_NAMES[resolvePlanTier(planName, role)]}
            </span>
            <span className={`badge ${effectiveStatus}`}>
              {STATUS_LABELS[effectiveStatus] || effectiveStatus}
            </span>
          </span>
          <span className="sub">
            Origen: {source.toUpperCase()} · Alta: {startsAt || profile.created_at.slice(0, 10)} · Baja:{' '}
            {expiresAt || 'Sin límite'}
          </span>
        </div>

        <div className="adm-kpi">
          <span className="lbl">Progreso General</span>
          <span className="val" style={{ color: 'var(--lime)' }}>
            {appState?.general_score ?? 0}%
          </span>
          <span className="sub">{isDemo ? 'Aún en datos de ejemplo' : 'Con datos propios'}</span>
        </div>

        <div className="adm-kpi">
          <span className="lbl">Reto 1K - 10K</span>
          <span className="val">{appState?.reto21_closed_days ?? 0} sesiones</span>
          <span className="sub">{profile.active_days_count} días activos totales</span>
        </div>

        <div className="adm-kpi">
          <span className="lbl">Trading (P&amp;L · Acierto)</span>
          <span className={`val ${(appState?.total_pnl ?? 0) >= 0 ? 'up' : 'down'}`}>
            {(appState?.total_pnl ?? 0) >= 0 ? '+' : '-'}$
            {Math.abs(Number(appState?.total_pnl ?? 0)).toFixed(0)}
          </span>
          <span className="sub">
            {appState?.trades_count ?? 0} trades · WR {appState?.win_rate ?? 0}% · Plan{' '}
            {appState?.plan_adherence ?? 0}%
          </span>
        </div>

        <div className="adm-kpi">
          <span className="lbl">Finanzas &amp; Hábitos</span>
          <span className="val">{appState?.savings_rate ?? 0}%</span>
          <span className="sub">
            Tasa ahorro · {appState?.checkins_count ?? 0} check-ins · {aiCountRecent} msjs IA
          </span>
        </div>
      </div>

      <div className="duo" style={{ marginBottom: 18 }}>
        {/* Panel 1: Gestión de cuenta y membresía */}
        <div className="panel">
          <div className="ph">
            <h2>Cuenta y Membresía</h2>
            {membership?.external_subscription_id ? (
              <span className="tag num">ID: {membership.external_subscription_id}</span>
            ) : null}
          </div>

          <form className="f" onSubmit={handleSaveAccount}>
            <div className="r2">
              <label>
                Nombre
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  disabled={!isAdmin}
                />
              </label>
              <label>
                Correo (login)
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={!isAdmin}
                />
              </label>
            </div>

            <div className="r2">
              <div className="adm-field">
                <label htmlFor="dossier-country">País</label>
                <select
                  id="dossier-country"
                  value={country}
                  onChange={(e) => handleCountryChange(e.target.value)}
                  disabled={!isAdmin}
                >
                  <option value="">Selecciona país…</option>
                  {legacyCountry ? (
                    <option value={legacyCountry}>{legacyCountry} (valor previo)</option>
                  ) : null}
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
              </div>

              <div className="adm-field">
                <label htmlFor="dossier-phone-local">WhatsApp</label>
                <div className="adm-phone-row">
                  <select
                    id="dossier-phone-dial"
                    aria-label="Código de área (lada)"
                    value={phoneDial}
                    onChange={(e) => setPhoneDial(e.target.value)}
                    disabled={!isAdmin}
                  >
                    <option value="">Lada…</option>
                    {DIAL_CODE_OPTIONS.map((opt) => (
                      <option key={opt.dialCode} value={opt.dialCode} title={opt.label}>
                        {opt.shortLabel}
                      </option>
                    ))}
                  </select>
                  <input
                    id="dossier-phone-local"
                    type="tel"
                    inputMode="numeric"
                    value={phoneLocal}
                    onChange={(e) => handlePhoneInput(e.target.value)}
                    maxLength={25}
                    placeholder="Solo dígitos"
                    disabled={!isAdmin}
                  />
                </div>
                {phoneDial && phoneLocal ? (
                  <small className="num">Normalizado: {phoneDial} {phoneLocal}</small>
                ) : null}
              </div>
            </div>

            <div className="r2">
              <label>
                Estado de membresía
                <select
                  value={status}
                  onChange={(e) => setStatus(e.target.value)}
                  disabled={!isAdmin}
                >
                  <option value="active">Activa</option>
                  <option value="past_due">Pago atrasado (en gracia)</option>
                  <option value="paused">Pausada</option>
                  <option value="canceled">Cancelada</option>
                  <option value="expired">Vencida</option>
                  <option value="refunded">Reembolsada</option>
                  <option value="inactive">Inactiva</option>
                </select>
              </label>

              <label>
                Origen
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  disabled={!isAdmin}
                >
                  <option value="manual">Manual / Beca</option>
                  <option value="hotmart">Hotmart</option>
                  <option value="whop">Whop</option>
                  <option value="ghl">GoHighLevel (GHL)</option>
                </select>
              </label>
            </div>

            <div className="r2">
              <label>
                Fecha de alta
                <input
                  type="date"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  disabled={!isAdmin}
                />
              </label>

              <div className="adm-field">
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <label htmlFor="dossier-expires-at" style={{ whiteSpace: 'nowrap' }}>
                    Fecha de baja
                  </label>
                  {isAdmin && startsAt ? (
                    <button
                      type="button"
                      onClick={() => setExpiresAt(addOneYearDateInput(startsAt))}
                      disabled={busy}
                      style={{
                        background: 'none',
                        border: 0,
                        padding: 0,
                        color: 'var(--lime)',
                        fontSize: 11.5,
                        textDecoration: 'underline',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      +1 año desde alta
                    </button>
                  ) : null}
                </div>
                <input
                  id="dossier-expires-at"
                  type="date"
                  value={expiresAt}
                  onChange={(e) => setExpiresAt(e.target.value)}
                  disabled={!isAdmin}
                  title="Déjalo vacío para acceso sin límite"
                />
                <small>Vacío = sin límite</small>
              </div>
            </div>

            <div className="r2">
              <label>
                Rol
                <select value={role} onChange={(e) => setRole(e.target.value)} disabled={!isAdmin}>
                  <option value="student">Alumno</option>
                  <option value="mentor">Mentor</option>
                  <option value="admin">Administrador</option>
                </select>
              </label>

              <label>
                Perfil de membresía
                <select
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  disabled={!isAdmin}
                >
                  {planChoices.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}{opt.summary ? ` (${opt.summary})` : ''}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="r2">
              <label>
                Cuota diaria IA personalizada
                <input
                  type="number"
                  min={0}
                  max={1000}
                  value={aiLimit}
                  onChange={(e) => setAiLimit(e.target.value)}
                  placeholder="Por defecto global"
                  disabled={!isAdmin}
                />
              </label>

              <div style={{ display: 'grid', gap: 5, alignContent: 'start' }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <label htmlFor="dossier-new-password">Asignar nueva contraseña (opcional)</label>
                  {isAdmin ? (
                    <button
                      type="button"
                      onClick={handleGenerateTempPassword}
                      disabled={busy || resendBusy || tempPwdBusy}
                      style={{
                        background: 'none',
                        border: 0,
                        padding: 0,
                        color: 'var(--lime)',
                        fontSize: 12,
                        textDecoration: 'underline',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      Generar temporal
                    </button>
                  ) : null}
                </div>
                <input
                  id="dossier-new-password"
                  type="text"
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Solo si deseas cambiarla"
                  disabled={!isAdmin}
                />
              </div>
            </div>

            {isAdmin ? (
              <div
                style={{
                  border: '1px solid var(--line)',
                  borderRadius: 10,
                  padding: 12,
                  background: 'rgba(255,255,255,0.015)',
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--muted)' }}>
                  Soporte rápido de acceso
                </div>
                <div className="inline" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="btn sm ghost"
                    onClick={handleResendAccessEmail}
                    disabled={busy || resendBusy || tempPwdBusy}
                  >
                    <Mail size={14} />
                    {resendBusy ? 'Enviando correo…' : 'Reenviar correo de acceso'}
                  </button>
                  <button
                    type="button"
                    className="btn sm ghost"
                    onClick={handleApplyTempPasswordAndCopy}
                    disabled={busy || resendBusy || tempPwdBusy}
                    style={{ borderColor: 'rgba(140,255,46,.45)', color: 'var(--lime)' }}
                  >
                    <KeyRound size={14} />
                    {tempPwdBusy
                      ? 'Generando y guardando…'
                      : 'Asignar clave temporal y copiar mensaje'}
                  </button>
                </div>

                {tempAccessMsg ? (
                  <div
                    style={{
                      background: 'rgba(140,255,46,0.07)',
                      border: '1px solid rgba(140,255,46,0.3)',
                      borderRadius: 8,
                      padding: 10,
                      display: 'grid',
                      gap: 8,
                    }}
                  >
                    <pre
                      style={{
                        margin: 0,
                        whiteSpace: 'pre-wrap',
                        fontFamily: 'inherit',
                        fontSize: 12.5,
                        color: 'var(--fg)',
                      }}
                    >
                      {tempAccessMsg}
                    </pre>
                    <div className="inline" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn sm ghost"
                        onClick={() => copyTempAccessMessage(tempAccessMsg)}
                      >
                        <Copy size={13} /> Copiar mensaje
                      </button>
                      {cleanWhatsapp ? (
                        <a
                          href={`https://wa.me/${cleanWhatsapp}?text=${encodeURIComponent(tempAccessMsg)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn sm ghost"
                          style={{ borderColor: 'rgba(0,255,148,.45)', color: 'var(--profit)' }}
                        >
                          <MessageCircle size={13} /> Enviar por WhatsApp
                        </a>
                      ) : null}
                      <button
                        type="button"
                        className="btn sm ghost"
                        onClick={() => setTempAccessMsg('')}
                      >
                        Ocultar
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {isAdmin ? (
              <button
                type="submit"
                className="btn sm"
                disabled={busy || resendBusy || tempPwdBusy}
                style={{ justifySelf: 'start' }}
              >
                <Save size={15} /> Guardar cambios
              </button>
            ) : null}
          </form>
        </div>

        {/* Panel 2: Notas privadas del mentor */}
        <div className="panel">
          <div className="ph">
            <h2>Notas de Seguimiento y Mentoría</h2>
            <span className="muted" style={{ fontSize: 12.5 }}>
              Privado para Admins y Mentores
            </span>
          </div>

          <form className="f" onSubmit={handleAddNote} style={{ marginBottom: 14 }}>
            <div className="inline">
              <select
                value={noteTag}
                onChange={(e) => setNoteTag(e.target.value)}
                style={{ width: 150 }}
                aria-label="Etiqueta de nota"
              >
                <option value="seguimiento">Seguimiento</option>
                <option value="logro">Logro / Avance</option>
                <option value="riesgo">Alerta / Riesgo</option>
                <option value="soporte">Soporte / Acceso</option>
              </select>
              <button type="submit" className="btn sm" disabled={busy}>
                Agregar nota
              </button>
            </div>
            <textarea
              rows={2}
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Escribe acuerdos de mentoría, observaciones de su bitácora o motivo de contacto…"
              required
            />
          </form>

          <div style={{ display: 'grid', gap: 8, maxHeight: 260, overflowY: 'auto' }}>
            {notes.length === 0 ? (
              <div className="empty" style={{ padding: 16 }}>
                Aún no hay notas internas para este alumno.
              </div>
            ) : (
              notes.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: '10px 12px',
                    background: 'rgba(255,255,255,.03)',
                    border: '1px solid var(--line)',
                    borderRadius: 10,
                  }}
                >
                  <div className="inline" style={{ justifyContent: 'space-between', marginBottom: 4 }}>
                    <span className="inline" style={{ fontSize: 12 }}>
                      <span className="tag">{n.tag}</span>
                      <span className="muted">
                        por {n.author_name} · {n.created_at.slice(0, 10)}
                      </span>
                    </span>
                    <button
                      type="button"
                      className="x"
                      onClick={() => handleDeleteNote(n.id)}
                      aria-label="Eliminar nota"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                  <p style={{ margin: 0, fontSize: 13.5, whiteSpace: 'pre-wrap' }}>{n.note}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Diagnóstico, PEDEM y Reto 21 */}
      <div className="duo" style={{ marginBottom: 18 }}>
        <div className="panel">
          <div className="ph">
            <h2>Diagnóstico Inicial y Ciclo PEDEM</h2>
            <span className="tag">{diag.hecho ? 'Diagnóstico completado' : 'Pendiente'}</span>
          </div>

          <div className="inline" style={{ marginBottom: 14 }}>
            {['planear', 'ejecutar', 'documentar', 'evaluar', 'mejorar'].map((k) => (
              <span
                key={k}
                className={`badge ${pedem[k] ? 'active' : ''}`}
                style={{ textTransform: 'capitalize' }}
              >
                {pedem[k] ? '✓ ' : ''}
                {k}
              </span>
            ))}
          </div>

          {Object.keys(diagResp).length === 0 ? (
            <div className="empty" style={{ padding: 16 }}>
              El alumno todavía no responde el cuestionario diagnóstico.
            </div>
          ) : (
            <div style={{ display: 'grid', gap: 6, fontSize: 13.5 }}>
              {Object.entries(DIAG_LABELS).map(([k, [label, opts]]) => {
                const idx = Number(diagResp[k]);
                if (Number.isNaN(idx) || !opts[idx]) return null;
                return (
                  <div
                    key={k}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: 10,
                      padding: '6px 0',
                      borderBottom: '1px solid #141E28',
                    }}
                  >
                    <span className="muted">{label}</span>
                    <b>{opts[idx]}</b>
                  </div>
                );
              })}
              {diagResp.meta ? (
                <div style={{ paddingTop: 6 }}>
                  <span className="muted">Meta principal declarada: </span>
                  <b style={{ color: 'var(--lime)' }}>{String(diagResp.meta)}</b>
                </div>
              ) : null}
            </div>
          )}
        </div>

        <div className="panel">
          {(() => {
            const activeCycle = Math.max(1, Number(profile.reto21_active_cycle || 1));
            const cycleV2 = reto21Entries.filter((e) => Number(e.cycle_number || 1) === activeCycle);
            const effectiveV2 =
              cycleV2.length > 0
                ? cycleV2
                : reto21Entries.length > 0
                  ? reto21Entries.filter(
                      (e) => Number(e.cycle_number || 1) === Number(reto21Entries[0].cycle_number || 1)
                    )
                  : [];

            if (effectiveV2.length > 0) {
              const displayCycle = Number(effectiveV2[0].cycle_number || activeCycle);
              const sentCounts: Record<string, number> = {};
              let netV2 = 0;
              for (const row of effectiveV2) {
                netV2 += Number(row.total_gains || 0) - Number(row.total_losses || 0);
                for (const s of row.sentiments || []) {
                  if (s) sentCounts[s] = (sentCounts[s] || 0) + 1;
                }
              }
              const withEvidence = effectiveV2
                .filter((r) => r.account_screenshot_url || r.playbook_screenshot_url)
                .slice(-4);

              return (
                <>
                  <div className="ph">
                    <h2>Mapa del Reto 1K - 10K · Ciclo #{displayCycle}</h2>
                    <span className="num muted">
                      {effectiveV2.length} {effectiveV2.length === 1 ? 'sesión' : 'sesiones'} · Neto{' '}
                      <b className={netV2 >= 0 ? 'up' : 'down'}>
                        {netV2 >= 0 ? '+' : '-'}${Math.abs(netV2).toFixed(0)}
                      </b>
                    </span>
                  </div>

                  <div className="days21" style={{ marginBottom: 14 }}>
                    {Array.from({ length: 21 }, (_, i) => {
                      const entry = effectiveV2[i];
                      const pnl = entry
                        ? Number(entry.total_gains || 0) - Number(entry.total_losses || 0)
                        : 0;
                      return (
                        <div
                          key={i + 1}
                          className={`d21 ${entry ? 'on' : ''}`}
                          title={
                            entry
                              ? `Día ${i + 1} (${String(entry.entry_date).slice(0, 10)}) · ${entry.account_type} · ${
                                  entry.did_trade ? `P&L $${pnl.toFixed(2)}` : 'No operó'
                                }`
                              : `Día ${i + 1}: pendiente`
                          }
                        >
                          {i + 1}
                        </div>
                      );
                    })}
                  </div>

                  {Object.keys(sentCounts).length > 0 ? (
                    <div style={{ marginBottom: 12 }}>
                      <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>
                        Sentimientos predominantes en Ciclo #{displayCycle}:
                      </div>
                      <div className="inline">
                        {Object.entries(sentCounts)
                          .sort((a, b) => b[1] - a[1])
                          .slice(0, 6)
                          .map(([s, cnt]) => (
                            <span key={s} className="tag">
                              {s}: {cnt}d
                            </span>
                          ))}
                      </div>
                    </div>
                  ) : null}

                  {withEvidence.length > 0 ? (
                    <div>
                      <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>
                        Últimas capturas adjuntas:
                      </div>
                      <div className="inline" style={{ gap: 6 }}>
                        {withEvidence.map((ev) => (
                          <span key={ev.id} className="inline" style={{ gap: 4 }}>
                            <span className="tag num">{String(ev.entry_date).slice(5, 10)}</span>
                            {ev.account_screenshot_url ? (
                              <a
                                href={ev.account_screenshot_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn sm ghost"
                              >
                                Cuenta <ExternalLink size={11} />
                              </a>
                            ) : null}
                            {ev.playbook_screenshot_url ? (
                              <a
                                href={ev.playbook_screenshot_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn sm ghost"
                              >
                                Playbook <ExternalLink size={11} />
                              </a>
                            ) : null}
                          </span>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              );
            }

            return (
              <>
                <div className="ph">
                  <h2>Mapa del Reto 1K - 10K y Reglas Rotas</h2>
                  <span className="num muted">{appState?.reto21_closed_days ?? 0} sesiones</span>
                </div>

                <div className="days21" style={{ marginBottom: 14 }}>
                  {Array.from({ length: 21 }, (_, i) => {
                    const dayNum = String(i + 1);
                    const d = r21Dias[dayNum];
                    const closed = Boolean(d?.cerrado);
                    const rev = (d?.rev as Record<string, unknown>) || {};
                    return (
                      <div
                        key={dayNum}
                        className={`d21 ${closed ? 'on' : ''}`}
                        title={
                          closed
                            ? `Día ${dayNum} (${d?.fecha || ''}) · Disciplina: ${rev.disciplina || '-'}/10`
                            : `Día ${dayNum}: pendiente`
                        }
                      >
                        {dayNum}
                      </div>
                    );
                  })}
                </div>

                {Object.keys(brokenRulesCount).length > 0 ? (
                  <div>
                    <div className="muted" style={{ fontSize: 12.5, marginBottom: 6 }}>
                      Reglas rotas reportadas por el alumno:
                    </div>
                    <div className="inline">
                      {Object.entries(brokenRulesCount)
                        .sort((a, b) => b[1] - a[1])
                        .map(([k, count]) => (
                          <span key={k} className="badge canceled">
                            {REGLAS_MAP[k] || k}: {count}x
                          </span>
                        ))}
                    </div>
                  </div>
                ) : (
                  <p className="hint">Sin reportes del nuevo Reto 1K - 10K aún.</p>
                )}
              </>
            );
          })()}
        </div>
      </div>

      {/* Bitácora reciente y Metas */}
      <div className="duo" style={{ marginBottom: 18 }}>
        <div className="panel">
          <div className="ph">
            <h2>Últimas Operaciones en Bitácora</h2>
            <span className="muted num" style={{ fontSize: 13 }}>
              {isDemo ? 'Modo ejemplo' : `${trades.length} registradas`}
            </span>
          </div>

          {isDemo || trades.length === 0 ? (
            <div className="empty" style={{ padding: 16 }}>
              {isDemo
                ? 'El alumno aún tiene cargados los datos de demostración.'
                : 'Aún no registra operaciones propias.'}
            </div>
          ) : (
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Operaciones del alumno">
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Activo</th>
                    <th>Setup / Plan</th>
                    <th>Emoción</th>
                    <th>Nota</th>
                  </tr>
                </thead>
                <tbody>
                  {trades
                    .slice()
                    .reverse()
                    .slice(0, 15)
                    .map((t, idx) => (
                      <tr key={String(t.id || idx)}>
                        <td className="num">{String(t.fecha || '')}</td>
                        <td>
                          <b>{String(t.activo || '')}</b>{' '}
                          <span className="muted" style={{ fontSize: 12 }}>
                            ({String(t.dir || '')})
                          </span>
                        </td>
                        <td>
                          {String(t.setup || '—')} ·{' '}
                          <span className={t.plan ? 'up' : 'down'}>{t.plan ? 'Plan ✓' : 'Sin plan'}</span>
                        </td>
                        <td>{String(t.emo || '—')}</td>
                        <td className="muted" style={{ maxWidth: 220 }}>
                          {String(t.nota || '—')}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="panel">
          <div className="ph">
            <h2>Historial de Hitos del Alumno</h2>
            <span className="muted num" style={{ fontSize: 13 }}>
              {events.length} eventos
            </span>
          </div>

          {events.length === 0 ? (
            <div className="empty" style={{ padding: 16 }}>
              Sin hitos registrados todavía.
            </div>
          ) : (
            <div className="table-wrapper" tabIndex={0} role="region" aria-label="Hitos del alumno">
              <table>
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Hito</th>
                    <th>Módulo</th>
                    <th>GHL</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((ev) => (
                    <tr key={ev.id}>
                      <td className="num">
                        {new Date(ev.created_at).toLocaleString('es', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td>
                        <span className="tag" style={{ color: 'var(--lime)' }}>
                          {ev.event_name}
                        </span>
                      </td>
                      <td className="muted">{ev.module || '—'}</td>
                      <td>
                        {ev.ghl_sent ? (
                          <CheckCircle2 size={15} color="var(--profit)" />
                        ) : ev.ghl_error ? (
                          <span title={ev.ghl_error}>
                            <XCircle size={15} color="var(--loss)" />
                          </span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!isDemo && metas.length > 0 ? (
            <div style={{ marginTop: 14 }}>
              <h3 style={{ fontSize: 15, marginBottom: 8 }}>Metas activas ({metas.length})</h3>
              <div style={{ display: 'grid', gap: 6 }}>
                {metas.map((m, idx) => (
                  <div
                    key={String(m.id || idx)}
                    className="inline"
                    style={{ justifyContent: 'space-between', fontSize: 13 }}
                  >
                    <span>{String(m.titulo || '')}</span>
                    <span className="num muted">
                      {Number(m.actual || 0).toLocaleString()} / {Number(m.objetivo || 0).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

