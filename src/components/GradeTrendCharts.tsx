import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { EXAM_SUBJECTS } from '../lib/subjects'
import { CHART_COLORS, subjectHex, useColorMode } from '../lib/theme'
import type { ExamSubject, MockExamWithScores } from '../types'

type Point = {
  name: string
  month: string
  grade: number
  raw: number | null
  percentile: number | null
}

/** 과목별 등급 추이를 작은 차트 여러 개로. y축은 뒤집어서 1등급이 맨 위 */
export default function GradeTrendCharts({
  exams,
  targets,
}: {
  exams: MockExamWithScores[]
  targets: Partial<Record<ExamSubject, number>>
}) {
  const sorted = [...exams].sort((a, b) => a.exam_date.localeCompare(b.exam_date))
  return (
    <div className="grid grid-cols-2 gap-x-4 gap-y-6">
      {EXAM_SUBJECTS.map((subject) => {
        const points: Point[] = sorted.flatMap((exam) => {
          const score = exam.scores.find((s) => s.subject === subject)
          if (!score || score.grade === null) return []
          return [
            {
              name: exam.name,
              month: `${Number(exam.exam_date.slice(5, 7))}월`,
              grade: score.grade,
              raw: score.raw_score,
              percentile: score.percentile,
            },
          ]
        })
        return (
          <SubjectChart
            key={subject}
            subject={subject}
            points={points}
            target={targets[subject] ?? null}
          />
        )
      })}
    </div>
  )
}

function SubjectChart({
  subject,
  points,
  target,
}: {
  subject: ExamSubject
  points: Point[]
  target: number | null
}) {
  const latest = points.at(-1)
  const mode = useColorMode()
  const c = CHART_COLORS[mode]
  const series = subjectHex(subject, mode)
  return (
    <figure className="min-w-0">
      <figcaption className="flex items-center gap-1.5">
        <span aria-hidden className="size-2 rounded-full" style={{ background: series }} />
        <span className="text-caption font-semibold text-ink">{subject}</span>
      </figcaption>
      <p className="mt-1 text-ink">
        {latest ? (
          <>
            <span className="text-title tabular-nums">{latest.grade}</span>
            <span className="text-caption text-ink-2">등급</span>
          </>
        ) : (
          <span className="text-caption text-ink-3">기록 없음</span>
        )}
        {target !== null && <span className="ml-1.5 text-caption text-ink-3">목표 {target}</span>}
      </p>
      <div className="mt-1 h-32">
        {points.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-xl bg-fill px-2 text-center text-caption text-ink-3">
            등급을 입력하면 그려져요
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -28 }}>
              <CartesianGrid vertical={false} stroke={c.grid} />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 11, fill: c.axis }}
                tickLine={false}
                axisLine={{ stroke: c.grid }}
                interval="preserveStartEnd"
              />
              <YAxis
                reversed
                domain={[1, 9]}
                ticks={[1, 3, 5, 7, 9]}
                interval={0}
                allowDecimals={false}
                tick={{ fontSize: 11, fill: c.axis }}
                tickLine={false}
                axisLine={false}
              />
              {target !== null && (
                <ReferenceLine
                  y={target}
                  stroke={c.target}
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  label={{
                    value: `목표 ${target}`,
                    position: 'insideTopLeft',
                    fontSize: 11,
                    fill: c.axis,
                  }}
                />
              )}
              <Tooltip content={<PointTooltip />} cursor={{ stroke: c.grid }} />
              <Line
                type="linear"
                dataKey="grade"
                stroke={series}
                strokeWidth={2}
                dot={{ r: 4, fill: series, stroke: c.card, strokeWidth: 2 }}
                activeDot={{ r: 6, fill: series, stroke: c.card, strokeWidth: 2 }}
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </figure>
  )
}

function PointTooltip({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  if (!active || !payload?.length) return null
  const p = payload[0].payload
  return (
    <div className="rounded-xl border border-line bg-card px-3 py-2 text-caption">
      <p className="font-semibold text-ink">{p.name}</p>
      <p className="text-ink">{p.grade}등급</p>
      {(p.raw !== null || p.percentile !== null) && (
        <p className="text-ink-2">
          {p.raw !== null && `원점수 ${p.raw}`}
          {p.raw !== null && p.percentile !== null && ' · '}
          {p.percentile !== null && `백분위 ${p.percentile}`}
        </p>
      )}
    </div>
  )
}
