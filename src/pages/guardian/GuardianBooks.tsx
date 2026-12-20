import BookShoppingList from '../../components/BookShoppingList'

/** 보호자 교재 화면: 학생과 같은 목록, 읽기 전용 */
export default function GuardianBooks() {
  return (
    <div className="mx-auto mt-6 max-w-xl">
      <BookShoppingList readOnly />
    </div>
  )
}
