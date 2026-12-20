# 다음에 내가 할 일

단계가 끝날 때마다 이 파일을 새로 고친다. 지난 내용은 git 기록에 남는다.

마지막 수정: 5단계 배포 완료 후

## 지금 상태: 배포 완료 ✅

- 배포 주소: https://suneung-planner-chi.vercel.app
- GitHub: https://github.com/Monkey-D-Sungmo/suneung-planner (`git push` 하면 Vercel이 자동으로 다시 배포)
- 완료: GitHub 업로드, Vercel 배포(환경변수 포함), Supabase URL Configuration 등록, README 배포 주소
- 남은 일
  1. 배포 주소에서 **F 체크리스트** 확인 (학생·보호자)
  2. **A** 보호자 권한 점검 SQL을 아직 안 돌렸다면 실행
  3. F 아래 **실제로 쓰기 전 정리** (테스트 기록 초기화, 임시 분량 수정)
  4. **G** 사용법을 조카에게 보내기
  5. README의 화면 캡처와 '어려웠던 점과 해결 방법' 채우기

아래 A~E는 이미 끝낸 과정의 기록이다 (다시 배포할 때 참고).

---

## A. 실제 Supabase에서 보호자 권한(RLS) 확인 (2분)

1. Supabase 대시보드 → 왼쪽 **SQL Editor** → **New query**
2. `supabase/check_rls_guardian.sql` 내용을 붙여 넣고 **Run**
3. 결과 표 확인
   - **바뀐_행** 칸이 7줄 모두 **0** → 통과 (보호자는 아무것도 못 고침)
   - **읽은_행** 칸은 0보다 큰 숫자 → 보호자가 읽기는 가능
   - 이 SQL은 고쳐 본 뒤 무조건 되돌리므로 데이터는 바뀌지 않는다

---

## B. GitHub에 올리기

### B-0. 먼저 결정: 커밋에 적힌 이메일

지금까지의 커밋에는 git 설정의 **이메일 주소**가 기록되어 있다. 저장소를 공개(Public)로 올리면 누구나 이 이메일을 볼 수 있다.

- 괜찮으면 → B-1로
- 숨기고 싶으면 → 아직 한 번도 올리지 않았으니 지금 바꾸면 된다
  1. GitHub 로그인 → 오른쪽 위 프로필 → **Settings → Emails**
  2. **Keep my email addresses private** 체크 → 아래에 보이는 `숫자+아이디@users.noreply.github.com` 주소 복사
  3. 터미널에서 (프로젝트 폴더 `~/수능준비` 안에서):

```bash
git config user.email "복사한주소@users.noreply.github.com"
```
  - 뜻: 이 프로젝트의 커밋에 쓸 이메일을 GitHub 비공개 주소로 바꾼다

```bash
git rebase --root --exec "git commit --amend --no-edit --reset-author"
```
  - 뜻: 첫 커밋부터 하나씩 다시 저장하면서, 작성자 정보를 방금 바꾼 이메일로 고친다 (내용은 그대로)

```bash
git log --format="%an <%ae>" | sort -u
```
  - 뜻: 커밋 작성자 목록을 중복 없이 보여 준다 → noreply 주소 한 줄만 나오면 성공

### B-1. `.env`가 안 올라가는지 확인

```bash
git check-ignore -v .env
```
- 뜻: `.env`가 무시 목록에 있는지 확인 → `.gitignore:...:.env  .env` 처럼 나오면 OK

```bash
git ls-files | grep env
```
- 뜻: git이 관리하는 파일 중 이름에 env가 있는 것 → **`.env.example` 한 줄만** 나와야 OK

```bash
git log --all --oneline -- .env
```
- 뜻: `.env`가 커밋된 적이 있는지 기록을 찾는다 → **아무것도 안 나와야** OK

### B-2. GitHub에 빈 저장소 만들기 (웹에서)

1. https://github.com 로그인 → 오른쪽 위 **+** → **New repository**
2. Repository name: `suneung-planner` (원하는 이름)
3. **Public** 선택 (포트폴리오용)
4. **Add a README / .gitignore / license 는 모두 체크하지 않기** (이미 있어서 충돌남)
5. **Create repository** → 화면에 나오는 `https://github.com/아이디/suneung-planner.git` 주소 복사

