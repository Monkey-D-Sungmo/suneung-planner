# 수능 준비 관리 웹앱

> 모의고사 8등급에서 시작하는 예비 고3이 2028학년도 수능까지 **무엇을, 언제, 얼마나** 공부할지 매일 알려 주는 웹앱

**배포 주소:** https://suneung-planner-chi.vercel.app

<!-- 대표 화면 캡처: docs/screenshots/today.png 를 넣고 아래 줄의 주석을 풀기 -->
<!-- ![오늘 할 일 화면](docs/screenshots/today.png) -->

## 만든 이유

조카가 모의고사 8등급에서 시작해 예비 고3이 되었습니다. 목표는 수능 국어·수학·탐구 평균 5등급, 영어 4등급으로 정시 부산 4년제에 합격하는 것입니다.

교재는 많은데 "오늘 무엇을 몇 강 해야 하는지"를 매번 정하는 게 가장 큰 벽이었습니다. 그래서 다음을 목표로 직접 만들었습니다.

- 1년 계획을 **하루 분량**으로 자동으로 쪼갠다
- 못 한 날이 있어도 계획이 무너지지 않게 **다음 날로 이월**한다
- 보호자는 잔소리 대신 **주 1회 요약**만 본다

기획 → 설계 → 구현 → 배포를 혼자 끝낸 포트폴리오 프로젝트이며, 실제 사용자(조카) 한 명이 매일 씁니다.

## 사용자와 대표 사용 흐름

| 사용자 | 기기 | 하는 일 |
|---|---|---|
| 학생 (조카) | 휴대폰 | 매일 오늘 할 일 확인·체크, 모의고사 점수 입력 |
| 보호자 | PC, 휴대폰 | 주 1회 완료율·점수 추이 확인 (**읽기 전용**) |

**학생의 하루**

1. 휴대폰 홈 화면의 앱 아이콘을 누른다 → 바로 **오늘** 화면 (D-day, 이번 주 완료율, 오늘 할 일)
2. 공부할 때 **시작**, 끝나면 **완료**를 누른다 → 체크 + 공부 시간 기록. 한 번에 한 과목만 할 수 있고, 완료할 때 오늘 배운 것을 한 줄 적는다. 시작을 깜빡했으면 하루 한 번 실제 시각을 직접 적는다
3. 못 한 일은 다음 날 맨 위에 **이월** 표시와 함께 다시 나온다. 3일 이상 쌓이면 분량을 줄이자는 안내가 뜬다
4. 모의고사를 본 날에는 **모의고사** 탭에서 과목별 원점수·등급·백분위를 입력한다

**보호자의 일주일**

1. 주말에 PC나 휴대폰으로 로그인 → **주간 요약** 화면
2. 이번 주 완료율, 공부한 날 수, 잘한 점, 최근 모의고사 등급 추이를 확인한다
3. 지난 주와 비교하려면 `‹ 지난 주` 버튼으로 넘긴다. 데이터를 고칠 수는 없다

## 주요 기능

