"use client";

import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

interface TrendPoint {
  attemptId: string;
  title: string;
  date: string;
  percentage: number;
  accuracy: number;
}

export function ScoreTrendChart({ data }: { data: TrendPoint[] }) {
  if (data.length === 0) {
    return (
      <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-line text-sm text-ink-muted">
        Complete your first test to see your score trend here.
      </div>
    );
  }

  const formatted = data.map((d, idx) => ({
    ...d,
    label: `#${idx + 1}`,
  }));

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={formatted} margin={{ top: 10, right: 16, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--line)" />
          <XAxis dataKey="label" tick={{ fill: "var(--ink-muted)", fontSize: 12 }} />
          <YAxis domain={[0, 100]} tick={{ fill: "var(--ink-muted)", fontSize: 12 }} unit="%" />
          <Tooltip
            contentStyle={{
              backgroundColor: "var(--surface)",
              borderColor: "var(--line)",
              borderRadius: "8px",
              color: "var(--ink)",
              fontSize: "12px",
            }}
          />
          <Line
            type="monotone"
            dataKey="percentage"
            name="Score %"
            stroke="var(--accent)"
            strokeWidth={2.5}
            dot={{ r: 4 }}
          />
          <Line
            type="monotone"
            dataKey="accuracy"
            name="Accuracy %"
            stroke="#10b981"
            strokeWidth={2}
            strokeDasharray="4 4"
            dot={{ r: 3 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
