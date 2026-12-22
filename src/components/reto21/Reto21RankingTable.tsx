'use client';

import { getAvatarSvg } from '@/lib/avatars';
import {
  AccountType,
  formatCurrencyUsd,
  formatProfitFactor,
  isPositiveProfitFactor,
  maskEmail,
  type RankedTrader,
} from '@/lib/reto21';

interface Reto21RankingTableProps {
  traders: RankedTrader[];
  viewMode: 'admin' | 'tribu';
  isStaff: boolean;
  onSelectTrader?: (trader: RankedTrader) => void;
}

function getAccountTypeBadge(type?: AccountType) {
  switch (type) {
    case AccountType.REAL_PA:
      return <span className="badge active">Real/PA</span>;
    case AccountType.FUNDING_TEST:
      return <span className="badge past_due">Fondeo</span>;
    case AccountType.DEMO:
      return <span className="badge paused">Demo</span>;
    default:
      return <span className="tag">{type || 'Desconocido'}</span>;
  }
}

function getEmailInitial(email: string): string {
  const local = (email.split('@')[0] || 'TR').replace(/\*+/g, '.');
  const parts = local.split(/[._-]/).filter(Boolean);
  if (parts.length > 1) {
    return `${parts[0].charAt(0)}${parts[1].charAt(0)}`.toUpperCase();
  }
  return local.slice(0, 2).toUpperCase() || 'TR';
}

function formatNumber(num: number | null | undefined, isCurrency = false): string {
  if (isCurrency) {
    return formatCurrencyUsd(num);
  }
  if (num === Infinity) return '∞';
  if (num == null || Number.isNaN(num)) return '0.00';
  return num.toFixed(2);
}

export function Reto21RankingTable({
  traders,
  viewMode,
  isStaff,
  onSelectTrader,
}: Reto21RankingTableProps) {
  if (!traders || traders.length === 0) {
    return (
      <div className="empty" style={{ padding: 28 }}>
        No hay reportes registrados en esta categoría todavía.
      </div>
    );
  }

  return (
    <div className="table-wrapper" tabIndex={0} role="region" aria-label="Ranking oficial Reto 1K - 10K">
      <table>
        <thead>
          <tr>
            <th>Rank</th>
            <th>Trader</th>
            <th>Categoría</th>
            <th className="n">Score</th>
            <th className="n">Días Operados</th>
            <th className="n">Trades</th>
            <th className="n">Profit Factor</th>
            <th className="n">Avg. Bateo</th>
            <th className="n">P/G Promedio</th>
          </tr>
        </thead>
        <tbody>
          {traders.map((trader, idx) => {
            const canOpen = Boolean(onSelectTrader && (isStaff || trader.isCurrentUser));
            const shownEmail =
              viewMode === 'admin' && isStaff
                ? trader.email
                : trader.maskedEmail || maskEmail(trader.email);

            return (
              <tr
                key={`${trader.userId || trader.email}-${idx}`}
                className={`${trader.isCurrentUser ? 'r21v2-tr-me' : ''} ${
                  canOpen ? 'r21v2-tr-click' : ''
                }`}
                onClick={() => {
                  if (canOpen && onSelectTrader) onSelectTrader(trader);
                }}
                title={canOpen ? 'Haz clic para ver reporte detallado y análisis IA' : undefined}
              >
                <td className="num" style={{ fontWeight: 700 }}>
                  {trader.rank <= 3 ? (
                    <span className="tag" style={{ borderColor: 'rgba(140,255,46,.5)', color: 'var(--lime)' }}>
                      #{trader.rank}
                    </span>
                  ) : (
                    `#${trader.rank}`
                  )}
                </td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {trader.avatarId ? (
                      <span
                        className="r21v2-avatar r21v2-avatar-svg"
                        aria-hidden="true"
                        dangerouslySetInnerHTML={{ __html: getAvatarSvg(trader.avatarId) }}
                      />
                    ) : (
                      <span className="r21v2-avatar">{getEmailInitial(trader.email)}</span>
                    )}
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                        <span>{trader.rankingAlias || shownEmail}</span>
                        {trader.isCurrentUser ? (
                          <span className="plan-pill pro">Tú</span>
                        ) : null}
                      </div>
                      {viewMode === 'admin' && isStaff && trader.rankingAlias ? (
                        <div className="muted" style={{ fontSize: 11.5 }}>
                          {trader.email}
                        </div>
                      ) : trader.isCurrentUser && trader.displayName && !trader.rankingAlias ? (
                        <div className="muted" style={{ fontSize: 11.5 }}>
                          {trader.displayName}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </td>
                <td>{getAccountTypeBadge(trader.accountType)}</td>
                <td className="n num" style={{ color: 'var(--cyan)', fontWeight: 700 }}>
                  {(trader.score * 100).toFixed(2)}%
                </td>
                <td className="n num">{trader.diasOperados}/21</td>
                <td className="n num">{trader.totalTrades}</td>
                <td
                  className={`n num ${
                    isPositiveProfitFactor(
                      trader.profitFactor,
                      trader.totalGains,
                      trader.totalLosses
                    )
                      ? 'up'
                      : 'down'
                  }`}
                >
                  {formatProfitFactor(
                    trader.profitFactor,
                    trader.totalGains,
                    trader.totalLosses
                  )}
                </td>
                <td className="n num">{(trader.battingAverage * 100).toFixed(1)}%</td>
                <td className={`n num ${trader.avgPL >= 0 ? 'up' : 'down'}`}>
                  {formatNumber(trader.avgPL, true)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
