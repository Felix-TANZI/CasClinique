"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Progression } from "@/contrats";
import { dateCourte } from "@/lib/libelles";

type Point = Progression["historique"][number] & { rang: number };
const trait = { fill: "var(--color-encre-2)", fontSize: 12 };

function Detail({ active, payload }: { active?: boolean; payload?: readonly { payload?: Point }[] }) {
  const point = payload?.[0]?.payload;
  if (!active || !point) return null;
  return (
    <div className="max-w-56 rounded-commande border border-filet bg-white px-2 py-1 shadow-flottant">
      <p className="font-semibold">{Math.round(point.score)} / 100</p>
      <p className="text-petit text-encre-2">
        {point.pathologie}, {dateCourte(point.terminee_le)}
      </p>
    </div>
  );
}

export default function CourbeScores({ points }: { points: Point[] }) {
  return (
    <ResponsiveContainer width="100%" height={220}>
      <LineChart data={points} margin={{ top: 16, right: 32, bottom: 0, left: 0 }} title="Évolution des scores">
        <CartesianGrid vertical={false} stroke="var(--color-filet)" />
        <XAxis dataKey="rang" tickFormatter={(rang: number) => points[rang - 1]?.cas_code ?? ""} tick={trait} tickLine={false} axisLine={{ stroke: "var(--color-filet)" }} minTickGap={16} />
        <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} width={32} tick={trait} tickLine={false} axisLine={false} />
        <Tooltip content={<Detail />} cursor={{ stroke: "var(--color-bord)" }} isAnimationActive={false} />
        <Line
          dataKey="score"
          type="linear"
          stroke="var(--color-bleu)"
          strokeWidth={2}
          isAnimationActive={false}
          dot={{ r: 5, fill: "var(--color-bleu)", stroke: "var(--color-white)", strokeWidth: 2 }}
          activeDot={{ r: 6, fill: "var(--color-bleu)", stroke: "var(--color-white)", strokeWidth: 2 }}
          label={({ index, x, y }: { index?: number; x?: number | string; y?: number | string }) =>
            index === points.length - 1 ? (
              <text x={Number(x) + 9} y={Number(y) + 4} fontSize={12} className="fill-encre font-bold">
                {Math.round(points[index]?.score ?? 0)}
              </text>
            ) : (
              <g />
            )
          }
        />
      </LineChart>
    </ResponsiveContainer>
  );
}
