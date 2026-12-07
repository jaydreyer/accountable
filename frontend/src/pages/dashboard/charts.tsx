/** Dashboard charts (DB2–DB5), with tooltips that give exact amounts. */
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Funnel,
  FunnelChart,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { stageColor, useStages } from "../../api/stages";
import type { DashboardMetrics } from "../../api/types";
import { formatMoney, formatMoneyShort, formatPercent, monthLabel, monthLongLabel } from "../../lib/format";

/** Round axis ticks from zero: steps of 1, 2, 2.5 or 5 times a power of ten, about `count` of them. */
export function niceTicks(max: number, count = 5, integer = false): number[] {
  if (!(max > 0)) return [0, 1];
  const rough = max / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const steps = integer ? [1, 2, 5, 10] : [1, 2, 2.5, 5, 10];
  let step = power * (steps.find((m) => power * m >= rough) ?? 10);
  if (integer) step = Math.max(1, Math.round(step));
  const ticks = [0];
  while (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
  return ticks;
}

type TipProps = { active?: boolean; payload?: { value?: number; payload?: Record<string, unknown>; name?: string; color?: string }[]; label?: string };

function RevenueTip({ active, payload }: TipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as { month: string; cents: number };
  return (
    <div className="chart-tip" role="tooltip">
      <div className="t">{monthLongLabel(point.month)}</div>
      <div className="v">{formatMoney(point.cents)}</div>
    </div>
  );
}

export function RevenueLine({ months }: { months: DashboardMetrics["months"] }) {
  const data = months.map((m) => ({ month: m.month, label: monthLabel(m.month), cents: m.revenue_won.amount }));
  const ticks = niceTicks(Math.max(...data.map((d) => d.cents), 0));
  return (
    <div style={{ height: 240 }} data-testid="revenue-chart" aria-label="Revenue won by month, line chart" role="img">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 18, right: 12, bottom: 0, left: 0 }}>
          <defs>
            {/* The one gradient in the app: a soft fade under the revenue line. */}
            <linearGradient id="revenue-fade" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#06D6A0" stopOpacity={0.32} />
              <stop offset="100%" stopColor="#06D6A0" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke="rgba(205,216,219,.14)" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "rgba(205,216,219,.75)", fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis
            tick={{ fill: "rgba(205,216,219,.75)", fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={56}
            ticks={ticks}
            domain={[0, ticks[ticks.length - 1]]}
            tickFormatter={(v: number) => formatMoneyShort(v, false)}
          />
          <Tooltip content={<RevenueTip />} cursor={{ stroke: "rgba(205,216,219,.4)", strokeDasharray: "3 3" }} />
          <Area
            type="monotone"
            dataKey="cents"
            name="Revenue won"
            stroke="#06D6A0"
            strokeWidth={3}
            fill="url(#revenue-fade)"
            dot={{ r: 3.5, fill: "#073B4C", stroke: "#06D6A0", strokeWidth: 2 }}
            activeDot={{ r: 5.5, fill: "#06D6A0", stroke: "#073B4C", strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function WonLostTip({ active, payload }: TipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as { month: string; won: number; lost: number };
  return (
    <div className="chart-tip" role="tooltip">
      <div className="t">{monthLongLabel(point.month)}</div>
      <div className="v">
        {point.won} won · {point.lost} lost
      </div>
    </div>
  );
}

export function WonLostBars({ months }: { months: DashboardMetrics["months"] }) {
  const data = months.map((m) => ({ month: m.month, label: monthLabel(m.month), won: m.won_count, lost: m.lost_count }));
  // The axis stops at the first round number at or above the busiest month, not a fixed five ticks.
  const ticks = niceTicks(Math.max(...data.map((d) => Math.max(d.won, d.lost)), 0), 3, true);
  return (
    <div style={{ height: 270 }} data-testid="won-lost-chart" aria-label="Deals won and lost by month, bar chart" role="img">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 4, bottom: 0, left: -24 }} barGap={2} barCategoryGap="22%">
          <CartesianGrid stroke="#E6ECEE" vertical={false} />
          <XAxis dataKey="label" tick={{ fill: "rgba(7,59,76,.74)", fontSize: 10 }} axisLine={false} tickLine={false} interval={0} />
          <YAxis allowDecimals={false} ticks={ticks} domain={[0, ticks[ticks.length - 1]]} tick={{ fill: "rgba(7,59,76,.74)", fontSize: 10 }} axisLine={false} tickLine={false} />
          <Tooltip content={<WonLostTip />} cursor={{ fill: "rgba(7,59,76,.05)" }} />
          <Bar dataKey="won" name="Won" fill="#06D6A0" radius={[4, 4, 4, 4]} isAnimationActive={false} />
          <Bar dataKey="lost" name="Lost" fill="#CDD8DB" radius={[4, 4, 4, 4]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

function FunnelTip({ active, payload }: TipProps) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload as { label: string; cents: number; count: number };
  return (
    <div className="chart-tip" role="tooltip">
      <div className="t">
        {point.label} · {point.count} {point.count === 1 ? "deal" : "deals"}
      </div>
      <div className="v">{formatMoney(point.cents)}</div>
    </div>
  );
}

export function SalesFunnel({ funnel }: { funnel: DashboardMetrics["funnel"] }) {
  const stages = useStages();
  const data = funnel.map((f) => ({
    label: stages.label(f.stage),
    // Recharts sizes each band by `size`. Bands taper from full width to no less than 45%,
    // as in mockup D, so the narrow bottom bands still fit their labels; the labels give the real values.
    size: (funnel[0]?.value.amount || 1) * (0.45 + 0.55 * (f.value.amount / (funnel[0]?.value.amount || 1))),
    cents: f.value.amount,
    count: f.deal_count,
    fill: stageColor(f.stage).fill,
    text: f.stage === "negotiation" || f.stage === "won" ? "#FFFFFF" : "#073B4C",
    short: formatMoneyShort(f.value.amount),
  }));
  return (
    <div className="funnel-wrap">
      <div style={{ height: 270 }} data-testid="funnel-chart" aria-label="Sales funnel" role="img">
        <ResponsiveContainer width="100%" height="100%">
          <FunnelChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
            <Tooltip content={<FunnelTip />} />
            <Funnel dataKey="size" data={data} isAnimationActive={false} lastShapeType="rectangle" stroke="#fff" strokeWidth={4}>
              <LabelList
                dataKey="short"
                position="center"
                content={(props) => {
                  const { x = 0, y = 0, width = 0, height = 0, value, index = 0 } = props as {
                    x?: number; y?: number; width?: number; height?: number; value?: string; index?: number;
                  };
                  return (
                    <text
                      x={Number(x) + Number(width) / 2}
                      y={Number(y) + Number(height) / 2}
                      fill={data[index]?.text}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fontSize={12}
                      fontWeight={600}
                      fontFamily="Instrument Sans, sans-serif"
                    >
                      {value}
                    </text>
                  );
                }}
              />
            </Funnel>
          </FunnelChart>
        </ResponsiveContainer>
      </div>
      <ul className="funnel-legend" aria-label="Funnel stages">
        {funnel.map((f) => (
          <li key={f.stage}>
            <b>{stages.label(f.stage)}</b>
            <span>
              {f.deal_count} {f.deal_count === 1 ? "deal" : "deals"}
              {f.carried_pct !== null && ` · ${formatPercent(Math.round(f.carried_pct))}`}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StageTip({ active, payload }: TipProps) {
  const stages = useStages();
  if (!active || !payload?.length) return null;
  return (
    <div className="chart-tip" role="tooltip">
      {payload.map((p) => (
        <div key={p.name} className="v" style={{ fontSize: 12 }}>
          {stages.label(String(p.name))}: {formatMoney(Number(p.value))}
        </div>
      ))}
    </div>
  );
}

export function StageBar({ pipeline }: { pipeline: DashboardMetrics["pipeline_by_stage"] }) {
  const row = Object.fromEntries(pipeline.stages.map((s) => [s.stage, s.value.amount]));
  const shown = pipeline.stages.filter((s) => s.value.amount > 0);
  return (
    <div className="stage-bar" style={{ height: 22 }} data-testid="stage-bar" aria-label="Open pipeline value by stage" role="img">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={[row]} layout="vertical" margin={{ top: 0, right: 0, bottom: 0, left: 0 }} barCategoryGap={0}>
          <XAxis type="number" hide domain={[0, "dataMax"]} />
          <YAxis type="category" hide />
          <Tooltip content={<StageTip />} cursor={false} />
          {shown.map((s, i) => (
            <Bar
              key={s.stage}
              dataKey={s.stage}
              name={s.stage}
              stackId="open"
              fill={stageColor(s.stage).fill}
              stroke="#fff"
              strokeWidth={3}
              radius={i === 0 ? [999, 0, 0, 999] : i === shown.length - 1 ? [0, 999, 999, 0] : 0}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
