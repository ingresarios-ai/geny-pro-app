'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts';

interface Reto21ChartsProps {
  tradePerformanceData: { name: string; Positivas: number; Negativas: number }[];
  accountTypeDistribution: { name: string; value: number }[];
  showPieChart: boolean;
  sentimentData: { name: string; value: number }[];
  participationData: { days: string; traders: number }[];
}

const PIE_COLORS = ['#00FF94', '#FFC21A', '#2B9AFF', '#8B6BFF'];

const TOOLTIP_STYLE = {
  backgroundColor: 'var(--bg)',
  border: '1px solid var(--line)',
  borderRadius: '10px',
  color: 'var(--fg)',
  fontSize: '12.5px',
  backdropFilter: 'blur(12px)',
  boxShadow: '0 8px 24px rgba(15, 23, 42, 0.16)',
};

export function Reto21Charts({
  tradePerformanceData,
  accountTypeDistribution,
  showPieChart,
  sentimentData,
  participationData,
}: Reto21ChartsProps) {
  return (
    <div className="r21v2-charts-grid">
      <div className="r21v2-chart-card">
        <h3>Rendimiento de Trades</h3>
        <ResponsiveContainer width="100%" height={280}>
          <BarChart data={tradePerformanceData}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
            <XAxis dataKey="name" stroke="var(--muted)" />
            <YAxis stroke="var(--muted)" allowDecimals={false} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={{ color: 'var(--fg)' }}
              cursor={{ fill: 'rgba(140, 255, 46, 0.08)' }}
            />
            <Legend wrapperStyle={{ color: 'var(--muted)' }} />
            <Bar dataKey="Positivas" fill="#00FF94" radius={[6, 6, 0, 0]} />
            <Bar dataKey="Negativas" fill="#FF4D6D" radius={[6, 6, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {showPieChart ? (
        <div className="r21v2-chart-card">
          <h3>Distribución por Tipo de Cuenta</h3>
          {accountTypeDistribution.length > 0 ? (
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={accountTypeDistribution}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  outerRadius={98}
                  dataKey="value"
                  nameKey="name"
                  label={({
                    cx,
                    cy,
                    midAngle,
                    innerRadius,
                    outerRadius,
                    percent,
                  }: {
                    cx?: number;
                    cy?: number;
                    midAngle?: number;
                    innerRadius?: number;
                    outerRadius?: number;
                    percent?: number;
                  }) => {
                    if (
                      cx == null ||
                      cy == null ||
                      midAngle == null ||
                      innerRadius == null ||
                      outerRadius == null ||
                      percent == null
                    ) {
                      return null;
                    }
                    const radius = innerRadius + (outerRadius - innerRadius) * 0.55;
                    const x = cx + radius * Math.cos(-midAngle * (Math.PI / 180));
                    const y = cy + radius * Math.sin(-midAngle * (Math.PI / 180));
                    return (
                      <text
                        x={x}
                        y={y}
                        fill="#070A0E"
                        fontWeight={700}
                        fontSize={12}
                        textAnchor="middle"
                        dominantBaseline="central"
                      >
                        {`${(percent * 100).toFixed(0)}%`}
                      </text>
                    );
                  }}
                >
                  {accountTypeDistribution.map((entry, index) => (
                    <Cell
                      key={entry.name}
                      fill={PIE_COLORS[index % PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: 'var(--fg)' }} />
                <Legend wrapperStyle={{ color: 'var(--muted)' }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="empty" style={{ padding: 48 }}>
              Aún no hay cuentas registradas.
            </div>
          )}
        </div>
      ) : null}

      <div className="r21v2-chart-card">
        <h3>Distribución de Sentimientos (Top 10)</h3>
        {sentimentData.length > 0 ? (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart
              data={sentimentData}
              layout="vertical"
              margin={{ top: 5, right: 20, left: 16, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
              <XAxis type="number" stroke="var(--muted)" allowDecimals={false} />
              <YAxis
                type="category"
                dataKey="name"
                stroke="var(--muted)"
                width={115}
                tick={{ fontSize: 12 }}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelStyle={{ color: 'var(--fg)' }}
                cursor={{ fill: 'rgba(139, 107, 255, 0.12)' }}
              />
              <Bar
                dataKey="value"
                fill="#8B6BFF"
                name="Reportes"
                radius={[0, 6, 6, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="empty" style={{ padding: 48 }}>
            Aún no hay sentimientos registrados.
          </div>
        )}
      </div>

      <div className="r21v2-chart-card">
        <h3>Progreso de Participación</h3>
        {participationData.length > 0 ? (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={participationData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
              <XAxis dataKey="days" stroke="var(--muted)" />
              <YAxis
                stroke="var(--muted)"
                allowDecimals={false}
                label={{
                  value: 'Nº de Traders',
                  angle: -90,
                  position: 'insideLeft',
                  fill: 'var(--muted)',
                  fontSize: 12,
                }}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelStyle={{ color: 'var(--fg)' }}
                cursor={{ fill: 'rgba(0, 210, 255, 0.1)' }}
              />
              <Bar
                dataKey="traders"
                fill="#00D2FF"
                name="Traders"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="empty" style={{ padding: 48 }}>
            Aún no hay reportes registrados.
          </div>
        )}
      </div>
    </div>
  );
}
