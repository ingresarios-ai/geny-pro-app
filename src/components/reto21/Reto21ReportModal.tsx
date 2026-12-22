'use client';

import { useEffect, useState } from 'react';
import { Sparkles, X, RefreshCw, ExternalLink } from 'lucide-react';
import {
  AccountType,
  POSITIVE_SENTIMENTS,
  NEGATIVE_SENTIMENTS,
  formatCurrencyUsd,
  formatProfitFactor,
  isPositiveProfitFactor,
  maskEmail,
  type RankedTrader,
} from '@/lib/reto21';

interface Reto21ReportModalProps {
  trader: RankedTrader | null;
  onClose: () => void;
  viewMode: 'admin' | 'tribu';
  isStaff: boolean;
}

function formatNumber(num: number | null | undefined, isCurrency = false): string {
  if (isCurrency) {
    return formatCurrencyUsd(num);
  }
  if (num === Infinity) return '∞';
  if (num == null || Number.isNaN(num)) return '0.00';
  return num.toFixed(2);
}

function getSentimentClass(sentiment: string): string {
  if ((POSITIVE_SENTIMENTS as readonly string[]).some((p) => sentiment.includes(p))) {
    return 'badge active';
  }
  if ((NEGATIVE_SENTIMENTS as readonly string[]).some((n) => sentiment.includes(n))) {
    return 'badge canceled';
  }
  return 'tag';
}

function getAccountTypeBadge(type?: AccountType) {
  switch (type) {
    case AccountType.REAL_PA:
      return <span className="badge active">Cuenta Real/PA</span>;
    case AccountType.FUNDING_TEST:
      return <span className="badge past_due">Prueba de Fondeo</span>;
    case AccountType.DEMO:
      return <span className="badge paused">Cuenta Demo</span>;
    default:
      return <span className="tag">{type || 'Desconocido'}</span>;
  }
}

