interface CategoryNavProps {
  categories: string[]
  selectedCategory: string
  onSelectCategory: (category: string) => void
}

export function CategoryNav({
  categories,
  selectedCategory,
  onSelectCategory,
}: CategoryNavProps) {
  return (
    <nav className="pub-nav">
      <div className="container" id="navCategories">
        <a
          href="#"
          className={selectedCategory === '' ? 'active' : ''}
          onClick={(e) => {
            e.preventDefault()
            onSelectCategory('')
          }}
          style={
            selectedCategory === ''
              ? { color: 'var(--secondary)', fontWeight: 'bold' }
              : undefined
          }
        >
          Toutes les catégories
        </a>

        {categories.map((cat) => {
          const isSelected = selectedCategory.toLowerCase() === cat.toLowerCase()
          return (
            <a
              key={cat}
              href="#"
              className={isSelected ? 'active' : ''}
              onClick={(e) => {
                e.preventDefault()
                onSelectCategory(cat)
              }}
              style={
                isSelected
                  ? { color: 'var(--secondary)', fontWeight: 'bold' }
                  : undefined
              }
            >
              {cat}
            </a>
          )
        })}
      </div>
    </nav>
  )
}
