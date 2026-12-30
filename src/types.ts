export type Role = 'student' | 'guardian'

/** public.users 테이블 한 행 */
export type Profile = {
  id: string
  name: string
  role: Role
  student_id: string | null
}

export type Subject = '국어' | '수학' | '영어' | '한국사' | '통합사회' | '통합과학' | '종합'
/** 모의고사 점수를 입력하는 과목 ('종합' 제외) */
export type ExamSubject = Exclude<Subject, '종합'>
export type BookUnit = '강' | '쪽' | 'Day' | '단원'

/** 날짜는 'YYYY-MM-DD' 문자열 */
export type DateString = string

/** phases: 학습 단계. 4단계의 end_date 가 수능일 */
export type Phase = {
  id: number
  student_id: string
  name: string
  start_date: DateString
  end_date: DateString
  goal: string
  sort_order: number
}

/** 진도표 한 줄 = 하루. 번호는 책에 적힌 번호 (OT 는 세지 않음) */
export type PlanDay = { from: number; to: number; extra?: string }

/** books: 교재. 같은 과목 안에서는 sort_order 순서대로 열림 */
export type Book = {
  id: number
  student_id: string
  phase_id: number
  subject: Subject
  title: string
  total: number
  unit: BookUnit
  completed: number
  sort_order: number
  optional: boolean
  /** 정가(원), 모르면 null */
  price: number | null
  /** 샀는지 여부 */
  purchased: boolean
  /** 교재 탭에서 '시작하기'를 눌렀는지 (시작한 책만 오늘 할 일이 만들어짐) */
  started: boolean
  /** 출간 상태 메모 (예: '2027년 1월 말 출간 예정'), null 이면 판매 중 */
  release_note: string | null
  /** '시작하기'를 누른 날 */
  started_on: DateString | null
  /** 직접 정한 목표 끝나는 날 (있으면 자동 계산보다 우선) */
  target_date: DateString | null
  /** 시작일부터 며칠 안에 끝낼지 (target_date 가 없을 때) */
  target_days: number | null
  /** OT 있음: 첫날은 오리엔테이션만, 다음 날부터 1강 (total 에 OT 포함) */
  has_ot: boolean
  /** 진도표 (있으면 자동으로 나누지 않고 이대로) */
  plan: PlanDay[] | null
  /** 오늘 화면에 말풍선으로 보이는 짧은 메모 */
  memo: string | null
  /** 일찍 시작 가능: 단계가 되기 전이라도 시작하면 바로 할 일이 나옴 */
  early_start: boolean
  /** 같은 과목 다른 책을 막지 않음 (예: 단어장) */
  no_block: boolean
  /** 앞 책을 꼭 끝내야 시작할 수 있음 (예: 2회독) */
  needs_prev: boolean
  /** 시작 예정일. 있으면 산 필수 책은 저절로 시작: 앞 책(needs_prev)이 있으면 끝낸 다음 날, 없으면 이날부터 */
  start_date: DateString | null
  /** '듣기' = 영어듣기 책 (이름에서 저절로 정해짐). 같은 과목이라도 나머지 책과 서로 막지 않음 */
  track: '듣기' | null
}

/** daily_tasks: 하루 할 일 */
export type DailyTask = {
  id: number
  student_id: string
  task_date: DateString
  book_id: number
  amount: number
  done: boolean
  carried_over: boolean
  /** 처음 계획된 날짜. 이월돼도 그대로라서 며칠째 이월인지 알 수 있음 */
  planned_date: DateString
  /** 할 일의 번호 목록 (책의 처음부터 센 순서. OT 있는 책은 1 = OT, 2 = 1강) */
  units: number[]
  /** 덧붙는 말 (예: 'Ⅰ단원 총정리') */
  extra: string | null
}

/** 교재 + 잠금 여부 (book_status 뷰) */
export type BookStatus = Book & { unlocked: boolean }

/** 할 일 + 교재 정보 (화면에 책 이름을 보여 줄 때) */
export type DailyTaskWithBook = DailyTask & {
  book: Pick<Book, 'id' | 'title' | 'subject' | 'unit' | 'sort_order' | 'memo' | 'has_ot' | 'track'>
}