export function Reto21ReportModal({
  trader,
  onClose,
  viewMode,
  isStaff,
}: Reto21ReportModalProps) {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState('');
  const [analysisErr, setAnalysisErr] = useState('');

  const canAnalyze = Boolean(trader && (isStaff || trader.isCurrentUser));

  async function runAnalysis(target: RankedTrader) {
    setIsAnalyzing(true);
    setAnalysis('');
    setAnalysisErr('');
    try {
      const res = await fetch('/api/reto21/analyze', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ trader: target }),
      });
      const json = (await res.json()) as { analysis?: string; error?: string };
      if (!res.ok) {
        setAnalysisErr(json.error || 'No se pudo generar el análisis IA.');
      } else {
        setAnalysis(json.analysis || '');
      }
    } catch {
      setAnalysisErr('Error de red al consultar el análisis IA.');
    } finally {
      setIsAnalyzing(false);
    }
  }

  useEffect(() => {
    if (!trader) return;
    if (isStaff || trader.isCurrentUser) {
      void runAnalysis(trader);
    } else {
      setAnalysis('');
      setAnalysisErr('');
    }
  }, [trader, isStaff]);

  if (!trader) return null;

  const shownEmail =
    viewMode === 'admin' && isStaff
      ? trader.email
      : trader.maskedEmail || maskEmail(trader.email);

  const sortedSentiments = Object.entries(trader.sentiments || {}).sort(
    ([, a], [, b]) => b - a
  );
  const totalSentimentDays = sortedSentiments.reduce((acc, [, count]) => acc + count, 0);

  return (
    <div className="r21v2-modal-bg" onClick={onClose} role="presentation">
      <div
        className="r21v2-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Reporte individual Reto 1K - 10K"
      >
        <div className="ph" style={{ marginBottom: 14 }}>
          <div>
            <span className="g-eyebrow">REPORTE INDIVIDUAL · RETO 1K - 10K</span>
            <h2 style={{ marginTop: 2 }}>{shownEmail}</h2>
            <div className="inline" style={{ marginTop: 6 }}>
              <span className="tag num" style={{ borderColor: 'rgba(140,255,46,.5)', color: 'var(--lime)' }}>
                Rank #{trader.rank}
              </span>
              <span className="tag num">Score {(trader.score * 100).toFixed(2)}%</span>
              {getAccountTypeBadge(trader.accountType)}
              <span className="muted" style={{ fontSize: 12 }}>
                {trader.diasOperados}/21 días operados · {trader.participations} reportes
              </span>
            </div>
          </div>
          <button type="button" className="x" onClick={onClose} aria-label="Cerrar">
            <X size={18} />
          </button>
        </div>

        <div className="r21v2-kpis" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', marginBottom: 16 }}>
          <div className="r21v2-kpi">
            <span className="r21v2-kpi-hd">Profit Factor</span>
            <span
              className={`r21v2-kpi-val ${
                isPositiveProfitFactor(
                  trader.profitFactor,
                  trader.totalGains,
                  trader.totalLosses
                )
                  ? 'up'
                  : 'down'
              }`}
            >
              {formatProfitFactor(trader.profitFactor, trader.totalGains, trader.totalLosses)}
            </span>
          </div>
          <div className="r21v2-kpi">
            <span className="r21v2-kpi-hd">Avg. Bateo</span>
            <span className="r21v2-kpi-val">{(trader.battingAverage * 100).toFixed(1)}%</span>
          </div>
          <div className="r21v2-kpi">
            <span className="r21v2-kpi-hd">P/G Promedio</span>
            <span className={`r21v2-kpi-val ${trader.avgPL >= 0 ? 'up' : 'down'}`}>
              {formatNumber(trader.avgPL, true)}
            </span>
          </div>
          <div className="r21v2-kpi">
            <span className="r21v2-kpi-hd">Trades Totales</span>
            <span className="r21v2-kpi-val">{trader.totalTrades}</span>
          </div>
          <div className="r21v2-kpi">
            <span className="r21v2-kpi-hd">Ganancias Brutas</span>
            <span className="r21v2-kpi-val up">{formatNumber(trader.totalGains, true)}</span>
          </div>
          <div className="r21v2-kpi">
            <span className="r21v2-kpi-hd">Pérdidas Brutas</span>
            <span className="r21v2-kpi-val down">{formatNumber(trader.totalLosses, true)}</span>
          </div>
        </div>

        <div style={{ borderTop: '1px solid var(--line)', paddingTop: 14, marginBottom: 14 }}>
          <h3 style={{ fontSize: 15, marginBottom: 8 }}>Análisis Emocional</h3>
          {sortedSentiments.length > 0 ? (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 7 }}>
              {sortedSentiments.map(([sentiment, count]) => (
                <span key={sentiment} className={getSentimentClass(sentiment)}>
                  <span>{sentiment}</span>
                  <span className="num" style={{ opacity: 0.85 }}>
                    {totalSentimentDays > 0
                      ? `${((count / totalSentimentDays) * 100).toFixed(0)}%`
                      : count}
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <p className="muted" style={{ fontSize: 13 }}>
              No se han registrado sentimientos aún.
            </p>
          )}
        </div>

        {trader.evidences && trader.evidences.length > 0 ? (
          <div style={{ borderTop: '1px solid var(--line)', paddingTop: 14, marginBottom: 14 }}>
            <h3 style={{ fontSize: 15, marginBottom: 8 }}>Evidencias recientes</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {trader.evidences.slice(-6).map((ev, i) => (
                <div key={`${ev.date}-${i}`} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <span className="tag num">{ev.date}</span>
                  {ev.accountUrl ? (
                    <a
                      href={ev.accountUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn sm ghost"
                    >
                      Cuenta <ExternalLink size={12} />
                    </a>
                  ) : null}
                  {ev.playbookUrl ? (
                    <a
                      href={ev.playbookUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn sm ghost"
                    >
                      Playbook <ExternalLink size={12} />
                    </a>
                  ) : null}
                </div>
              ))}
            </div>
          </div>
        ) : null}

        {canAnalyze ? (
          <div style={{ borderTop: '1px solid var(--line)', paddingTop: 14 }}>
            <div className="ph" style={{ marginBottom: 8 }}>
              <h3 style={{ fontSize: 15, display: 'flex', alignItems: 'center', gap: 7 }}>
                <Sparkles size={16} style={{ color: 'var(--lime)' }} /> Análisis por Geny IA
              </h3>
              <button
                type="button"
                className="btn sm ghost"
                disabled={isAnalyzing}
                onClick={() => runAnalysis(trader)}
              >
                <RefreshCw size={13} /> {isAnalyzing ? 'Analizando…' : 'Regenerar'}
              </button>
            </div>
            {isAnalyzing ? (
              <p className="muted" style={{ fontSize: 13 }}>
                Analizando desempeño, emociones y consistencia…
              </p>
            ) : analysisErr ? (
              <p className="r21alert">{analysisErr}</p>
            ) : (
              <div
                style={{
                  background: '#0A1016',
                  border: '1px solid var(--line)',
                  borderRadius: 10,
                  padding: 14,
                  fontSize: 13.5,
                  lineHeight: 1.6,
                  color: '#D7E2EC',
                  whiteSpace: 'pre-wrap',
                }}
              >
                {analysis || 'Sin análisis generado todavía.'}
              </div>
            )}
          </div>
        ) : null}

        <div className="inline" style={{ justifyContent: 'flex-end', marginTop: 16 }}>
          <button type="button" className="btn sm" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}
