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
  backgroundColor: '#0E151E',
  border: '1px solid #2A3846',
  borderRadius: '10px',
  color: '#E6EEF6',
  fontSize: '12.5px',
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
            <CartesianGrid strokeDasharray="3 3" stroke="#22303F" />
            <XAxis dataKey="name" stroke="#8395A8" />
            <YAxis stroke="#8395A8" allowDecimals={false} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              labelStyle={{ color: '#E6EEF6' }}
              cursor={{ fill: 'rgba(140, 255, 46, 0.08)' }}
            />
            <Legend wrapperStyle={{ color: '#A5B4C4' }} />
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
                <Tooltip contentStyle={TOOLTIP_STYLE} itemStyle={{ color: '#E6EEF6' }} />
                <Legend wrapperStyle={{ color: '#A5B4C4' }} />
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
              <CartesianGrid strokeDasharray="3 3" stroke="#22303F" />
              <XAxis type="number" stroke="#8395A8" allowDecimals={false} />
              <YAxis
                type="category"
                dataKey="name"
                stroke="#8395A8"
                width={115}
                tick={{ fontSize: 12 }}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelStyle={{ color: '#E6EEF6' }}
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
              <CartesianGrid strokeDasharray="3 3" stroke="#22303F" />
              <XAxis dataKey="days" stroke="#8395A8" />
              <YAxis
                stroke="#8395A8"
                allowDecimals={false}
                label={{
                  value: 'Nº de Traders',
                  angle: -90,
                  position: 'insideLeft',
                  fill: '#8395A8',
                  fontSize: 12,
                }}
              />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                labelStyle={{ color: '#E6EEF6' }}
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
