import { CartesianGrid, Line, LineChart, ReferenceLine, Tooltip, XAxis, YAxis } from "recharts";
import type { TooltipContentProps } from "recharts";
import type { Sensor, Telemetry, Threshold } from "../types";
import { MAX_REPLAY_SECONDS, ONLINE_TIMEOUT, sensors } from "../config";
import { formatDate, formatNumber, formatTime } from "../utils";

type Point = Partial<Telemetry> & { time: number };

export function toPoints(rows: Telemetry[]) {
  const points: Point[] = [];

  for (const row of rows) {
    const time = Date.parse(row.recordedAt);
    const latest = points.at(-1);

    if (latest !== undefined && time - latest.time > ONLINE_TIMEOUT) {
      points.push({ time: latest.time + 1 });
    }

    points.push({ ...row, time });
  }

  return points;
}

export function pointsUntil(points: Point[], until: number) {
  return points.filter(point => point.time <= until && point.time > until - MAX_REPLAY_SECONDS * 1000);
}

type Props = {
  rows: Telemetry[];
  thresholds: Threshold[] | null;
  until: number;
};

export function Charts({ rows, thresholds, until }: Props) {
  if (rows.length === 0) {
    return <p className="card glass muted">Brak pomiarów</p>;
  }

  const points = pointsUntil(toPoints(rows), until);
  const latest = points.at(-1);

  return sensors.map(sensor => (
    <SensorChart
      key={sensor.key}
      sensor={sensor}
      points={points}
      value={latest?.[sensor.key] ?? null}
      threshold={thresholds?.find(item => item.metric === sensor.metric)}
    />
  ));
}

export function ChartTooltip({ active, payload, label }: TooltipContentProps) {
  const sensor = sensors.find(item => item.key === payload[0]?.dataKey);
  const value = payload[0]?.value;

  if (!active || sensor === undefined || typeof value !== "number") {
    return null;
  }

  return (
    <div className="tooltip glass">
      <small>{formatDate(Number(label))}</small>
      <strong>
        {formatNumber(value, sensor.digits)} {sensor.unit}
      </strong>
    </div>
  );
}

type ChartProps = {
  sensor: Sensor;
  points: Point[];
  value: number | null;
  threshold?: Threshold;
};

function SensorChart({ sensor, points, value, threshold }: ChartProps) {
  const axis = { fill: "var(--muted)", fontSize: 12 };
  const limit = threshold?.enabled ? threshold.threshold : null;
  const tooHigh = value !== null && limit !== null && value >= limit;

  return (
    <section className="card glass">
      <div className="chart-header">
        <h3>{sensor.label}</h3>
        <strong className={tooHigh ? "value red" : "value"}>
          {formatNumber(value, sensor.digits)} {value !== null && <small>{sensor.unit}</small>}
        </strong>
      </div>

      <LineChart responsive className="chart" data={points} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
        <CartesianGrid stroke="var(--line)" vertical={false} />
        <XAxis
          dataKey="time"
          type="number"
          domain={["dataMin", "dataMax"]}
          tickFormatter={formatTime}
          tick={axis}
          stroke="var(--line)"
          minTickGap={40}
        />
        <YAxis
          width={48}
          domain={["auto", "auto"]}
          tick={axis}
          axisLine={false}
          tickLine={false}
          tickFormatter={tick => formatNumber(tick, sensor.digits)}
        />
        <Tooltip content={ChartTooltip} />
        {limit !== null && <ReferenceLine y={limit} stroke="var(--red)" strokeDasharray="4 4" />}
        <Line dataKey={sensor.key} stroke="var(--text)" strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </section>
  );
}