| 기능 | 설명 | 화면 |
|---|---|---|
| 로그인 | 학생·보호자 계정, 역할에 따라 다른 화면으로 이동 | <!-- ![로그인](docs/screenshots/login.png) --> (캡처 자리) |
| 오늘 할 일 | 교재별 그날 분량 자동 생성, 버튼으로 완료 체크, 못 한 일은 다음 날로 이월 | <!-- ![오늘](docs/screenshots/today.png) --> (캡처 자리) |
| 단계별 로드맵 | 기초 → 개념 → 기출 → 실전 4단계, 현재 단계와 목표 표시 | <!-- ![로드맵](docs/screenshots/roadmap.png) --> (캡처 자리) |
| 교재 진도 | 교재별 진도 막대. 같은 과목은 앞 책을 끝내야 다음 책이 열림 | (로드맵 화면 안) |
| 모의고사 기록 | 회차별 과목 원점수·등급·백분위 입력, 목표 등급선과 함께 과목별 추이 그래프 | <!-- ![모의고사](docs/screenshots/exams.png) --> (캡처 자리) |
| 주간 요약 (보호자) | 완료율, 공부한 날 수, 이번 주 잘한 점, 최근 모의고사 | <!-- ![주간 요약](docs/screenshots/weekly.png) --> (캡처 자리) |
| 설정 | 단계 기간(수능일), 목표 등급, 교재 추가·수정·삭제 | <!-- ![설정](docs/screenshots/settings.png) --> (캡처 자리) |
| 공부 시간 | 할 일마다 시작·잠깐 멈춤·완료. DB 서버 시각으로 저장해 앱을 꺼도 이어짐. 2시간 넘게 켜 두면 확인 | 학생, 보호자(합계·과목별·시각 읽기) |
| 한 번에 한 과목 | 하는 동안 다른 과목 잠금, 최소 시간을 채워야 완료, 과목별 한 줄 기록. 규칙은 화면과 DB 양쪽에서 지킴 | 학생, 보호자(한 줄·직접 입력 구분 읽기) |
| 이번 주 복습 | 일요일마다 월~토에 공부한 범위를 과목별로 모아 보여 주고 한 번에 체크. 누르기만 하는 1분 '돌아보기'(과목별 기분·이유, 집중, 양, 다음 주 다짐) | 학생, 보호자(읽기) |
| 독서 | 하루 분량 없이 마감날만 정해 읽은 쪽·한 문장 소감을 기록, 다 읽은 책 목록 | 학생, 보호자(읽기) |

> 캡처 넣는 법: 휴대폰(또는 PC 브라우저의 휴대폰 보기)으로 화면을 찍어 `docs/screenshots/` 폴더에 위 이름으로 저장하고, 표 안의 `<!-- -->` 를 지우면 그림이 보입니다.

### 하루 분량은 이렇게 정해진다

- **하루 분량** = (교재의 남은 분량 − 이미 이월된 분량) ÷ 그 책의 목표 끝나는 날까지 남은 날 수 (강의 교재는 올림해서 하루 최소 1강, 나머지는 고르게 나눔)
- 매일 처음 앱을 열 때 DB 함수 `generate_daily_tasks(날짜)` 가 이월과 새 할 일 만들기를 한 번에 처리한다 (여러 번 불러도 중복 없음)
- 교재가 열렸는지(잠금)는 뷰 `book_status` 한 곳에서 계산해서, 로드맵 화면과 할 일 생성이 같은 규칙을 쓴다
- 교재와 단계는 코드에 넣지 않고 DB에 두어, 책이 바뀌면 설정 화면에서 고친다

## 기술 스택과 선택 이유

| 기술 | 선택 이유 |
|---|---|
| **React + TypeScript** | 화면을 컴포넌트로 나눠 만들기 좋고, 타입으로 DB 데이터 모양을 미리 정해 실수를 줄임 |
| **Vite** | 설정이 거의 없고 개발 서버가 빠름 |
| **Tailwind CSS** | 휴대폰 세로 화면을 빠르게 맞추고, 따로 CSS 파일을 관리하지 않아도 됨 |
| **Supabase** (Auth · Postgres · RLS) | 서버를 따로 만들지 않고 로그인과 DB를 바로 씀. **RLS(행 단위 보안)** 로 "보호자는 읽기만" 규칙을 DB에서 강제 |
| **Recharts** | React 안에서 등급 추이 그래프를 그리기 쉬움 (무거워서 모의고사 화면만 따로 불러옴) |
| **Vercel** | GitHub에 올리면 자동 배포, 무료 |

**보안 설계**

- 모든 공부 테이블에 `student_id` 가 있고 기본값은 로그인한 사람 id
- 학생: 자기 데이터 읽기·쓰기 / 보호자: 연결된 학생 데이터 **읽기만** / 그 외: 아무것도 못 봄
- 판단은 `private.readable_student_id()`, `private.writable_student_id()` 함수 한 곳에서
- Supabase 키는 `.env` 에만 두고 git에 올리지 않음
- 점검용 SQL: `supabase/check_rls_guardian.sql` (보호자로 모든 테이블을 고쳐 보고 되돌림 → 바뀐 행 0 확인)

## 테이블 관계

