'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { NativeDialog } from '@/components/NativeDialog';
import {
  PLAN_NAMES,
  PLAN_OPTIONS,
  STATUS_LABELS,
  addOneYearDateInput,
  resolveEffectiveMembershipStatus,
  resolvePlanTier,
  todayDateInput,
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
  UserPlus,
  Download,
  Upload,
  Search,
  ExternalLink,
  CheckCircle2,
  PauseCircle,
  Ban,
  FileSpreadsheet,
  AlertCircle,
} from 'lucide-react';

interface ParsedBulkUser {
  lineNum: number;
  email: string;
  fullName: string;
  phone: string;
  country: string;
  planName: string;
  startsAt: string | null;
  expiresAt: string | null;
}

interface ParsedBulkResult {
  valid: ParsedBulkUser[];
  invalid: Array<{ lineNum: number; raw: string; reason: string }>;
  hasHeader: boolean;
  truncatedCount: number;
}

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;

function normalizeHeaderKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\s_-]+/g, '_');
}

function splitCsvLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === sep && !inQuotes) {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseCsvDateOnly(raw: string): string | null {
  const clean = raw.trim();
  if (!clean) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(clean)) return 'invalid';
  const ts = Date.parse(`${clean}T12:00:00Z`);
  if (Number.isNaN(ts)) return 'invalid';
  if (new Date(ts).toISOString().slice(0, 10) !== clean) return 'invalid';
  return clean;
}

interface PlanChoice {
  value: string;
  slug: string;
  label: string;
  summary: string;
}

export interface AdminPlanOption {
  id: string;
  slug: string;
  name: string;
  description: string;
}

function resolveBulkPlanName(raw: string, fallback: string, choices: PlanChoice[]): string {
  const clean = raw.trim();
  if (!clean) return fallback;
  const lower = clean.toLowerCase();
  const exact = choices.find(
    (c) =>
      c.label.trim().toLowerCase() === lower ||
      c.value.trim().toLowerCase() === lower ||
      c.slug.trim().toLowerCase() === lower
  );
  if (exact) return exact.value;
  if (/\bcore\b/i.test(clean)) return PLAN_NAMES.core;
  if (/^(pro|geny\s*lab\s*pro|geny\s*pro)$/i.test(clean)) return PLAN_NAMES.pro;
  return clean.slice(0, 80);
}

const HEADER_ALIASES: Record<string, keyof Pick<ParsedBulkUser, 'fullName' | 'email' | 'phone' | 'country' | 'planName' | 'startsAt' | 'expiresAt'>> = {
  nombre: 'fullName',
  nombre_completo: 'fullName',
  full_name: 'fullName',
  fullname: 'fullName',
  name: 'fullName',
  alumno: 'fullName',
  email: 'email',
  correo: 'email',
  correo_electronico: 'email',
  mail: 'email',
  telefono: 'phone',
  tel: 'phone',
  phone: 'phone',
  whatsapp: 'phone',
  celular: 'phone',
  pais: 'country',
  country: 'country',
  plan: 'planName',
  plan_name: 'planName',
  membresia: 'planName',
  perfil: 'planName',
  fecha_alta: 'startsAt',
  fecha_de_alta: 'startsAt',
  alta: 'startsAt',
  inicio: 'startsAt',
  starts_at: 'startsAt',
  fecha_baja: 'expiresAt',
  fecha_de_baja: 'expiresAt',
  baja: 'expiresAt',
  vencimiento: 'expiresAt',
  expira: 'expiresAt',
  expires_at: 'expiresAt',
};

