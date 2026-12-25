import { useCallback, useEffect, useState } from 'react'
import ErrorBox from '../../components/ErrorBox'
import Card from '../../components/Card'
import GradeTrendCharts from '../../components/GradeTrendCharts'
import { CheckIcon } from '../../components/icons'
import SubjectTag from '../../components/SubjectTag'
import { appToday, formatShortDate } from '../../lib/date'
import { deleteMockExam, fetchMockExams, fetchTargetGrades, saveMockExam } from '../../lib/data'
import { EXAM_PRESETS, EXAM_SUBJECTS } from '../../lib/subjects'
import { btnPrimary, btnSecondary, btnSmall, emptyClass, inputClass, labelClass } from '../../lib/ui'
import { useHoldReload } from '../../lib/version'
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
    return error ? <ErrorBox message={error} onRetry={reload} /> : <p className="text-ink-2">불러오는 중…</p>
  }

  const newestFirst = [...data.exams].sort((a, b) => b.exam_date.localeCompare(a.exam_date))
  const editingExam = typeof editing === 'number' ? data.exams.find((e) => e.id === editing) : undefined

  return (
    <section className="flex flex-col gap-5">
      <div className="flex items-center justify-between">
        <h1 className="text-title">모의고사</h1>
        {editing === null && (
          <button onClick={() => setEditing('new')} className={`${btnPrimary} min-h-11 px-4 text-caption`}>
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

      <Card title="등급 추이" aside="위로 갈수록 좋은 등급">
        <GradeTrendCharts exams={data.exams} targets={data.targets} />
        <p className="mt-4 text-caption text-ink-3">점선은 목표 등급이에요.</p>
      </Card>

      <div>
        <h2 className="mb-3 px-1 text-title">기록</h2>
        {newestFirst.length === 0 ? (
          <p className={emptyClass}>아직 기록이 없어요. ‘+ 성적 입력’을 눌러 첫 모의고사를 넣어 보세요.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {newestFirst.map((exam) => (
              <li key={exam.id}>
                <Card title={exam.name} aside={formatShortDate(exam.exam_date)}>
                  <ScoreTable exam={exam} targets={data.targets} />
                  <div className="mt-4 flex gap-2">
                    <button onClick={() => setEditing(exam.id)} className={`${btnSmall} flex-1`}>
                      수정
                    </button>
                    <button onClick={() => handleDelete(exam)} className={`${btnSmall} text-err`}>
                      삭제
                    </button>
                  </div>
                </Card>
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
    <table className="w-full table-fixed text-body tabular-nums">
      <colgroup>
        <col className="w-[34%]" />
        <col />
        <col className="w-[30%]" />
        <col />
      </colgroup>
      <thead>
        <tr className="text-caption text-ink-3">
          <th className="pb-2 text-left font-normal">과목</th>
          <th className="pb-2 text-right font-normal">원점수</th>
          <th className="pb-2 text-right font-normal">등급</th>
          <th className="pb-2 text-right font-normal">백분위</th>
        </tr>
      </thead>
      <tbody>
        {EXAM_SUBJECTS.map((subject) => {
          const s = exam.scores.find((x) => x.subject === subject)
          const target = targets[subject]
          const met = s?.grade != null && target !== undefined && s.grade <= target
          return (
            <tr key={subject} className="border-t border-line">
              <td className="py-2">
                <SubjectTag subject={subject} plain />
              </td>
              <td className="py-2 text-right text-ink-2">{s?.raw_score ?? '-'}</td>
              <td className="py-2 text-right font-bold">
                {met && (
                  <span className="mr-1 inline-flex align-[-3px] text-ok" title="목표 달성">
                    <CheckIcon className="size-4" />
                  </span>
                )}
                {s?.grade != null ? `${s.grade}등급` : '-'}
              </td>
              <td className="py-2 text-right text-ink-2">{s?.percentile ?? '-'}</td>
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
  useHoldReload(true) // 회차는 버튼으로 골라서, 폼이 열려 있는 동안 자동 새로고침을 미룸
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
    `min-h-11 rounded-full border px-4 text-caption font-medium transition-colors ${
      selected ? 'border-main-btn bg-main-btn text-white' : 'border-line-strong bg-card text-ink'
    }`

  return (
    <div className="rounded-xl border border-outline bg-card p-5">
      <h2 className="text-title">{exam ? '성적 수정' : '성적 입력'}</h2>

      <p className="mt-5 mb-2 text-caption font-medium text-ink-2">회차</p>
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
          className={`${inputClass} mt-2`}
        />
      )}

      <label className={`${labelClass} mt-5`}>
        시험 날짜
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
      </label>

      <table className="mt-5 w-full table-fixed text-body">
        <colgroup>
          <col className="w-[92px]" />
          <col />
          <col />
          <col />
        </colgroup>
        <thead>
          <tr className="text-caption text-ink-2">
            <th className="pb-1.5 text-left font-medium">과목</th>
            <th className="pb-1.5 font-medium">원점수</th>
            <th className="pb-1.5 font-medium">등급</th>
            <th className="pb-1.5 font-medium">백분위</th>
          </tr>
        </thead>
        <tbody>
          {EXAM_SUBJECTS.map((subject) => (
            <tr key={subject}>
              <td className="py-1 pr-1 whitespace-nowrap">
                <SubjectTag subject={subject} plain />
              </td>
              {(['raw', 'grade', 'percentile'] as const).map((field) => (
                <td key={field} className="p-1">
                  <input
                    inputMode="numeric"
                    value={rows[subject][field]}
                    onChange={(e) => setCell(subject, field, e.target.value)}
                    maxLength={field === 'grade' ? 1 : 3}
                    aria-label={`${subject} ${field === 'raw' ? '원점수' : field === 'grade' ? '등급' : '백분위'}`}
                    className={`${inputClass} px-1 text-center tabular-nums`}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-caption text-ink-3">모르는 칸은 비워 두세요. 그래프는 등급으로 그려요.</p>

      {error && (
        <p role="alert" className="mt-3 text-caption text-err">
          {error}
        </p>
      )}

      <div className="mt-5 flex gap-2">
        <button onClick={onCancel} className={`${btnSecondary} flex-1`} disabled={saving}>
          취소
        </button>
        <button onClick={handleSave} disabled={saving} className={`${btnPrimary} flex-[2]`}>
          {saving ? '저장 중…' : '저장'}
        </button>
      </div>
    </div>
  )
}