/** study_sessions: 공부한 한 구간 (시작 ~ 멈춤 또는 완료). 시각은 DB 서버 시각 */
export type StudySession = {
  id: number
  /** 그날 못 끝내서 이월됐거나 시작을 취소한 할 일이면 null */
  task_id: number | null
  book_id: number
  /** 공부한 날 (이월돼도 그대로) */
  study_date: DateString
  units: number[]
  extra: string | null
  started_at: string
  /** null = 지금 진행 중 */
  ended_at: string | null
  /** '응, 공부 중'을 마지막으로 누른 시각 */
  confirmed_at: string | null
  /** 끝난 시간을 고쳤음 */
  edited: boolean
  /** '시작을 깜빡했어요'로 직접 적은 시간 */
  manual: boolean
  /** 2시간 넘게 켜 둔 채 확인을 못 함 → 30분 계산에 안 들어감 */
  unconfirmed: boolean
  book: Pick<Book, 'title' | 'subject' | 'unit' | 'has_ot'>
}

/** weekly_reflections: 일요일 '돌아보기'. 고른 답은 코드로 저장 (글자는 src/lib/reflection.ts) */
export type WeeklyReflection = {
  subjects: Partial<Record<Subject, { mood: string; reasons: string[] }>>
  /** 국어 인강, 문제 먼저 풀고 들었는지 */
  lecture_first: string | null
  focus: string[]
  amount: string | null
  /** 다음 주 다짐 */
  pledge: string | null
  /** 지난주 다짐을 지켰는지 */
  pledge_kept: string | null
  note: string | null
}

/** 토·일 복습의 과목 칸 (DB review_checks.item 과 같은 목록) */
export type ReviewItemKey = '영어 단어' | '영어 독해' | '영어듣기' | Exclude<Subject, '영어'>

/** review_checks: 토·일 복습에서 체크한 과목. 단어는 wrong 만, 나머지는 solved·correct */
export type ReviewCheck = {
  item: ReviewItemKey
  solved: number | null
  correct: number | null
  wrong: number | null
  /** 체크한 날 (아침 6시 기준) */
  checked_on: DateString
  /** 처음 체크한 시각 */
  checked_at: string
}

/** mock_exams: 모의고사 회차 */
export type MockExam = {
  id: number
  student_id: string
  name: string
  exam_date: DateString
}

/** exam_scores: 과목별 점수 (입력 안 한 칸은 null) */
export type ExamScore = {
  id: number
  student_id: string
  mock_exam_id: number
  subject: ExamSubject
  raw_score: number | null
  grade: number | null
  percentile: number | null
}

/** 회차 + 그 회차의 과목별 점수 */
export type MockExamWithScores = MockExam & { scores: ExamScore[] }

/** target_grades: 과목별 목표 등급 (행이 없으면 목표 없음) */
export type TargetGrade = {
  id: number
  student_id: string
  subject: ExamSubject
  grade: number
}

/** 모의고사 저장할 때 넘기는 값 (빈 칸은 null) */
export type ScoreInput = {
  subject: ExamSubject
  raw_score: number | null
  grade: number | null
  percentile: number | null
}

export type MockExamInput = {
  id?: number
  name: string
  exam_date: DateString
  scores: ScoreInput[]
}

/** 교재 추가·수정할 때 넘기는 값 */
export type BookInput = Pick<
  Book,
  | 'phase_id'
  | 'subject'
  | 'title'
  | 'total'
  | 'unit'
  | 'optional'
  | 'early_start'
  | 'no_block'
  | 'price'
  | 'release_note'
  | 'start_date'
  | 'target_date'
  | 'has_ot'
  | 'memo'
  | 'plan'
>

/** reading_logs: 독서 기록 (여기까지 읽음 + 한 문장 소감) */
export type ReadingLog = {
  id: number
  book_id: number
  log_date: DateString
  page: number
  note: string | null
}

/** reading_books: 독서 책 (공부 교재 books 와 따로). logs 는 최근 것부터 */
export type ReadingBook = {
  id: number
  title: string
  author: string
  /** 전체 쪽수. 모르면 null (시작할 때 입력) */
  total_pages: number | null
  /** 시작한 날 (앞 책을 끝내면 저절로, 또는 '시작하기'), null 이면 시작 전 */
  started_on: DateString | null
  due_date: DateString | null
  /** 다 읽은 날, null 이면 아직 */
  finished_on: DateString | null
  /** 전체 소감 (024 부터 한 줄에 한 문장씩 세 줄) */
  review: string | null
  /** 읽을 순서. 학생이 넣은 책은 null (맨 아래) */
  sort_order: number | null
  /** 시작 예정일. 보호자의 '사야 하는 날' 계산용 */
  start_date: DateString | null
  /** 샀음. 보호자만 바꿈, 안 산 책은 시작되지 않음 */
  purchased: boolean
  logs: ReadingLog[]
}

export type ReadingBookInput = Omit<ReadingBook, 'id' | 'logs' | 'sort_order' | 'start_date' | 'purchased'>