function parseBulkCsvText(
  rawText: string,
  defaultPlanName: string,
  choices: PlanChoice[]
): ParsedBulkResult {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const rawLines = cleaned.split(/\r?\n/);
  const entries = rawLines
    .map((line, i) => ({ lineNum: i + 1, text: line.trim() }))
    .filter((e) => e.text.length > 0);

  if (!entries.length) {
    return { valid: [], invalid: [], hasHeader: false, truncatedCount: 0 };
  }

  const sample = entries[0].text;
  const sep = sample.includes('\t') ? '\t' : sample.includes(';') ? ';' : ',';

  const firstParts = splitCsvLine(entries[0].text, sep);
  const headerMap: Partial<Record<keyof ParsedBulkUser, number>> = {};
  let headerHits = 0;
  if (!firstParts.some((p) => p.includes('@'))) {
    firstParts.forEach((cell, idx) => {
      const mapped = HEADER_ALIASES[normalizeHeaderKey(cell)];
      if (mapped && headerMap[mapped] === undefined) {
        headerMap[mapped] = idx;
        headerHits++;
      }
    });
  }
  const hasHeader = headerHits >= 1 && headerMap.email !== undefined;
  const dataEntries = hasHeader ? entries.slice(1) : entries;

  const valid: ParsedBulkUser[] = [];
  const invalid: Array<{ lineNum: number; raw: string; reason: string }> = [];
  const seenEmails = new Set<string>();

  for (const entry of dataEntries) {
    const parts = splitCsvLine(entry.text, sep);
    let email = '';
    let fullName = '';
    let phone = '';
    let country = '';
    let rawPlan = '';
    let rawStart = '';
    let rawEnd = '';

    if (hasHeader) {
      email = (parts[headerMap.email!] || '').trim().toLowerCase();
      fullName = headerMap.fullName !== undefined ? parts[headerMap.fullName] || '' : '';
      phone = headerMap.phone !== undefined ? parts[headerMap.phone] || '' : '';
      country = headerMap.country !== undefined ? parts[headerMap.country] || '' : '';
      rawPlan = headerMap.planName !== undefined ? parts[headerMap.planName] || '' : '';
      rawStart = headerMap.startsAt !== undefined ? parts[headerMap.startsAt] || '' : '';
      rawEnd = headerMap.expiresAt !== undefined ? parts[headerMap.expiresAt] || '' : '';
    } else {
      const emailIdx = parts.findIndex((p) => p.includes('@'));
      if (emailIdx === -1) {
        invalid.push({ lineNum: entry.lineNum, raw: entry.text, reason: 'Sin correo válido' });
        continue;
      }
      email = (parts[emailIdx] || '').trim().toLowerCase();
      if (emailIdx === 0) {
        fullName = parts[1] || '';
        phone = parts[2] || '';
        country = parts[3] || '';
        rawPlan = parts[4] || '';
        rawStart = parts[5] || '';
        rawEnd = parts[6] || '';
      } else {
        fullName = parts.slice(0, emailIdx).filter(Boolean).join(' ');
        phone = parts[emailIdx + 1] || '';
        country = parts[emailIdx + 2] || '';
        rawPlan = parts[emailIdx + 3] || '';
        rawStart = parts[emailIdx + 4] || '';
        rawEnd = parts[emailIdx + 5] || '';
      }
    }

    if (!EMAIL_RE.test(email)) {
      invalid.push({ lineNum: entry.lineNum, raw: entry.text, reason: `Correo inválido (${email || 'vacío'})` });
      continue;
    }
    if (seenEmails.has(email)) {
      invalid.push({ lineNum: entry.lineNum, raw: entry.text, reason: `Correo duplicado en el archivo (${email})` });
      continue;
    }

    const startsAt = parseCsvDateOnly(rawStart);
    if (startsAt === 'invalid') {
      invalid.push({ lineNum: entry.lineNum, raw: entry.text, reason: `Fecha de alta inválida (${rawStart}, usa AAAA-MM-DD)` });
      continue;
    }
    const expiresAt = parseCsvDateOnly(rawEnd);
    if (expiresAt === 'invalid') {
      invalid.push({ lineNum: entry.lineNum, raw: entry.text, reason: `Fecha de baja inválida (${rawEnd}, usa AAAA-MM-DD)` });
      continue;
    }
    if (startsAt && expiresAt && expiresAt < startsAt) {
      invalid.push({ lineNum: entry.lineNum, raw: entry.text, reason: 'Fecha de baja anterior a la fecha de alta' });
      continue;
    }

    seenEmails.add(email);
    valid.push({
      lineNum: entry.lineNum,
      email,
      fullName: fullName.trim(),
      phone: phone.trim(),
      country: country.trim(),
      planName: resolveBulkPlanName(rawPlan, defaultPlanName, choices),
      startsAt,
      expiresAt,
    });
  }

  const truncatedCount = valid.length > 200 ? valid.length - 200 : 0;
  return { valid, invalid, hasHeader, truncatedCount };
}

export interface AdminUserRecord {
  id: string;
  pendingId: string | null;
  isPendingClaim: boolean;
  email: string;
  fullName: string;
  phone: string;
  country: string;
  role: string;
  stage: string;
  status: string;
  source: string;
  planName: string;
  startsAt: string | null;
  expiresAt: string | null;
  graceUntil: string | null;
  activeDays: number;
  lastActiveAt: string | null;
  lastModule: string;
  createdAt: string;
  isDemo: boolean;
  generalScore: number;
  retoDays: number;
  tradesCount: number;
  totalPnl: number;
  winRate: number;
}

