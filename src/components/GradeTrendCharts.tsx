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
import type { ExamSubject, MockExamWithScores } from '../types'

// 차트 색: 선 하나짜리 작은 차트 여러 개라 파란색 하나만 사용
const SERIES = '#257de0'
const TEXT_SECONDARY = '#666666'
const GRID = '#e5e7eb'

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
    <div className="grid grid-cols-2 gap-x-3 gap-y-5">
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
  return (
    <figure className="min-w-0">
      <figcaption className="flex items-baseline justify-between text-xs">
        <span className="text-sm font-semibold text-gray-900">{subject}</span>
        <span className="text-gray-500">
          {latest ? `최근 ${latest.grade}등급` : '기록 없음'}
          {target !== null && ` · 목표 ${target}`}
        </span>
      </figcaption>
      <div className="mt-1 h-36">
        {points.length === 0 ? (
          <div className="flex h-full items-center justify-center rounded-lg bg-gray-50 text-xs text-gray-400">
            등급을 입력하면 그래프가 그려져요
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -28 }}>
              <CartesianGrid vertical={false} stroke={GRID} />
              <XAxis
                dataKey="month"
                tick={{ fontSize: 10, fill: TEXT_SECONDARY }}
                tickLine={false}
                axisLine={{ stroke: GRID }}
                interval="preserveStartEnd"
              />
              <YAxis
                reversed
                domain={[1, 9]}
                ticks={[1, 3, 5, 7, 9]}
                allowDecimals={false}
                tick={{ fontSize: 10, fill: TEXT_SECONDARY }}
                tickLine={false}
                axisLine={false}
              />
              {target !== null && (
                <ReferenceLine
                  y={target}
                  stroke={TEXT_SECONDARY}
                  strokeWidth={1.5}
                  strokeDasharray="6 4"
                  label={{
                    value: `목표 ${target}`,
                    position: 'insideTopLeft',
                    fontSize: 10,
                    fill: TEXT_SECONDARY,
                  }}
                />
              )}
              <Tooltip content={<PointTooltip />} cursor={{ stroke: GRID }} />
              <Line
                type="linear"
                dataKey="grade"
                stroke={SERIES}
                strokeWidth={2}
                dot={{ r: 4, fill: SERIES, stroke: '#ffffff', strokeWidth: 2 }}
                activeDot={{ r: 6, fill: SERIES, stroke: '#ffffff', strokeWidth: 2 }}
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
    <div className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs shadow-sm">
      <p className="font-semibold text-gray-900">{p.name}</p>
      <p className="text-gray-700">{p.grade}등급</p>
      {(p.raw !== null || p.percentile !== null) && (
        <p className="text-gray-500">
          {p.raw !== null && `원점수 ${p.raw}`}
          {p.raw !== null && p.percentile !== null && ' · '}
          {p.percentile !== null && `백분위 ${p.percentile}`}
        </p>
      )}
    </div>
  )
}
