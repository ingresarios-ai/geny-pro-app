'use client';

import { useEffect, useState } from 'react';
import {
  Upload,
  Link2,
  Trash2,
  CheckCircle2,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  ACCOUNT_TYPE_OPTIONS,
  AccountType,
  HAD_PLAN_OPTIONS,
  MARKET_OPTIONS,
  NEGATIVE_SENTIMENTS,
  POSITIVE_SENTIMENTS,
  STRATEGY_OPTIONS,
  formatCurrencyUsd,
  type Reto21EntryDTO,
} from '@/lib/reto21';

interface Reto21DailyFormProps {
  cycleNumber: number;
  selectedDate: string;
  existingEntry: Reto21EntryDTO | null;
  isCycleFullForNewDate: boolean;
  isPro: boolean;
  onDateChange: (date: string) => void;
  onSaved: (saved: Reto21EntryDTO) => void;
  onCancelEdit?: () => void;
  onOpenProModal: () => void;
}

async function compressImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith('image/')) return file;
  try {
    const imgUrl = URL.createObjectURL(file);
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = imgUrl;
    });
    URL.revokeObjectURL(imgUrl);

    const maxDim = 1400;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/webp', 0.82)
    );
    if (!blob || blob.size > file.size * 1.1) {
      const jpgBlob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, 'image/jpeg', 0.82)
      );
      if (!jpgBlob) return file;
      return new File([jpgBlob], file.name.replace(/\.\w+$/, '.jpg'), {
        type: 'image/jpeg',
      });
    }
    return new File([blob], file.name.replace(/\.\w+$/, '.webp'), {
      type: 'image/webp',
    });
  } catch {
    return file;
  }
}

interface ScreenshotInputProps {
  label: string;
  hint: string;
  kind: 'account' | 'playbook';
  value: string;
  entryDate: string;
  cycleNumber: number;
  onChange: (url: string) => void;
  onError: (msg: string) => void;
}