export function AdminUsersClient({
  initialRecords,
  isAdmin,
  initialStatusFilter = 'all',
  plans = [],
}: {
  initialRecords: AdminUserRecord[];
  isAdmin: boolean;
  initialStatusFilter?: string;
  plans?: AdminPlanOption[];
}) {
  const router = useRouter();
  const planChoices = useMemo<PlanChoice[]>(() => {
    if (plans.length > 0) {
      return plans.map((p) => ({
        value: p.name,
        slug: p.slug,
        label: p.name,
        summary: p.description || '',
      }));
    }
    return PLAN_OPTIONS.map((opt) => ({
      value: opt.value,
      slug: opt.tier,
      label: opt.label,
      summary: opt.summary,
    }));
  }, [plans]);
  const defaultPlanValue =
    planChoices.find((p) => p.slug === 'pro')?.value ||
    planChoices[0]?.value ||
    PLAN_NAMES.pro;

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState(initialStatusFilter || 'all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [stageFilter, setStageFilter] = useState('all');
  const [planFilter, setPlanFilter] = useState('all');

  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState('');
  const [bulkOpen, setBulkOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [csvText, setCsvText] = useState('');

  // New user form state (no geolocation in Admin)
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhoneDial, setNewPhoneDial] = useState('');
  const [newPhoneLocal, setNewPhoneLocal] = useState('');
  const [newCountry, setNewCountry] = useState('');
  const [newRole, setNewRole] = useState<'student' | 'mentor' | 'admin'>('student');
  const [newSource, setNewSource] = useState<'manual' | 'hotmart' | 'whop' | 'ghl'>('manual');
  const [newPlanName, setNewPlanName] = useState<string>(defaultPlanValue);
  const [bulkPlanName, setBulkPlanName] = useState<string>(defaultPlanValue);
  const [bulkSendInvite, setBulkSendInvite] = useState(false);
  const [bulkFileName, setBulkFileName] = useState('');
  const [bulkError, setBulkError] = useState('');
  const [bulkProgress, setBulkProgress] = useState('');
  const [newStartsAt, setNewStartsAt] = useState('');
  const [newExpires, setNewExpires] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [sendInvite, setSendInvite] = useState(true);

  // Edit pending claim dates dialog state
  const [editingPending, setEditingPending] = useState<AdminUserRecord | null>(null);
  const [editPendingStart, setEditPendingStart] = useState('');
  const [editPendingEnd, setEditPendingEnd] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const fiveDaysMs = Date.now() - 5 * 86400000;

    return initialRecords.filter((r) => {
      const effStatus = resolveEffectiveMembershipStatus(r.status, r.role, r.expiresAt);

      if (q) {
        const hay = `${r.fullName} ${r.email} ${r.phone} ${r.country}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (statusFilter === 'active' && effStatus !== 'active') return false;
      if (statusFilter === 'past_due' && effStatus !== 'past_due') return false;
      if (
        statusFilter === 'inactive' &&
        !['canceled', 'expired', 'refunded', 'paused', 'inactive'].includes(effStatus)
      ) {
        return false;
      }
      if (statusFilter === 'pending_claim' && !r.isPendingClaim) return false;
      if (statusFilter === 'risk') {
        if (effStatus !== 'active' && effStatus !== 'past_due') return false;
        const lastMs = r.lastActiveAt ? new Date(r.lastActiveAt).getTime() : 0;
        if (lastMs >= fiveDaysMs && effStatus !== 'past_due') return false;
      }

      if (sourceFilter !== 'all' && r.source !== sourceFilter) return false;
      if (stageFilter !== 'all' && r.stage !== stageFilter) return false;
      if (planFilter !== 'all') {
        const wanted = planFilter.trim().toLowerCase();
        const actual = (r.planName || '').trim().toLowerCase();
        if (actual !== wanted) {
          const matchesOtherExplicit =
            actual.length > 0 &&
            planChoices.some((c) => c.value.trim().toLowerCase() === actual);
          if (matchesOtherExplicit) return false;
          const choice = planChoices.find((c) => c.value.trim().toLowerCase() === wanted);
          const fallbackTier = resolvePlanTier(r.planName, r.role);
          if (!choice || choice.slug !== fallbackTier) return false;
        }
      }

      return true;
    });
  }, [initialRecords, query, statusFilter, sourceFilter, stageFilter, planFilter, planChoices]);

  function handleNewCountryChange(nextCountryName: string) {
    const prevCountry = resolveCountry(newCountry);
    const nextCountry = resolveCountry(nextCountryName);
    setNewCountry(nextCountryName);
    if (nextCountry && (!newPhoneDial || !newPhoneLocal || newPhoneDial === prevCountry?.dialCode)) {
      setNewPhoneDial(nextCountry.dialCode);
    }
  }

  function handleNewPhoneInput(raw: string) {
    if (raw.trim().startsWith('+') || raw.trim().startsWith('00')) {
      const parsed = splitNormalizedPhone(raw, newPhoneDial);
      if (parsed.dialCode) setNewPhoneDial(parsed.dialCode);
      setNewPhoneLocal(parsed.localNumber.slice(0, 15));
      return;
    }
    setNewPhoneLocal(raw.replace(/\D/g, '').slice(0, 15));
  }

  async function handleCreateUser(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setCreateError('');
    if (newStartsAt && newExpires && newExpires < newStartsAt) {
      setCreateError('La fecha de baja no puede ser anterior a la fecha de alta.');
      return;
    }
    const normalizedPhone = normalizePhoneNumber(newPhoneDial, newPhoneLocal);
    if (!normalizedPhone.ok) {
      setCreateError(normalizedPhone.error);
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setFeedback('');

    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          fullName: newName,
          email: newEmail,
          phone: normalizedPhone.value,
          country: newCountry,
          role: newRole,
          status: 'active',
          source: newSource,
          planName: newPlanName,
          startsAt: newStartsAt ? new Date(newStartsAt + 'T12:00:00Z').toISOString() : undefined,
          expiresAt: newExpires ? new Date(newExpires + 'T23:59:59Z').toISOString() : null,
          password: newPassword || undefined,
          sendInviteEmail: sendInvite,
        }),
      });
      const data = await res.json();
      if (!res.ok || data.results?.[0]?.ok === false) {
        setCreateError(data.error || data.results?.[0]?.error || 'No se pudo dar de alta al usuario.');
        setBusy(false);
        return;
      }

      const r0 = data.results?.[0];
      setCreateOpen(false);
      setCreateError('');
      setNewName('');
      setNewEmail('');
      setNewPhoneDial('');
      setNewPhoneLocal('');
      setNewCountry('');
      const today = todayDateInput();
      setNewStartsAt(today);
      setNewExpires(addOneYearDateInput(today));
      setNewPassword('');
      setFeedback(
        r0?.serviceRoleActive
          ? `Cuenta creada y membresía activada para ${r0.email}.`
          : `Correo ${newEmail} autorizado con membresía activa. Podrá entrar directamente desde /login con código al correo.`
      );
      router.refresh();
    } catch {
      setCreateError('Error de red al crear el usuario.');
    } finally {
      setBusy(false);
    }
  }

  const parsedBulk = useMemo(
    () => parseBulkCsvText(csvText, bulkPlanName, planChoices),
    [csvText, bulkPlanName, planChoices]
  );

  function downloadBulkTemplate() {
    const today = todayDateInput();
    const nextYear = addOneYearDateInput(today);
    const csvCell = (val: string) =>
      /[",\n\r]/.test(val) ? `"${val.replace(/"/g, '""')}"` : val;
    const samplePeople: Array<[string, string, string, string]> = [
      ['Ana Gómez', 'ana@ejemplo.com', '+573101234567', 'Colombia'],
      ['Luis Pérez', 'luis@ejemplo.com', '+525512345678', 'México'],
      ['Sofía Ruiz', 'sofia@ejemplo.com', '+34612345678', 'España'],
    ];
    const sampleCount = Math.min(Math.max(planChoices.length, 2), 3);
    const sampleRows = Array.from({ length: sampleCount }, (_, idx) => {
      const [name, email, phone, country] = samplePeople[idx];
      const planLabel = planChoices[idx]?.label || planChoices[0]?.label || PLAN_NAMES.pro;
      return [name, email, phone, country, planLabel, today, nextYear].map(csvCell).join(',');
    });
    const content = [
      'nombre,email,telefono,pais,plan,fecha_alta,fecha_baja',
      ...sampleRows,
    ].join('\n');
    const blob = new Blob([new Uint8Array([0xef, 0xbb, 0xbf]), content], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plantilla-carga-masiva-geny-lab.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function handleBulkFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setBulkError('El archivo supera el máximo de 2 MB. Divide el CSV en lotes de hasta 200 alumnos.');
      return;
    }
    try {
      const text = await file.text();
      setCsvText(text);
      setBulkFileName(file.name);
      setBulkError('');
      setErrorMsg('');
    } catch {
      setBulkError('No se pudo leer el archivo seleccionado. Verifica que sea un CSV en UTF-8.');
    }
  }

  async function handleBulkImport(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const batch = parsedBulk.valid.slice(0, 200);
    if (!batch.length) {
      setBulkError('No se encontraron alumnos válidos para importar.');
      return;
    }

    const users = batch.map((row) => ({
      email: row.email,
      fullName: row.fullName,
      phone: row.phone,
      country: row.country,
      status: 'active' as const,
      source: 'manual' as const,
      planName: row.planName,
      startsAt: row.startsAt ? new Date(`${row.startsAt}T12:00:00Z`).toISOString() : undefined,
      expiresAt: row.expiresAt ? new Date(`${row.expiresAt}T23:59:59Z`).toISOString() : undefined,
      sendInviteEmail: bulkSendInvite,
    }));

    const CHUNK_SIZE = 25;
    setBusy(true);
    setBulkError('');
    setErrorMsg('');
    setFeedback('');
    setBulkProgress(`0/${users.length}`);

    const allResults: Array<{ email: string; ok: boolean; error?: string }> = [];
    let chunkFailure = '';

    try {
      for (let i = 0; i < users.length; i += CHUNK_SIZE) {
        const chunk = users.slice(i, i + CHUNK_SIZE);
        setBulkProgress(`${i}/${users.length}`);
        const res = await fetch('/api/admin/users', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ users: chunk }),
        });
        const data = await res.json();
        if (!res.ok) {
          chunkFailure = data.error || `Error en el lote ${Math.floor(i / CHUNK_SIZE) + 1}`;
          break;
        }
        const chunkResults: Array<{ email: string; ok: boolean; error?: string }> = data.results || [];
        allResults.push(...chunkResults);
        setBulkProgress(`${Math.min(i + chunk.length, users.length)}/${users.length}`);
      }

      const okCount = allResults.filter((x) => x.ok).length;
      const failed = allResults.filter((x) => !x.ok);

      if (chunkFailure) {
        const prefix = okCount > 0 ? `Se activaron ${okCount} alumnos antes del error. ` : '';
        setBulkError(`${prefix}${chunkFailure}`);
        if (okCount > 0) router.refresh();
        return;
      }

      setBulkOpen(false);
      setCsvText('');
      setBulkFileName('');
      setBulkError('');
      if (failed.length > 0) {
        setFeedback(`Se activaron ${okCount} alumnos correctamente.`);
        setErrorMsg(
          `${failed.length} fila(s) con error: ${failed
            .slice(0, 3)
            .map((f) => `${f.email} (${f.error || 'error'})`)
            .join(' · ')}`
        );
      } else {
        setFeedback(
          `Se procesaron ${okCount} membresías activas correctamente${
            bulkSendInvite ? ' y se enviaron los correos de activación.' : '.'
          }`
        );
      }
      router.refresh();
    } catch {
      const okCount = allResults.filter((x) => x.ok).length;
      setBulkError(
        okCount > 0
          ? `Se activaron ${okCount} alumnos antes de un error de red.`
          : 'Error de red al importar.'
      );
      if (okCount > 0) router.refresh();
    } finally {
      setBusy(false);
      setBulkProgress('');
    }
  }

  async function quickStatusChange(rec: AdminUserRecord, status: string) {
    setBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(
          rec.isPendingClaim
            ? { pendingId: rec.pendingId, status }
            : { userId: rec.id, status }
        ),
      });
      if (res.ok) {
        setFeedback(`Membresía de ${rec.email} actualizada a ${STATUS_LABELS[status] || status}.`);
        router.refresh();
      } else {
        const j = await res.json();
        setErrorMsg(j.error || 'No se pudo actualizar');
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSavePendingDates(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!editingPending?.pendingId) return;
    if (editPendingStart && editPendingEnd && editPendingEnd < editPendingStart) {
      setErrorMsg('La fecha de baja no puede ser anterior a la fecha de alta.');
      return;
    }
    setBusy(true);
    setErrorMsg('');
    setFeedback('');
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          pendingId: editingPending.pendingId,
          startsAt: editPendingStart
            ? new Date(editPendingStart + 'T12:00:00Z').toISOString()
            : undefined,
          expiresAt: editPendingEnd
            ? new Date(editPendingEnd + 'T23:59:59Z').toISOString()
            : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || 'No se pudieron actualizar las fechas');
      } else {
        setFeedback(`Fechas actualizadas para ${editingPending.email}.`);
        setEditingPending(null);
        router.refresh();
      }
    } catch {
      setErrorMsg('Error de red al guardar las fechas.');
    } finally {
      setBusy(false);
    }
  }

  function exportCsv() {
    const headers = [
      'Nombre',
      'Correo',
      'Telefono',
      'Pais',
      'Rol',
      'Perfil / Plan',
      'Estado Membresia',
      'Origen',
      'Fecha de Alta',
      'Fecha de Baja',
      'Etapa',
      'Dias Activos',
      'Ultima Actividad',
      'Progreso General %',
      'Reto 1K - 10K Dias',
      'Operaciones',
      'PnL Total',
      'Win Rate %',
    ];
    const escCsv = (val: unknown) => {
      const str = String(val ?? '');
      const isNumeric = typeof val === 'number' || /^-?\d+(?:\.\d+)?$/.test(str);
      const safe = !isNumeric && /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows = filtered.map((r) =>
      [
        r.fullName,
        r.email,
        r.phone,
        r.country,
        r.role,
        r.planName || PLAN_NAMES[resolvePlanTier(r.planName, r.role)],
        resolveEffectiveMembershipStatus(r.status, r.role, r.expiresAt),
        r.source,
        (r.startsAt || r.createdAt).slice(0, 10),
        r.expiresAt ? r.expiresAt.slice(0, 10) : 'Sin vencimiento',
        r.stage,
        r.activeDays,
        r.lastActiveAt ? r.lastActiveAt.slice(0, 10) : 'Sin ingreso',
        r.generalScore,
        r.retoDays,
        r.tradesCount,
        r.totalPnl,
        r.winRate,
      ]
        .map(escCsv)
        .join(',')
    );

    const bom = '\uFEFF';
    const blob = new Blob([bom + [headers.join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `alumnos-geny-lab-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  return (
    <div>
      <div className="vhead" style={{ marginTop: 0 }}>
        <div>
          <h1>Alumnos y Membresías</h1>
          <p>
            Administra accesos de Hotmart, Whop y altas manuales, audita el progreso individual y exporta reportes.
          </p>
        </div>

        <div className="inline">
          <button type="button" className="btn sm ghost" onClick={exportCsv}>
            <Download size={15} /> Exportar CSV ({filtered.length})
          </button>
          {isAdmin ? (
            <>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => {
                  setBulkError('');
                  setBulkOpen(true);
                }}
              >
                <Upload size={15} /> Carga masiva
              </button>
              <button
                type="button"
                className="btn sm"
                onClick={() => {
                  const today = todayDateInput();
                  setNewStartsAt(today);
                  setNewExpires(addOneYearDateInput(today));
                  setCreateError('');
                  setCreateOpen(true);
                }}
              >
                <UserPlus size={15} /> Dar de alta alumno
              </button>
            </>
          ) : null}
        </div>
      </div>

      {feedback ? <p className="r21ok">{feedback}</p> : null}
      {errorMsg ? <p className="r21alert">{errorMsg}</p> : null}

      <div className="panel" style={{ marginBottom: 18 }}>
        <div className="rd-ctl">
          <label style={{ flex: '1 1 240px' }}>
            Buscar alumno
            <div style={{ position: 'relative' }}>
              <Search
                size={15}
                style={{ position: 'absolute', left: 10, top: 11, color: 'var(--muted)' }}
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Nombre, correo, WhatsApp o país…"
                style={{ width: '100%', paddingLeft: 32 }}
              />
            </div>
          </label>

          <label>
            Estado membresía
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">Todos ({initialRecords.length})</option>
              <option value="active">Activos</option>
              <option value="past_due">Pago atrasado (en gracia)</option>
              <option value="risk">En riesgo (+5d inactivos)</option>
              <option value="pending_claim">Compraron · sin 1er login</option>
              <option value="inactive">Cancelados / Vencidos</option>
            </select>
          </label>

          <label>
            Pasarela / Origen
            <select value={sourceFilter} onChange={(e) => setSourceFilter(e.target.value)}>
              <option value="all">Todos</option>
              <option value="hotmart">Hotmart</option>
              <option value="whop">Whop</option>
              <option value="ghl">GoHighLevel (GHL)</option>
              <option value="manual">Manual / Beca</option>
            </select>
          </label>

          <label>
            Etapa académica
            <select value={stageFilter} onChange={(e) => setStageFilter(e.target.value)}>
              <option value="all">Todas</option>
              <option value="Registrado">Registrado</option>
              <option value="Activado">Activado</option>
              <option value="Constante">Constante</option>
              <option value="Comprometido">Comprometido</option>
              <option value="Graduado Reto 21">Graduado Reto 1K - 10K</option>
            </select>
          </label>

          <label>
            Perfil / Plan
            <select value={planFilter} onChange={(e) => setPlanFilter(e.target.value)}>
              <option value="all">Todos los planes</option>
              {planChoices.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="panel">
        {filtered.length === 0 ? (
          <div className="empty">No hay alumnos que coincidan con esos filtros.</div>
        ) : (
          <div className="table-wrapper" tabIndex={0} role="region" aria-label="Directorio de alumnos y membresías">
            <table className="stackable">
              <thead>
                <tr>
                  <th>Alumno</th>
                  <th>Membresía</th>
                  <th>Etapa y Avance</th>
                  <th className="n">Reto 1K - 10K</th>
                  <th className="n">Bitácora</th>
                  <th>Última actividad</th>
                  <th className="n">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <th scope="row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <span>{r.fullName}</span>
                        {r.role !== 'student' ? (
                          <span className="tag" style={{ color: 'var(--lime)', borderColor: 'var(--lime)' }}>
                            {r.role}
                          </span>
                        ) : null}
                      </div>
                      <div className="muted" style={{ fontSize: 12, fontWeight: 400 }}>
                        {r.email}
                        {r.country ? ` · ${r.country}` : ''}
                      </div>
                    </th>

                    <td data-label="Membresía">
                      {(() => {
                        const tier = resolvePlanTier(r.planName, r.role);
                        const effStatus = resolveEffectiveMembershipStatus(
                          r.status,
                          r.role,
                          r.expiresAt
                        );
                        return (
                          <>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                              <span className={`plan-pill ${tier}`}>
                                {r.planName || PLAN_NAMES[tier]}
                              </span>
                              <span className={`badge ${effStatus}`}>
                                {STATUS_LABELS[effStatus] || effStatus}
                              </span>
                            </div>
                            <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>
                              {r.source.toUpperCase()} · Alta:{' '}
                              {r.startsAt ? r.startsAt.slice(0, 10) : r.createdAt.slice(0, 10)} · Baja:{' '}
                              {r.expiresAt ? r.expiresAt.slice(0, 10) : 'Sin límite'}
                            </div>
                          </>
                        );
                      })()}
                    </td>

                    <td data-label="Etapa">
                      <div>{r.stage === 'Graduado Reto 21' ? 'Graduado Reto 1K - 10K' : r.stage}</div>
                      {!r.isPendingClaim ? (
                        <div className="muted num" style={{ fontSize: 12 }}>
                          Score: {r.generalScore}% {r.isDemo ? '(en modo demo)' : ''}
                        </div>
                      ) : null}
                    </td>

                    <td className="n" data-label="Reto 1K - 10K">
                      {r.isPendingClaim ? '—' : `${r.retoDays} ses.`}
                    </td>

                    <td className="n" data-label="Bitácora">
                      {r.isPendingClaim ? (
                        '—'
                      ) : (
                        <>
                          <div>{r.tradesCount} ops</div>
                          <div className={r.totalPnl >= 0 ? 'up' : 'down'} style={{ fontSize: 12 }}>
                            {r.totalPnl >= 0 ? '+' : '-'}${Math.abs(r.totalPnl).toFixed(0)}
                          </div>
                        </>
                      )}
                    </td>

                    <td data-label="Última actividad">
                      {r.lastActiveAt ? (
                        <>
                          <div className="num">{r.lastActiveAt.slice(0, 10)}</div>
                          <div className="muted" style={{ fontSize: 11.5 }}>
                            {r.activeDays}d activos · {r.lastModule}
                          </div>
                        </>
                      ) : (
                        <span className="muted">Sin ingreso aún</span>
                      )}
                    </td>

                    <td className="n" data-label="Acciones">
                      <div className="inline" style={{ justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                        {!r.isPendingClaim ? (
                          <Link href={`/admin/alumnos/${r.id}`} className="btn sm ghost" title="Ver expediente 360°">
                            Expediente <ExternalLink size={13} />
                          </Link>
                        ) : isAdmin ? (
                          <button
                            type="button"
                            className="btn sm ghost"
                            disabled={busy}
                            onClick={() => {
                              setErrorMsg('');
                              setEditingPending(r);
                              setEditPendingStart((r.startsAt || r.createdAt).slice(0, 10));
                              setEditPendingEnd(r.expiresAt ? r.expiresAt.slice(0, 10) : '');
                            }}
                            title="Editar fecha de alta y baja"
                          >
                            Fechas
                          </button>
                        ) : null}

                        {isAdmin ? (
                          r.status !== 'active' ? (
                            <button
                              type="button"
                              className="btn sm ghost"
                              disabled={busy}
                              onClick={() => quickStatusChange(r, 'active')}
                              title="Activar membresía"
                              style={{ color: 'var(--profit)' }}
                            >
                              <CheckCircle2 size={15} />
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                className="btn sm ghost"
                                disabled={busy}
                                onClick={() => quickStatusChange(r, 'paused')}
                                title="Pausar acceso"
                              >
                                <PauseCircle size={15} />
                              </button>
                              <button
                                type="button"
                                className="btn sm ghost"
                                disabled={busy}
                                onClick={() => quickStatusChange(r, 'canceled')}
                                title="Cancelar acceso"
                                style={{ color: 'var(--loss)' }}
                              >
                                <Ban size={15} />
                              </button>
                            </>
                          )
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal: Alta individual */}
      <NativeDialog
        open={createOpen}
        onClose={() => {
          setCreateOpen(false);
          setCreateError('');
        }}
        title="Dar de alta alumno o miembro del equipo"
      >
        <form className="f" onSubmit={handleCreateUser}>
          {createError ? (
            <p className="r21alert" style={{ margin: 0 }}>
              {createError}
            </p>
          ) : null}
          <label htmlFor="adm-new-name">
            Nombre completo
            <input
              id="adm-new-name"
              name="fullName"
              type="text"
              autoComplete="name"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Ej.: Carlos Mendoza"
            />
          </label>

          <label htmlFor="adm-new-email">
            Correo electrónico
            <input
              id="adm-new-email"
              name="email"
              type="email"
              spellCheck={false}
              required
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder="alumno@correo.com"
            />
          </label>

          <div className="r2">
            <div className="adm-field">
              <label htmlFor="adm-new-country">País</label>
              <select
                id="adm-new-country"
                value={newCountry}
                onChange={(e) => handleNewCountryChange(e.target.value)}
              >
                <option value="">Elige…</option>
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
              <label htmlFor="adm-new-phone">WhatsApp (opcional)</label>
              <div className="adm-phone-row">
                <select
                  id="adm-new-phone-dial"
                  aria-label="Código de área (lada)"
                  value={newPhoneDial}
                  onChange={(e) => setNewPhoneDial(e.target.value)}
                >
                  <option value="">Lada…</option>
                  {DIAL_CODE_OPTIONS.map((opt) => (
                    <option key={opt.dialCode} value={opt.dialCode} title={opt.label}>
                      {opt.shortLabel}
                    </option>
                  ))}
                </select>
                <input
                  id="adm-new-phone"
                  name="phone"
                  type="tel"
                  inputMode="numeric"
                  value={newPhoneLocal}
                  onChange={(e) => handleNewPhoneInput(e.target.value)}
                  maxLength={25}
                  placeholder="Solo dígitos"
                />
              </div>
            </div>
          </div>

          <div className="r2">
            <label htmlFor="adm-new-role">
              Rol en la plataforma
              <select
                id="adm-new-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as 'student' | 'mentor' | 'admin')}
              >
                <option value="student">Alumno (Miembro)</option>
                <option value="mentor">Mentor (Ve panel y expedientes)</option>
                <option value="admin">Administrador Total</option>
              </select>
            </label>

            <label htmlFor="adm-new-source">
              Origen del acceso
              <select
                id="adm-new-source"
                value={newSource}
                onChange={(e) =>
                  setNewSource(e.target.value as 'manual' | 'hotmart' | 'whop' | 'ghl')
                }
              >
                <option value="manual">Manual / Beca / Cortesía</option>
                <option value="hotmart">Hotmart</option>
                <option value="whop">Whop</option>
                <option value="ghl">GoHighLevel (GHL)</option>
              </select>
            </label>
          </div>

          <label htmlFor="adm-new-plan">
            Perfil de membresía
            <select
              id="adm-new-plan"
              value={newPlanName}
              onChange={(e) => setNewPlanName(e.target.value)}
            >
              {planChoices.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}{opt.summary ? ` (${opt.summary})` : ''}
                </option>
              ))}
            </select>
          </label>

          <div className="r2">
            <label htmlFor="adm-new-start">
              Fecha de alta
              <input
                id="adm-new-start"
                type="date"
                value={newStartsAt}
                onChange={(e) => {
                  const next = e.target.value;
                  setNewStartsAt(next);
                  if (next) {
                    setNewExpires(addOneYearDateInput(next));
                  }
                }}
              />
            </label>

            <label htmlFor="adm-new-exp">
              Fecha de baja (1 año después por defecto)
              <input
                id="adm-new-exp"
                type="date"
                value={newExpires}
                onChange={(e) => setNewExpires(e.target.value)}
              />
            </label>
          </div>

          <label htmlFor="adm-new-pwd">
            Contraseña inicial (opcional)
            <input
              id="adm-new-pwd"
              type="text"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Dejar vacío para invitación/código"
            />
          </label>

          <label className="ck">
            <input
              type="checkbox"
              checked={sendInvite}
              onChange={(e) => setSendInvite(e.target.checked)}
            />
            Enviar correo automático de invitación si no se definió contraseña inicial
          </label>

          <div className="inline" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => {
                setCreateOpen(false);
                setCreateError('');
              }}
            >
              Cancelar
            </button>
            <button type="submit" className="btn sm" disabled={busy}>
              {busy ? 'Guardando…' : 'Crear y activar membresía'}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* Modal: Carga masiva CSV */}
      <NativeDialog
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        title="Carga masiva de alumnos (CSV / Lista)"
        wide
      >
        <form className="f" onSubmit={handleBulkImport}>
          {bulkError ? <p className="r21alert">{bulkError}</p> : null}
          {/* Quick actions: download template + upload .csv file */}
          <div className="inline" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div className="inline" style={{ flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="btn sm ghost"
                onClick={downloadBulkTemplate}
              >
                <FileSpreadsheet size={15} /> Descargar plantilla CSV
              </button>
              <label className="btn sm ghost" style={{ cursor: 'pointer', margin: 0 }}>
                <Upload size={15} /> Subir archivo .csv
                <input
                  type="file"
                  accept=".csv,.txt,text/csv,text/plain"
                  onChange={handleBulkFileChange}
                  style={{ display: 'none' }}
                />
              </label>
              {bulkFileName ? (
                <span className="tag" style={{ borderColor: 'rgba(140,255,46,.4)', color: 'var(--lime)' }}>
                  {bulkFileName}
                </span>
              ) : null}
            </div>
            {csvText ? (
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => {
                  setCsvText('');
                  setBulkFileName('');
                  setBulkError('');
                }}
              >
                Limpiar
              </button>
            ) : null}
          </div>

          {/* Visual CSV structure guide */}
          <div
            style={{
              border: '1px solid var(--line)',
              borderRadius: 12,
              padding: 12,
              background: 'rgba(255,255,255,0.025)',
              display: 'grid',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--fg)' }}>
              Estructura esperada del CSV
            </div>
            <div className="table-wrapper" style={{ margin: 0 }}>
              <table style={{ fontSize: 12 }}>
                <thead>
                  <tr>
                    <th>Columna</th>
                    <th>Requisito</th>
                    <th>Ejemplo / Valor por defecto</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><code>nombre</code></td>
                    <td><span className="muted">Opcional</span></td>
                    <td>Ana Gómez</td>
                  </tr>
                  <tr>
                    <td><code>email</code></td>
                    <td>
                      <span className="tag" style={{ color: 'var(--lime)', borderColor: 'rgba(140,255,46,.45)' }}>
                        Obligatoria
                      </span>
                    </td>
                    <td>ana@ejemplo.com</td>
                  </tr>
                  <tr>
                    <td><code>telefono</code></td>
                    <td><span className="muted">Opcional</span></td>
                    <td>+573101234567</td>
                  </tr>
                  <tr>
                    <td><code>pais</code></td>
                    <td><span className="muted">Opcional</span></td>
                    <td>Colombia</td>
                  </tr>
                  <tr>
                    <td><code>plan</code></td>
                    <td><span className="muted">Opcional</span></td>
                    <td>
                      {planChoices.map((p, idx) => (
                        <span key={p.value}>
                          {idx > 0 ? ', ' : ''}
                          <code>{p.label}</code>
                        </span>
                      ))}{' '}
                      (si queda vacío usa el selector de abajo)
                    </td>
                  </tr>
                  <tr>
                    <td><code>fecha_alta</code></td>
                    <td><span className="muted">Opcional</span></td>
                    <td><code>AAAA-MM-DD</code> (por defecto: hoy)</td>
                  </tr>
                  <tr>
                    <td><code>fecha_baja</code></td>
                    <td><span className="muted">Opcional</span></td>
                    <td><code>AAAA-MM-DD</code> (por defecto: 1 año después del alta)</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <ul
              className="muted"
              style={{ margin: 0, paddingLeft: 18, fontSize: 12, lineHeight: 1.5, display: 'grid', gap: 2 }}
            >
              <li>
                Acepta archivos <code>.csv</code> de Excel o Google Sheets separados por coma (<code>,</code>), punto y coma (<code>;</code>) o tabulador, <b>con o sin fila de encabezados</b>.
              </li>
              <li>
                Solo <code>email</code> es obligatorio; también puedes pegar una lista simple de correos (uno por línea).
              </li>
              <li>
                Si tu CSV no trae encabezados, el orden de columnas es: <code>nombre, email, telefono, pais, plan, fecha_alta, fecha_baja</code>.
              </li>
              <li>Máximo <b>200 alumnos</b> por carga.</li>
            </ul>
          </div>

          <div className="r2" style={{ alignItems: 'end' }}>
            <label htmlFor="adm-bulk-plan">
              Plan por defecto (si la columna <code>plan</code> viene vacía)
              <select
                id="adm-bulk-plan"
                value={bulkPlanName}
                onChange={(e) => setBulkPlanName(e.target.value)}
              >
                {planChoices.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}{opt.summary ? ` (${opt.summary})` : ''}
                  </option>
                ))}
              </select>
            </label>

            <label className="ck" style={{ minHeight: 40, display: 'flex', alignItems: 'center' }}>
              <input
                type="checkbox"
                checked={bulkSendInvite}
                onChange={(e) => setBulkSendInvite(e.target.checked)}
              />
              Enviar correo de activación automáticamente a cada alumno
            </label>
          </div>

          <label htmlFor="adm-bulk-csv">
            Contenido CSV o lista de correos
            <textarea
              id="adm-bulk-csv"
              rows={7}
              value={csvText}
              onChange={(e) => {
                setCsvText(e.target.value);
                if (bulkFileName) setBulkFileName('');
                if (bulkError) setBulkError('');
              }}
              placeholder={
                'nombre,email,telefono,pais,plan,fecha_alta,fecha_baja\nAna Gómez,ana@correo.com,+573101234567,Colombia,Geny Lab Pro,2026-01-15,2027-01-15\nLuis Pérez,luis@correo.com,+525512345678,México,Geny Lab Core,,'
              }
              required
            />
          </label>

          {/* Live parse preview */}
          {csvText.trim() ? (
            <div
              style={{
                border: '1px solid var(--line)',
                borderRadius: 12,
                padding: 12,
                display: 'grid',
                gap: 8,
                background: 'rgba(255,255,255,0.02)',
              }}
            >
              <div className="inline" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <span className="inline" style={{ gap: 6, fontSize: 13, fontWeight: 600 }}>
                  <CheckCircle2 size={15} color="var(--profit)" />
                  <span>
                    {Math.min(parsedBulk.valid.length, 200)} alumno(s) listo(s) para importar
                    {parsedBulk.hasHeader ? ' (encabezados detectados)' : ''}
                  </span>
                </span>
                {parsedBulk.truncatedCount > 0 ? (
                  <span className="badge past_due">
                    Se importarán los primeros 200 ({parsedBulk.truncatedCount} excedente(s))
                  </span>
                ) : null}
              </div>

              {parsedBulk.invalid.length > 0 ? (
                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--amber)',
                    background: 'rgba(245,158,11,0.08)',
                    border: '1px solid rgba(245,158,11,0.3)',
                    borderRadius: 8,
                    padding: '8px 10px',
                    display: 'grid',
                    gap: 3,
                  }}
                >
                  <span className="inline" style={{ gap: 6, fontWeight: 600 }}>
                    <AlertCircle size={14} />
                    {parsedBulk.invalid.length} línea(s) omitida(s):
                  </span>
                  {parsedBulk.invalid.slice(0, 3).map((inv) => (
                    <span key={`${inv.lineNum}-${inv.reason}`}>
                      Línea {inv.lineNum}: {inv.reason}
                    </span>
                  ))}
                  {parsedBulk.invalid.length > 3 ? (
                    <span className="muted">… y {parsedBulk.invalid.length - 3} más.</span>
                  ) : null}
                </div>
              ) : null}

              {parsedBulk.valid.length > 0 ? (
                <div className="table-wrapper" style={{ margin: 0 }}>
                  <table style={{ fontSize: 12 }}>
                    <thead>
                      <tr>
                        <th>Nombre</th>
                        <th>Correo</th>
                        <th>Teléfono</th>
                        <th>País</th>
                        <th>Plan</th>
                        <th>Alta / Baja</th>
                      </tr>
                    </thead>
                    <tbody>
                      {parsedBulk.valid.slice(0, 5).map((row) => (
                        <tr key={row.email}>
                          <td>{row.fullName || '—'}</td>
                          <td>{row.email}</td>
                          <td>{row.phone || '—'}</td>
                          <td>{row.country || '—'}</td>
                          <td>{row.planName}</td>
                          <td className="num">
                            {row.startsAt || 'Hoy'} / {row.expiresAt || '+1 año'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {parsedBulk.valid.length > 5 ? (
                    <div className="muted" style={{ fontSize: 11.5, padding: '6px 8px 0' }}>
                      Mostrando vista previa de 5 de {Math.min(parsedBulk.valid.length, 200)} alumnos.
                    </div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null}

          <div className="inline" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn sm ghost" onClick={() => setBulkOpen(false)}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn sm"
              disabled={busy || parsedBulk.valid.length === 0}
            >
              {busy
                ? `Importando ${bulkProgress || '…'}`
                : `Activar ${Math.min(parsedBulk.valid.length, 200)} alumno${
                    parsedBulk.valid.length === 1 ? '' : 's'
                  }`}
            </button>
          </div>
        </form>
      </NativeDialog>

      {/* Modal: Editar fechas de registro pendiente */}
      <NativeDialog
        open={Boolean(editingPending)}
        onClose={() => setEditingPending(null)}
        title={editingPending ? `Fechas · ${editingPending.email}` : 'Editar fechas'}
      >
        <form className="f" onSubmit={handleSavePendingDates}>
          <div className="r2">
            <label htmlFor="adm-pend-start">
              Fecha de alta
              <input
                id="adm-pend-start"
                type="date"
                value={editPendingStart}
                onChange={(e) => setEditPendingStart(e.target.value)}
                required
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
                <label htmlFor="adm-pend-end">Fecha de baja (vacío = sin límite)</label>
                {editPendingStart ? (
                  <button
                    type="button"
                    onClick={() => setEditPendingEnd(addOneYearDateInput(editPendingStart))}
                    disabled={busy}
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
                    +1 año desde alta
                  </button>
                ) : null}
              </div>
              <input
                id="adm-pend-end"
                type="date"
                value={editPendingEnd}
                onChange={(e) => setEditPendingEnd(e.target.value)}
              />
            </div>
          </div>

          <div className="inline" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
            <button
              type="button"
              className="btn sm ghost"
              onClick={() => setEditingPending(null)}
            >
              Cancelar
            </button>
            <button type="submit" className="btn sm" disabled={busy}>
              {busy ? 'Guardando…' : 'Guardar fechas'}
            </button>
          </div>
        </form>
      </NativeDialog>
    </div>
  );
}

