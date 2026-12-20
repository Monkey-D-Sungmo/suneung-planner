import { useCallback, useEffect, useState } from 'react'
import ErrorBox from '../../components/ErrorBox'
import GradeTrendCharts from '../../components/GradeTrendCharts'
import { appToday, formatShortDate } from '../../lib/date'
import { deleteMockExam, fetchMockExams, fetchTargetGrades, saveMockExam } from '../../lib/data'
import { EXAM_PRESETS, EXAM_SUBJECTS } from '../../lib/subjects'
import type { ExamSubject, MockExamWithScores } from '../../types'

type Loaded = {
  exams: MockExamWithScores[]
  targets: Partial<Record<ExamSubject, number>>
}

export default function Exams() {
  const [data, setData] = useState<Loaded | null>(null)
  const [error, setError] = useState<string | null>(null)
  /** null = 폼 닫힘, 'new' = 새로 입력, 숫자 = 그 회차 수정 */
  const [editing, setEditing] = useState<'new' | number | null>(null)

  const reload = useCallback(() => {
    Promise.all([fetchMockExams(), fetchTargetGrades()])
      .then(([exams, targets]) => {
        setData({ exams, targets })
        setError(null)
      })
      .catch((e: Error) => setError(e.message))
  }, [])

  useEffect(reload, [reload])

  async function handleDelete(exam: MockExamWithScores) {
    if (!window.confirm(`'${exam.name}' 기록을 삭제할까요?`)) return
    try {
      await deleteMockExam(exam.id)
      reload()
    } catch (e) {
      setError((e as Error).message)
    }
  }

  if (!data) {
    return error ? <ErrorBox message={error} onRetry={reload} /> : <p className="text-gray-500">불러오는 중…</p>
  }

  const newestFirst = [...data.exams].sort((a, b) => b.exam_date.localeCompare(a.exam_date))
  const editingExam = typeof editing === 'number' ? data.exams.find((e) => e.id === editing) : undefined

  return (
    <section className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">모의고사</h1>
        {editing === null && (
          <button
            onClick={() => setEditing('new')}
            className="rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white"
          >
            + 성적 입력
          </button>
        )}
      </div>

      {error && <ErrorBox message={error} />}

      {editing !== null && (
        <ExamForm
          key={editing}
          exam={editingExam}
          onCancel={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
        />
      )}

      <div>
        <h2 className="mb-3 font-bold">등급 추이</h2>
        <GradeTrendCharts exams={data.exams} targets={data.targets} />
        <p className="mt-2 text-[11px] text-gray-500">위로 갈수록 좋은 등급 · 점선은 목표 등급</p>
      </div>

      <div>
        <h2 className="mb-3 font-bold">기록</h2>
        {newestFirst.length === 0 ? (
          <p className="rounded-xl bg-gray-50 p-6 text-center text-sm text-gray-500">
            아직 기록이 없어요. ‘+ 성적 입력’을 눌러 첫 모의고사를 넣어 보세요.
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {newestFirst.map((exam) => (
              <li key={exam.id} className="rounded-2xl border border-gray-200 p-4">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="font-semibold">{exam.name}</p>
                  <p className="text-xs text-gray-500">{formatShortDate(exam.exam_date)}</p>
                </div>
                <ScoreTable exam={exam} targets={data.targets} />
                <div className="mt-3 flex gap-2 text-sm">
                  <button
                    onClick={() => setEditing(exam.id)}
                    className="flex-1 rounded-lg border border-gray-300 py-2"
                  >
                    수정
                  </button>
                  <button
                    onClick={() => handleDelete(exam)}
                    className="rounded-lg border border-gray-300 px-4 py-2 text-red-600"
                  >
                    삭제
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}

/** 회차 하나의 과목별 점수 표 (그래프의 숫자 확인용) */
function ScoreTable({
  exam,
  targets,
}: {
  exam: MockExamWithScores
  targets: Partial<Record<ExamSubject, number>>
}) {
  return (
    <table className="mt-2 w-full text-sm">
      <thead>
        <tr className="text-xs text-gray-500">
          <th className="py-1 text-left font-normal">과목</th>
          <th className="py-1 text-right font-normal">원점수</th>
          <th className="py-1 text-right font-normal">등급</th>
          <th className="py-1 text-right font-normal">백분위</th>
        </tr>
      </thead>
      <tbody>
        {EXAM_SUBJECTS.map((subject) => {
          const s = exam.scores.find((x) => x.subject === subject)
          const target = targets[subject]
          const met = s?.grade != null && target !== undefined && s.grade <= target
          return (
            <tr key={subject} className="border-t border-gray-100">
              <td className="py-1.5">{subject}</td>
              <td className="py-1.5 text-right">{s?.raw_score ?? '-'}</td>
              <td className="py-1.5 text-right font-semibold">
                {s?.grade != null ? `${s.grade}등급` : '-'}
                {met && <span className="ml-1 text-xs font-normal text-gray-500" title="목표 달성">✓</span>}
              </td>
              <td className="py-1.5 text-right">{s?.percentile ?? '-'}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

type Row = { raw: string; grade: string; percentile: string }

function ExamForm({
  exam,
  onCancel,
  onSaved,
}: {
  exam?: MockExamWithScores
  onCancel: () => void
  onSaved: () => void
}) {
  const initialPreset = exam ? (EXAM_PRESETS.includes(exam.name) ? exam.name : 'custom') : EXAM_PRESETS[0]
  const [preset, setPreset] = useState(initialPreset)
  const [customName, setCustomName] = useState(initialPreset === 'custom' ? (exam?.name ?? '') : '')
  const [date, setDate] = useState(exam?.exam_date ?? appToday())
  const [rows, setRows] = useState<Record<ExamSubject, Row>>(() =>
    Object.fromEntries(
      EXAM_SUBJECTS.map((subject) => {
        const s = exam?.scores.find((x) => x.subject === subject)
        return [
          subject,
          {
            raw: s?.raw_score?.toString() ?? '',
            grade: s?.grade?.toString() ?? '',
            percentile: s?.percentile?.toString() ?? '',
          },
        ]
      }),
    ) as Record<ExamSubject, Row>,
  )
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  function setCell(subject: ExamSubject, field: keyof Row, value: string) {
    setRows((r) => ({ ...r, [subject]: { ...r[subject], [field]: value.replace(/[^0-9]/g, '') } }))
  }

  async function handleSave() {
    const name = preset === 'custom' ? customName.trim() : preset
    if (!name) return setError('회차 이름을 입력해 주세요.')
    if (!date) return setError('시험 날짜를 입력해 주세요.')

    const toNum = (v: string) => (v === '' ? null : Number(v))
    const scores = EXAM_SUBJECTS.map((subject) => ({
      subject,
      raw_score: toNum(rows[subject].raw),
      grade: toNum(rows[subject].grade),
      percentile: toNum(rows[subject].percentile),
    }))
    for (const s of scores) {
      if (s.raw_score !== null && s.raw_score > 100) return setError(`${s.subject} 원점수는 0~100이에요.`)
      if (s.grade !== null && (s.grade < 1 || s.grade > 9)) return setError(`${s.subject} 등급은 1~9예요.`)
      if (s.percentile !== null && s.percentile > 100) return setError(`${s.subject} 백분위는 0~100이에요.`)
    }

    setSaving(true)
    setError(null)
    try {
      await saveMockExam({ id: exam?.id, name, exam_date: date, scores })
      onSaved()
    } catch (e) {
      setError((e as Error).message)
      setSaving(false)
    }
  }

  const chip = (selected: boolean) =>
    `rounded-full border px-3 py-2 text-sm ${
      selected ? 'border-blue-600 bg-blue-600 text-white' : 'border-gray-300 bg-white'
    }`

  return (
    <div className="rounded-2xl border-2 border-blue-600 p-4">
      <h2 className="font-bold">{exam ? '성적 수정' : '성적 입력'}</h2>

      <p className="mt-4 mb-2 text-sm font-medium">회차</p>
      <div className="flex flex-wrap gap-2">
        {EXAM_PRESETS.map((p) => (
          <button key={p} type="button" onClick={() => setPreset(p)} className={chip(preset === p)}>
            {p}
          </button>
        ))}
        <button type="button" onClick={() => setPreset('custom')} className={chip(preset === 'custom')}>
          직접 입력
        </button>
      </div>
      {preset === 'custom' && (
        <input
          value={customName}
          onChange={(e) => setCustomName(e.target.value)}
          placeholder="예: 4월 사설 모의고사"
          className="mt-2 w-full rounded-lg border border-gray-300 px-3 py-2.5"
        />
      )}

      <label className="mt-4 block text-sm font-medium">
        시험 날짜
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          className="mt-2 block w-full rounded-lg border border-gray-300 px-3 py-2.5"
        />
      </label>

      <table className="mt-4 w-full text-sm">
        <thead>
          <tr className="text-xs text-gray-500">
            <th className="pb-1 text-left font-normal">과목</th>
            <th className="pb-1 font-normal">원점수</th>
            <th className="pb-1 font-normal">등급</th>
            <th className="pb-1 font-normal">백분위</th>
          </tr>
        </thead>
        <tbody>
          {EXAM_SUBJECTS.map((subject) => (
            <tr key={subject}>
              <td className="py-1 pr-2 whitespace-nowrap">{subject}</td>
              {(['raw', 'grade', 'percentile'] as const).map((field) => (
                <td key={field} className="p-1">
                  <input
                    inputMode="numeric"
                    value={rows[subject][field]}
                    onChange={(e) => setCell(subject, field, e.target.value)}
                    maxLength={field === 'grade' ? 1 : 3}
                    aria-label={`${subject} ${field === 'raw' ? '원점수' : field === 'grade' ? '등급' : '백분위'}`}
                    className="w-full rounded-lg border border-gray-300 px-2 py-2 text-center"
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-1 text-[11px] text-gray-500">모르는 칸은 비워 두세요. 그래프는 등급으로 그려요.</p>

      {error && <p className="mt-3 text-sm text-red-600">{error}</p>}

      <div className="mt-4 flex gap-2">
        <button
          onClick={onCancel}
          className="flex-1 rounded-xl border border-gray-300 py-3 text-sm"
          disabled={saving}
        >
          취소
        </button>
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex-[2] rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {saving ? '저장 중…' : '저장'}
        </button>
      </div>
    </div>
  )
}