function ScreenshotInput({
  label,
  hint,
  kind,
  value,
  entryDate,
  cycleNumber,
  onChange,
  onError,
}: ScreenshotInputProps) {
  const [mode, setMode] = useState<'upload' | 'link'>(
    value && !value.includes('/storage/v1/object/') ? 'link' : 'upload'
  );
  const [uploading, setUploading] = useState(false);

  async function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const raw = e.target.files?.[0];
    e.target.value = '';
    if (!raw) return;

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(raw.type)) {
      onError('Formato no soportado. Usa JPG, PNG o WebP.');
      return;
    }

    setUploading(true);
    onError('');
    try {
      const processed = await compressImageForUpload(raw);
      if (processed.size > 2 * 1024 * 1024) {
        onError('La imagen sigue pesando más de 2 MB tras comprimir. Usa otra imagen o pega un enlace.');
        setUploading(false);
        return;
      }

      const fd = new FormData();
      fd.append('file', processed);
      fd.append('kind', kind);
      fd.append('entryDate', entryDate);
      fd.append('cycleNumber', String(cycleNumber));

      const res = await fetch('/api/reto21/upload', { method: 'POST', body: fd });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        onError(data.error || 'No se pudo subir la imagen.');
      } else {
        onChange(data.url);
      }
    } catch {
      onError('Error de red al subir la captura.');
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="r21v2-upload-box">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--fg)' }}>{label}</div>
          <div className="muted" style={{ fontSize: 11.5 }}>{hint}</div>
        </div>
        <div className="r21v2-upload-tabs" role="group" aria-label={`Modo para ${label}`}>
          <button
            type="button"
            aria-pressed={mode === 'upload'}
            onClick={() => setMode('upload')}
          >
            <Upload size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
            Subir imagen
          </button>
          <button
            type="button"
            aria-pressed={mode === 'link'}
            onClick={() => setMode('link')}
          >
            <Link2 size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
            Pegar enlace
          </button>
        </div>
      </div>

      {mode === 'upload' ? (
        <div className="inline" style={{ justifyContent: 'space-between' }}>
          <label className="btn sm ghost" style={{ cursor: uploading ? 'wait' : 'pointer' }}>
            <ImageIcon size={14} />
            {uploading ? 'Optimizando y subiendo…' : value ? 'Reemplazar captura' : 'Elegir captura (máx. 2 MB)'}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleFile}
              disabled={uploading}
              style={{ display: 'none' }}
            />
          </label>
          <span className="muted" style={{ fontSize: 11 }}>
            Se optimiza automáticamente (JPG/PNG/WebP)
          </span>
        </div>
      ) : (
        <input
          type="url"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="https://prnt.sc/... o enlace de tu imagen"
          style={{ width: '100%' }}
        />
      )}

      {value ? (
        <div className="r21v2-thumb-row">
          {/\.(jpg|jpeg|png|webp)(\?|$)/i.test(value) || value.includes('/storage/v1/object/') ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt={label} className="r21v2-thumb" />
          ) : null}
          <a
            href={value}
            target="_blank"
            rel="noopener noreferrer"
            className="muted"
            style={{ fontSize: 12, textDecoration: 'underline', maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
          >
            Ver captura adjunta
          </a>
          <button
            type="button"
            className="btn sm ghost"
            onClick={() => onChange('')}
            style={{ color: 'var(--loss)' }}
            title="Quitar captura"
          >
            <Trash2 size={13} />
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function Reto21DailyForm({
  cycleNumber,
  selectedDate,
  existingEntry,
  isCycleFullForNewDate,
  isPro,
  onDateChange,
  onSaved,
  onCancelEdit,
  onOpenProModal,
}: Reto21DailyFormProps) {
  const [entryDate, setEntryDate] = useState(selectedDate);
  const [didTrade, setDidTrade] = useState(true);
  const [hadPlan, setHadPlan] = useState<string>(HAD_PLAN_OPTIONS[0]);
  const [accountType, setAccountType] = useState<AccountType>(AccountType.DEMO);
  const [market, setMarket] = useState<string>(MARKET_OPTIONS[0]);
  const [strategyType, setStrategyType] = useState<string>(STRATEGY_OPTIONS[0]);
  const [tradeCount, setTradeCount] = useState('0');
  const [positiveTrades, setPositiveTrades] = useState('0');
  const [totalGains, setTotalGains] = useState('0');
  const [negativeTrades, setNegativeTrades] = useState('0');
  const [totalLosses, setTotalLosses] = useState('0');
  const [sentiments, setSentiments] = useState<string[]>(['Enfocado/a', 'Disciplinado/a']);
  const [accountScreenshotUrl, setAccountScreenshotUrl] = useState('');
  const [playbookScreenshotUrl, setPlaybookScreenshotUrl] = useState('');
  const [observations, setObservations] = useState('');
  const [showEvidences, setShowEvidences] = useState(false);

  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const [okMsg, setOkMsg] = useState('');

  useEffect(() => {
    setEntryDate(selectedDate);
    if (existingEntry) {
      setDidTrade(existingEntry.didTrade);
      setHadPlan(existingEntry.hadPlan || HAD_PLAN_OPTIONS[0]);
      setAccountType(existingEntry.accountType || AccountType.DEMO);
      setMarket(existingEntry.market || MARKET_OPTIONS[0]);
      setStrategyType(existingEntry.strategyType || STRATEGY_OPTIONS[0]);
      setTradeCount(String(existingEntry.tradeCount ?? 0));
      setPositiveTrades(String(existingEntry.positiveTrades ?? 0));
      setTotalGains(String(existingEntry.totalGains ?? 0));
      setNegativeTrades(String(existingEntry.negativeTrades ?? 0));
      setTotalLosses(String(existingEntry.totalLosses ?? 0));
      setSentiments(existingEntry.sentiments || []);
      const acc = existingEntry.accountScreenshotUrl || '';
      const pb = existingEntry.playbookScreenshotUrl || '';
      setAccountScreenshotUrl(acc);
      setPlaybookScreenshotUrl(pb);
      setObservations(existingEntry.observations || '');
      setShowEvidences(Boolean(acc || pb));
    } else {
      setDidTrade(true);
      setHadPlan(HAD_PLAN_OPTIONS[0]);
      setTradeCount('0');
      setPositiveTrades('0');
      setTotalGains('0');
      setNegativeTrades('0');
      setTotalLosses('0');
      setSentiments(['Enfocado/a', 'Disciplinado/a']);
      setAccountScreenshotUrl('');
      setPlaybookScreenshotUrl('');
      setObservations('');
      setShowEvidences(false);
    }
    setErr('');
    setOkMsg('');
  }, [selectedDate, existingEntry]);

  function toggleSentiment(item: string) {
    setSentiments((prev) =>
      prev.includes(item) ? prev.filter((s) => s !== item) : [...prev, item].slice(0, 12)
    );
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!existingEntry && isCycleFullForNewDate) {
      if (!isPro) {
        onOpenProModal();
        return;
      }
      setErr(`Ya completaste los 21 días del Ciclo #${cycleNumber}. Inicia un nuevo ciclo arriba.`);
      return;
    }

    setSaving(true);
    setErr('');
    setOkMsg('');

    try {
      const res = await fetch('/api/reto21/entries', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          cycleNumber,
          entryDate,
          didTrade,
          hadPlan,
          accountType,
          market,
          strategyType,
          tradeCount: Number(tradeCount || 0),
          positiveTrades: Number(positiveTrades || 0),
          totalGains: Number(totalGains || 0),
          negativeTrades: Number(negativeTrades || 0),
          totalLosses: Math.abs(Number(totalLosses || 0)),
          sentiments,
          accountScreenshotUrl,
          playbookScreenshotUrl,
          observations,
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        entry?: Reto21EntryDTO;
        error?: string;
      };
      if (!res.ok || !json.entry) {
        setErr(json.error || 'No se pudo guardar tu reporte diario.');
      } else {
        setOkMsg(`Reporte del ${entryDate} guardado y sincronizado en el Ranking.`);
        onSaved(json.entry);
      }
    } catch {
      setErr('Error de red al guardar el reporte.');
    } finally {
      setSaving(false);
    }
  }

  const liveNetPnl = (Number(totalGains) || 0) - Math.abs(Number(totalLosses) || 0);
  const attachedCount = (accountScreenshotUrl ? 1 : 0) + (playbookScreenshotUrl ? 1 : 0);
  const todayStr = new Date().toLocaleDateString('en-CA');

  return (
    <form className="panel f" onSubmit={handleSubmit}>
      <div className="ph">
        <div>
          <h2>
            {existingEntry
              ? `Editando reporte del ${existingEntry.entryDate}`
              : 'Registrar reporte del día'}
          </h2>
          <span className="muted" style={{ fontSize: 12.5 }}>
            Ciclo #{cycleNumber} · 3 pasos rápidos para cerrar tu jornada
          </span>
        </div>
        {existingEntry && onCancelEdit ? (
          <button type="button" className="btn sm ghost" onClick={onCancelEdit}>
            Ir a hoy
          </button>
        ) : null}
      </div>

      {okMsg ? (
        <p className="r21ok" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <CheckCircle2 size={15} /> {okMsg}
        </p>
      ) : null}
      {err ? <p className="r21alert">{err}</p> : null}

      {/* Bloque 1: Resultado del día */}
      <div className="r21v2-step">
        <div className="r21v2-step-hd">
          <span className="r21v2-step-title">
            <span className="r21v2-step-num">1</span>
            Resultado del día
          </span>
          {didTrade ? (
            <span className={`r21v2-pnl-pill ${liveNetPnl >= 0 ? 'up' : 'down'}`}>
              Neto del día: {liveNetPnl >= 0 ? '+' : ''}
              {formatCurrencyUsd(liveNetPnl)}
            </span>
          ) : (
            <span className="tag" style={{ color: 'var(--cyan)', borderColor: 'rgba(0,210,255,.4)' }}>
              Día sin operar · Disciplina
            </span>
          )}
        </div>

        <div className="r2">
          <label>
            Fecha de la sesión
            <div className="inline" style={{ flexWrap: 'nowrap' }}>
              <input
                type="date"
                value={entryDate}
                onChange={(e) => {
                  const nextDate = e.target.value;
                  setEntryDate(nextDate);
                  if (/^\d{4}-\d{2}-\d{2}$/.test(nextDate)) {
                    onDateChange(nextDate);
                  }
                }}
                required
                style={{ flex: 1 }}
              />
              {entryDate !== todayStr ? (
                <button
                  type="button"
                  className="btn sm ghost"
                  onClick={() => {
                    setEntryDate(todayStr);
                    onDateChange(todayStr);
                  }}
                >
                  Hoy
                </button>
              ) : null}
            </div>
          </label>

          <div>
            <span style={{ fontSize: 13.5, color: 'var(--muted)', display: 'block', marginBottom: 4 }}>
              ¿Operaste hoy?
            </span>
            <div className="seg" role="radiogroup" aria-label="Operaste hoy">
              <label>
                <input
                  type="radio"
                  name="didTrade"
                  checked={didTrade}
                  onChange={() => setDidTrade(true)}
                />
                <span>✅ Sí operé</span>
              </label>
              <label>
                <input
                  type="radio"
                  name="didTrade"
                  checked={!didTrade}
                  onChange={() => setDidTrade(false)}
                />
                <span>No operé</span>
              </label>
            </div>
          </div>
        </div>

        <label>
          Tipo de cuenta operada hoy
          <select
            value={accountType}
            onChange={(e) => setAccountType(e.target.value as AccountType)}
          >
            {ACCOUNT_TYPE_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>

        {didTrade ? (
          <>
            <div className="r2">
              <label>
                📈 Positivas
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={positiveTrades}
                  onChange={(e) => {
                    const pos = e.target.value;
                    setPositiveTrades(pos);
                    const sum = (Number(pos) || 0) + (Number(negativeTrades) || 0);
                    setTradeCount(String(sum));
                  }}
                />
              </label>
              <label>
                💰 Ganancias acumuladas ($)
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={totalGains}
                  onChange={(e) => setTotalGains(e.target.value)}
                  placeholder="Ej: 125.75"
                />
              </label>
            </div>

            <div className="r2">
              <label>
                📉 Negativas
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={negativeTrades}
                  onChange={(e) => {
                    const neg = e.target.value;
                    setNegativeTrades(neg);
                    const sum = (Number(positiveTrades) || 0) + (Number(neg) || 0);
                    setTradeCount(String(sum));
                  }}
                />
              </label>
              <label>
                💸 Pérdidas acumuladas ($ sin signo)
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={totalLosses}
                  onChange={(e) => setTotalLosses(e.target.value)}
                  placeholder="Ej: 83.20"
                />
              </label>
            </div>

            <label>
              🔢 Total de operaciones ejecutadas
              <input
                type="number"
                min={0}
                step={1}
                value={tradeCount}
                onChange={(e) => setTradeCount(e.target.value)}
              />
            </label>
          </>
        ) : (
          <p className="hint" style={{ margin: 0 }}>
            No operar cuando no hay setup cuenta como día disciplinado sin afectar tu Profit Factor ni efectividad.
          </p>
        )}
      </div>

      {/* Bloque 2: Plan y Psicotrading */}
      <div className="r21v2-step">
        <div className="r21v2-step-hd">
          <span className="r21v2-step-title">
            <span className="r21v2-step-num">2</span>
            Plan y Psicotrading
          </span>
        </div>

        <label>
          ¿Tienes y cumpliste tu plan de trading?
          <select value={hadPlan} onChange={(e) => setHadPlan(e.target.value)}>
            {HAD_PLAN_OPTIONS.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        </label>

        <div className="r2">
          <label>
            🛒 Mercado principal
            <select value={market} onChange={(e) => setMarket(e.target.value)}>
              {MARKET_OPTIONS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          <label>
            Estrategia
            <select value={strategyType} onChange={(e) => setStrategyType(e.target.value)}>
              {STRATEGY_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div>
          <span style={{ fontSize: 13.5, color: 'var(--muted)', display: 'block', marginBottom: 6 }}>
            ¿Cómo te sentiste hoy? (elige uno o varios)
          </span>
          <div className="r21v2-sentiments">
            {POSITIVE_SENTIMENTS.map((item) => {
              const active = sentiments.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  className={`r21v2-chip ${active ? 'sel pos' : ''}`}
                  onClick={() => toggleSentiment(item)}
                >
                  {item}
                </button>
              );
            })}
            {NEGATIVE_SENTIMENTS.map((item) => {
              const active = sentiments.includes(item);
              return (
                <button
                  key={item}
                  type="button"
                  className={`r21v2-chip ${active ? 'sel neg' : ''}`}
                  onClick={() => toggleSentiment(item)}
                >
                  {item}
                </button>
              );
            })}
          </div>
        </div>

        <label>
          Observaciones y aprendizaje del día
          <textarea
            rows={2}
            value={observations}
            onChange={(e) => setObservations(e.target.value)}
            placeholder="¿Qué ejecutaste bien? ¿Qué ajustarás mañana?"
          />
        </label>
      </div>

      {/* Bloque 3: Evidencias opcionales (colapsable) */}
      <div className="r21v2-collapsible">
        <button
          type="button"
          className="r21v2-collapse-btn"
          aria-expanded={showEvidences}
          onClick={() => setShowEvidences((v) => !v)}
        >
          <span className="r21v2-step-title">
            <span className="r21v2-step-num">3</span>
            Capturas de Cuenta y Playbook
            <span className="muted" style={{ fontSize: 12, fontWeight: 400 }}>
              (opcional)
            </span>
          </span>
          <span className="inline" style={{ gap: 6 }}>
            {attachedCount > 0 ? (
              <span className="badge active">{attachedCount} adjunta{attachedCount === 1 ? '' : 's'}</span>
            ) : null}
            {showEvidences ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </span>
        </button>

        {showEvidences ? (
          <div style={{ display: 'grid', gap: 10 }}>
            <ScreenshotInput
              label="1️⃣ Captura del estado de tu cuenta"
              hint="Saldo o progreso del día (imagen máx. 2 MB o enlace Lightshot)"
              kind="account"
              value={accountScreenshotUrl}
              entryDate={entryDate}
              cycleNumber={cycleNumber}
              onChange={setAccountScreenshotUrl}
              onError={setErr}
            />

            <ScreenshotInput
              label="2️⃣ Captura de tu Playbook del día"
              hint="Gráfico o entrada documentada (imagen máx. 2 MB o enlace)"
              kind="playbook"
              value={playbookScreenshotUrl}
              entryDate={entryDate}
              cycleNumber={cycleNumber}
              onChange={setPlaybookScreenshotUrl}
              onError={setErr}
            />
          </div>
        ) : null}
      </div>

      <div className="inline" style={{ justifyContent: 'flex-end' }}>
        <button type="submit" className="btn" disabled={saving}>
          {saving
            ? 'Guardando…'
            : existingEntry
              ? 'Actualizar reporte del día'
              : 'Guardar día en mi Reto 1K - 10K'}
        </button>
      </div>
    </form>
  );
}
