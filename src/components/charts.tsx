// رسوم بيانية خفيفة بـ Recharts مع دعم RTL وألوان الهوية
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { STATUS_CHART_COLORS, statusLabel } from '@/lib/constants';
import { monthLabel } from '@/lib/dates';

const tooltipStyle = { direction: 'rtl' as const, fontFamily: 'Tajawal', borderRadius: 12, fontSize: 12 };

export function MonthlyBars({ data, height = 260 }: { data: { month: string; total: number; executed: number }[]; height?: number }) {
  if (!data.length) return <p className="py-10 text-center text-sm text-stone-500">لا توجد بيانات بعد</p>;
  return (
    <div style={{ height }} dir="ltr" role="img" aria-label="رسم بياني للبرامج حسب الشهر">
      <ResponsiveContainer>
        <BarChart data={data.map((d) => ({ ...d, label: monthLabel(d.month) }))} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
          <XAxis dataKey="label" tick={{ fontSize: 11, fontFamily: 'Tajawal' }} reversed />
          <YAxis allowDecimals={false} tick={{ fontSize: 11 }} orientation="right" />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontFamily: 'Tajawal', fontSize: 12 }} />
          <Bar dataKey="total" name="المخطط" fill="#a9d6dc" radius={[6, 6, 0, 0]} />
          <Bar dataKey="executed" name="المنفذ المعتمد" fill="#0f4c5c" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StatusPie({ data, height = 260, labels }: { data: { status: string; count: number }[]; height?: number; labels?: Record<string, string> }) {
  const rows = data.filter((d) => d.count > 0).map((d) => ({ name: statusLabel(d.status, labels), value: d.count, color: STATUS_CHART_COLORS[d.status] ?? '#a8a29e' }));
  if (!rows.length) return <p className="py-10 text-center text-sm text-stone-500">لا توجد بيانات بعد</p>;
  return (
    <div style={{ height }} role="img" aria-label="رسم بياني لتوزيع الحالات">
      <ResponsiveContainer>
        <PieChart>
          <Pie data={rows} dataKey="value" nameKey="name" innerRadius="55%" outerRadius="85%" paddingAngle={2}>
            {rows.map((r) => <Cell key={r.name} fill={r.color} />)}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontFamily: 'Tajawal', fontSize: 12 }} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function HorizontalBars({ data, dataKey, nameKey = 'name', color = '#0f4c5c', height, secondKey, secondName, name }: {
  data: Record<string, unknown>[]; dataKey: string; nameKey?: string; color?: string; height?: number; secondKey?: string; secondName?: string; name?: string;
}) {
  if (!data.length) return <p className="py-10 text-center text-sm text-stone-500">لا توجد بيانات بعد</p>;
  const h = height ?? Math.max(160, data.length * 38);
  return (
    <div style={{ height: h }} dir="ltr" role="img" aria-label="رسم بياني أفقي">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 8, left: 8, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} reversed />
          <YAxis type="category" dataKey={nameKey} width={130} tick={{ fontSize: 11, fontFamily: 'Tajawal' }} orientation="right" />
          <Tooltip contentStyle={tooltipStyle} />
          {secondKey && <Legend wrapperStyle={{ fontFamily: 'Tajawal', fontSize: 12 }} />}
          <Bar dataKey={dataKey} name={name ?? dataKey} fill={color} radius={[6, 0, 0, 6]} />
          {secondKey && <Bar dataKey={secondKey} name={secondName} fill="#b08d57" radius={[6, 0, 0, 6]} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
