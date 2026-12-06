interface PaginationProps {
  currentPage: number
  totalPages: number
  onPageChange: (page: number) => void
  onNextPage?: () => void
  onPrevPage?: () => void
}

export function Pagination({
  currentPage,
  totalPages,
  onPageChange,
  onNextPage,
  onPrevPage,
}: PaginationProps) {
  if (totalPages <= 1) {
    return null
  }

  // Calculate sliding window of 5 pages
  const windowSize = 5
  let startPage = Math.max(1, currentPage - Math.floor(windowSize / 2))
  const endPage = Math.min(totalPages, startPage + windowSize - 1)

  if (endPage - startPage + 1 < windowSize) {
    startPage = Math.max(1, endPage - windowSize + 1)
  }

  const pages: number[] = []
  for (let i = startPage; i <= endPage; i++) {
    pages.push(i)
  }

  const handlePrevClick = () => {
    if (onPrevPage) {
      onPrevPage()
    } else {
      onPageChange(currentPage - 1)
    }
  }

  const handleNextClick = () => {
    if (onNextPage) {
      onNextPage()
    } else {
      onPageChange(currentPage + 1)
    }
  }

  return (
    <div
      className="pagination"
      id="paginationContainer"
      style={{ justifyContent: 'center', marginTop: 'var(--space-10)' }}
    >
      <div className="pagination-btns">
        <button
          type="button"
          onClick={handlePrevClick}
          disabled={currentPage === 1}
          aria-label="Page précédente"
        >
          ←
        </button>

        {pages.map((p) => (
          <button
            key={p}
            type="button"
            className={p === currentPage ? 'active' : ''}
            onClick={() => onPageChange(p)}
          >
            {p}
          </button>
        ))}

        <button
          type="button"
          onClick={handleNextClick}
          disabled={currentPage === totalPages}
          aria-label="Page suivante"
        >
          →
        </button>
      </div>
    </div>
  )
}