### B-3. 비밀번호 대신 쓸 토큰 만들기

GitHub는 터미널에서 비밀번호를 받지 않는다. 대신 **토큰**을 쓴다.

1. GitHub → 프로필 → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
2. Repository access: **Only select repositories** → `suneung-planner`
3. Permissions → Repository permissions → **Contents: Read and write**
4. **Generate token** → 나온 `github_pat_...` 를 복사 (다시 볼 수 없으니 바로 사용)

### B-4. 올리기 (내 터미널에서 직접)

push는 아이디·토큰을 물어보므로, Claude 대화창의 `!` 말고 **내 터미널 창**에서 친다.

```bash
cd ~/수능준비
```
- 뜻: 프로젝트 폴더로 이동

```bash
git remote add origin https://github.com/아이디/suneung-planner.git
```
- 뜻: 이 폴더의 "올릴 곳(origin)"으로 방금 만든 GitHub 저장소를 등록

```bash
git push -u origin main
```
- 뜻: main 브랜치를 GitHub에 올린다. `-u`는 다음부터 `git push`만 쳐도 같은 곳에 올리게 기억시킴
- Username: GitHub 아이디 / Password: **토큰(`github_pat_...`)** 붙여 넣기 (화면에 안 보여도 정상)

### B-5. 확인

- GitHub 저장소 페이지 새로고침 → 파일 목록과 README가 보이면 성공
- 파일 목록에 **`.env`가 없어야** 한다 (`.env.example`만 있음)

---

## C. Vercel 배포

1. https://vercel.com → **Sign Up → Continue with GitHub** (GitHub 계정으로 가입)
2. 대시보드 → **Add New… → Project**
3. 목록에서 `suneung-planner` 옆 **Import** (안 보이면 *Adjust GitHub App Permissions* 로 저장소 접근 허용)
4. 설정 화면
   - Framework Preset: **Vite** (자동으로 잡힘)
   - Build Command `npm run build`, Output Directory `dist` (기본값 그대로)
   - **Environment Variables** 펼치기 → 아래 두 개 추가. 값은 내 컴퓨터의 `.env` 파일에서 복사

| Key | Value |
|---|---|
| `VITE_SUPABASE_URL` | `.env`의 같은 이름 값 (`https://...supabase.co`) |
| `VITE_SUPABASE_ANON_KEY` | `.env`의 같은 이름 값 |

5. **Deploy** → 1분쯤 뒤 축하 화면 → 주소(`https://suneung-planner-xxxx.vercel.app`) 복사

참고

- 환경변수를 나중에 넣거나 바꿨다면: 프로젝트 → **Deployments** → 맨 위 배포의 **⋯ → Redeploy** (빌드할 때 값이 들어가서 다시 배포해야 반영됨)
- 화면에 "Supabase 연결 정보가 없습니다"가 나오면 → 환경변수 이름 오타 확인 후 Redeploy
- 앞으로는 `git push` 할 때마다 Vercel이 자동으로 다시 배포한다
- 주소 새로고침 시 404가 안 나게 하는 설정(`vercel.json`)은 이미 들어 있다

## D. Supabase에 배포 주소 등록

1. Supabase 대시보드 → **Authentication → URL Configuration**
2. **Site URL**: Vercel 주소 (`https://suneung-planner-xxxx.vercel.app`) → Save
3. **Redirect URLs → Add URL**: `https://suneung-planner-xxxx.vercel.app/**` → Save

(이메일+비밀번호 로그인은 이것 없이도 되지만, 나중에 비밀번호 재설정 메일 같은 링크가 배포 주소로 가게 하려면 필요)

## E. README에 배포 주소 넣기

`README.md` 맨 위 `**배포 주소:**` 줄을 실제 주소로 바꾼 뒤:

```bash
git add README.md
```
- 뜻: 바뀐 README를 커밋 준비 목록에 넣기

```bash
git commit -m "README에 배포 주소 추가"
```
- 뜻: 지금 상태를 메시지와 함께 저장

```bash
git push
```
- 뜻: GitHub에 올리기 → Vercel이 자동으로 다시 배포

(Claude에게 "배포 주소는 ○○야, README에 넣고 커밋해 줘"라고 해도 된다)

---

## F. 배포 주소에서 확인 체크리스트

