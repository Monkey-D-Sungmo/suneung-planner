import BookShoppingList from '../../components/BookShoppingList'

/** 교재 탭: 사야 할 책 목록, '샀음' 체크 */
export default function Books() {
  return (
    <section className="flex flex-col gap-4">
      <h1 className="text-xl font-bold">교재</h1>
      <BookShoppingList />
    </section>
  )
}