```mermaid
erDiagram
    users ||--o| users : "보호자 → 연결된 학생"
    users ||--o{ phases : "학생의 단계"
    users ||--o{ target_grades : "과목별 목표 등급"
    phases ||--o{ books : "단계에 속한 교재"
    books ||--o{ daily_tasks : "교재의 하루 할 일"
    books ||--o{ study_sessions : "교재의 공부 시간"
    daily_tasks |o--o{ study_sessions : "할 일의 공부 구간"
    daily_tasks ||--o| study_notes : "완료할 때 한 줄"
    users ||--o| study_state : "지금 잠긴 할 일"
    users ||--o{ weekly_reflections : "일요일 돌아보기"
    users ||--o{ mock_exams : "학생의 모의고사"
    mock_exams ||--o{ exam_scores : "과목별 점수"

    users {
        uuid id PK "auth.users id"
        text name
        text role "student / guardian"
        uuid student_id FK "보호자만"
    }
    phases {
        bigint id PK
        text name
        date start_date
        date end_date "마지막 단계 = 수능일"
        text goal
        int sort_order
    }
    books {
        bigint id PK
        bigint phase_id FK
        text subject
        text title
        int total
        text unit "강 / 단원 / 쪽 / Day"
        int completed
        int sort_order "과목 안 잠금 순서"
        bool optional
    }
    daily_tasks {
        bigint id PK
        date task_date
        bigint book_id FK
        int amount
        bool done
        bool carried_over
        date planned_date "처음 계획일"
    }
    study_sessions {
        bigint id PK
        bigint task_id FK "이월되면 비움"
        bigint book_id FK
        date study_date "공부한 날"
        timestamptz started_at
        timestamptz ended_at "진행 중이면 비움"
        bool edited "끝난 시간 고침"
        bool manual "직접 입력"
        bool unconfirmed "확인 안 된 시간"
    }
    study_notes {
        bigint task_id PK
        text note
    }
    study_state {
        uuid student_id PK
        bigint task_id FK "지금 하는 할 일"
        date manual_on "직접 입력을 쓴 날"
    }
    weekly_reflections {
        date week_start PK "그 주 월요일"
        jsonb subjects "과목별 기분·이유"
        text_array focus
        text amount
        text pledge "다음 주 다짐"
        text pledge_kept "지난주 다짐"
        text note
    }
    mock_exams {
        bigint id PK
        text name
        date exam_date
    }
    exam_scores {
        bigint id PK
        bigint mock_exam_id FK
        text subject
        int raw_score
        int grade
        int percentile
    }
    target_grades {
        bigint id PK
        text subject
        int grade
    }
```

(모든 테이블에 RLS용 `student_id` 가 있지만 그림에서는 생략)

## 폴더 구조

```
src/
  pages/student/   학생 화면 (오늘, 로드맵, 모의고사, 설정)
  pages/guardian/  보호자 화면 (주간 요약)
  lib/             Supabase 연결, 데이터 불러오기(data.ts), 날짜 계산, 주간 요약 계산
  auth/            로그인 상태
  components/      공통 화면 조각, 등급 추이 그래프
supabase/
  migrations/      테이블·RLS·DB 함수 (번호 순서로 실행)
  seed_*.sql       시작 데이터 (계정 연결, 단계 4개, 교재 25권)
```

## 직접 실행해 보기

```bash
npm install                 # 필요한 패키지 설치
cp .env.example .env        # .env 만들고 Supabase URL·anon key 넣기
npm run dev                 # 개발 서버 실행 → http://localhost:5173
```

Supabase SQL Editor에서 실행 순서: `001_users` → `002_study_tables` → `seed_users` → `seed_study` → `003` 부터 `019` 까지 번호 순서대로

## 어려웠던 점과 해결 방법

<!-- 직접 채우기: 문제 → 원인 → 해결 → 배운 점 순서로 쓰면 읽기 좋습니다 -->

### 1. (제목)

- **문제:**
- **원인:**
- **해결:**
- **배운 점:**

### 2. (제목)

- **문제:**
- **원인:**
- **해결:**
- **배운 점:**

### 3. (제목)

- **문제:**
- **원인:**
- **해결:**
- **배운 점:**

## 만들지 않은 것 (범위 결정)

MVP에 집중하려고 응원 메모, 원서 전략, 학원·인강 일정, 알림은 다음 버전으로 미뤘고, 합격 가능성 예측·인강 재생·여러 학생 지원은 범위에서 뺐습니다.