휴대폰과 PC에서 배포 주소로 접속해서 확인한다. (`?date=` 테스트 날짜는 배포 주소에서는 작동하지 않는 게 정상)

### 학생 계정 (휴대폰 세로)

- [ ] 로그인 → **오늘** 화면으로 바로 이동
- [ ] 비밀번호를 틀리면 "이메일 또는 비밀번호를 확인해 주세요" 표시
- [ ] D-day 숫자, 이번 주 완료율, 오늘 할 일 목록이 보임
- [ ] 할 일 줄을 누르면 초록 체크, 다시 누르면 해제 (전체 체크가 10초 안에 끝나는지)
- [ ] 새로고침해도 체크 상태가 그대로
- [ ] **로드맵**: 지금 단계에 "지금" 표시, 체크한 교재의 진도 막대가 늘어남, 잠긴 교재에 🔒
- [ ] **모의고사**: 성적 입력 → 저장 → 과목별 그래프와 회색 점선(목표) 표시 → 수정·삭제 가능
- [ ] **설정**: 목표 등급 바꾸기, 교재 분량 수정이 저장됨
- [ ] 아무 탭에서나 새로고침해도 404 없이 같은 화면
- [ ] 하단 탭이 화면 아래에 붙어 있고, 글자가 가로로 넘치지 않음
- [ ] 와이파이를 끄고 다른 탭을 누르면 "인터넷 연결을 확인한 뒤 다시 시도해 주세요" + 다시 시도 버튼

### 보호자 계정 (PC, 휴대폰)

- [ ] 로그인 → **주간 요약** 화면으로 바로 이동 (학생 탭은 안 보임)
- [ ] 학생이 방금 체크한 내용이 완료율·공부한 날에 반영됨
- [ ] 최근 모의고사와 등급 추이가 보임
- [ ] `‹ 지난 주` / `다음 주 ›` 로 주를 넘길 수 있음
- [ ] 주소창에 `/student/today` 를 직접 쳐도 주간 요약으로 돌아옴
- [ ] 체크·입력·수정하는 버튼이 어디에도 없음 (A의 SQL로 DB에서도 막힌 것 확인)

### 실제로 쓰기 전 정리

- [ ] 테스트하며 체크한 기록 지우기: SQL Editor에서 `supabase/dev_reset_progress.sql` 실행
- [ ] 테스트로 넣은 모의고사는 앱의 모의고사 화면에서 삭제
- [ ] `*` 표시 교재(임시 분량)를 실제 분량으로 수정 (2027-01-01 전까지)
- [ ] 수능일이 발표되면 설정 → 단계 기간에서 실전 종료일 수정

---

## G. 조카에게 알려 줄 휴대폰 사용법

카톡으로 그대로 보내도 되는 길이로 정리했다.

> **수능 준비 앱 사용법**
>
> **처음 한 번만**
> 1. 이 주소를 열어: https://suneung-planner-chi.vercel.app
> 2. 이메일·비밀번호로 로그인 (한 번 하면 계속 유지돼)
> 3. 홈 화면에 추가하면 앱처럼 쓸 수 있어
>    - 아이폰: Safari 아래 공유 버튼(□↑) → **홈 화면에 추가**
>    - 갤럭시: 크롬/삼성인터넷 메뉴(⋮ 또는 ≡) → **홈 화면에 추가**
>
> **매일**
> 1. 앱 열면 **오늘 할 일**이 나와. 교재별로 오늘 할 분량이야
> 2. 끝낸 건 그 줄을 한 번 톡 → 초록 체크. 잘못 눌렀으면 다시 톡
> 3. 못 한 건 그냥 둬. 내일 맨 위에 **이월**로 다시 나와
> 4. 이월이 3일 넘게 쌓이면 알려 줘. 분량을 같이 줄이자
>
> **가끔**
> - **로드맵** 탭: 지금 어느 단계인지, 책마다 얼마나 했는지. 앞 책을 끝내면 다음 책이 열려 🔒
> - **모의고사** 탭: 시험 보고 나면 **+ 성적 입력** → 과목별 원점수·등급·백분위
> - **설정** 탭: 목표 등급, 로그아웃
>
> 화면에 빨간 오류가 뜨면 인터넷 확인하고 **다시 시도** 눌러 줘. 계속 안 되면 캡처해서 보내 줘!
