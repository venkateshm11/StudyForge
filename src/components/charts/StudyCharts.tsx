import React from 'react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  LineChart,
  Line,
  Cell,
} from 'recharts';

const TOOLTIP_STYLE = {
  backgroundColor: '#22252A',
  border: '1px solid #454A54',
  borderRadius: '6px',
  color: '#F3F0E9',
  fontSize: '12px',
  padding: '8px 10px',
};

export const DailyHoursBarChart: React.FC<{
  data: Array<{ label: string; hours: number; target: number; achieved?: boolean }>;
  targetHours: number;
  height?: number;
}> = ({ data, targetHours, height = 240 }) => (
  <div style={{ width: '100%', height }}>
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#353941" vertical={false} />
        <XAxis
          dataKey="label"
          tick={{ fill: '#A7A9AF', fontSize: 11 }}
          axisLine={{ stroke: '#353941' }}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: '#A7A9AF', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          unit="h"
        />
        <Tooltip
          contentStyle={TOOLTIP_STYLE}
          cursor={{ fill: '#31363E' }}
          formatter={(val: number) => [`${val.toFixed(2)} hrs`, 'Focused']}
        />
        <ReferenceLine
          y={targetHours}
          stroke="#D9A65B"
          strokeDasharray="4 4"
          strokeWidth={1.5}
        />
        <Bar dataKey="hours" radius={[3, 3, 0, 0]} maxBarSize={38}>
          {data.map((entry, idx) => (
            <Cell
              key={`bar-${idx}`}
              fill={
                entry.hours >= entry.target
                  ? '#5F9A76'
                  : entry.hours > 0
                    ? '#D9A65B'
                    : '#353941'
              }
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>
);

export const MonthlyTrendLineChart: React.FC<{
  data: Array<{ day: number; hours: number }>;
  targetHours: number;
  height?: number;
}> = ({ data, targetHours, height = 240 }) => (
  <div style={{ width: '100%', height }}>
    <ResponsiveContainer width="100%" height="100%">
      <LineChart data={data} margin={{ top: 10, right: 12, left: -16, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#353941" vertical={false} />
        <XAxis
          dataKey="day"
          tick={{ fill: '#A7A9AF', fontSize: 11 }}
          axisLine={{ stroke: '#353941' }}
          tickLine={false}
        />
        <YAxis
          tick={{ fill: '#A7A9AF', fontSize: 11 }}
          axisLine={false}
          tickLine={false}
          unit="h"
        />
        <Tooltip
          contentStyle={TOOLTIP_STYLE}
          formatter={(val: number) => [`${val.toFixed(2)} hrs`, 'Focused']}
          labelFormatter={(day) => `Day ${day}`}
        />
        <ReferenceLine y={targetHours} stroke="#5F9A76" strokeDasharray="4 4" />
        <Line
          type="monotone"
          dataKey="hours"
          stroke="#D9A65B"
          strokeWidth={2}
          dot={{ r: 2.5, fill: '#D9A65B', strokeWidth: 0 }}
          activeDot={{ r: 4.5, fill: '#F3F0E9' }}
        />
      </LineChart>
    </ResponsiveContainer>
  </div>
);

export const SubjectComparisonBarChart: React.FC<{
  data: Array<{ name: string; actual: number; planned: number; color: string }>;
  height?: number;
}> = ({ data, height = 260 }) => (
  <div style={{ width: '100%', height }}>
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} layout="vertical" margin={{ top: 6, right: 18, left: 20, bottom: 6 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#353941" horizontal={false} />
        <XAxis type="number" tick={{ fill: '#A7A9AF', fontSize: 11 }} unit="h" axisLine={{ stroke: '#353941' }} tickLine={false} />
        <YAxis type="category" dataKey="name" tick={{ fill: '#F3F0E9', fontSize: 11 }} width={86} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: '#31363E' }} />
        <Bar dataKey="planned" name="Planned (h)" fill="#454A54" radius={[0, 3, 3, 0]} barSize={10} />
        <Bar dataKey="actual" name="Actual (h)" radius={[0, 3, 3, 0]} barSize={10}>
          {data.map((entry, idx) => (
            <Cell key={`sub-${idx}`} fill={entry.color} />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  </div>
);

export const DistractionTrendBarChart: React.FC<{
  data: Array<{ label: string; count: number }>;
  height?: number;
}> = ({ data, height = 200 }) => (
  <div style={{ width: '100%', height }}>
    <ResponsiveContainer width="100%" height="100%">
      <BarChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#353941" vertical={false} />
        <XAxis dataKey="label" tick={{ fill: '#A7A9AF', fontSize: 11 }} axisLine={{ stroke: '#353941' }} tickLine={false} />
        <YAxis allowDecimals={false} tick={{ fill: '#A7A9AF', fontSize: 11 }} axisLine={false} tickLine={false} />
        <Tooltip contentStyle={TOOLTIP_STYLE} cursor={{ fill: '#31363E' }} />
        <Bar dataKey="count" name="Distractions" fill="#B85C5C" radius={[3, 3, 0, 0]} maxBarSize={32} />
      </BarChart>
    </ResponsiveContainer>
  </div>
);
