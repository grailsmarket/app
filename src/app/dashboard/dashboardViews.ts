export const galleryPage = (value: string | null | undefined) => {
  const page = Number(value)
  return Number.isInteger(page) && page > 0 && page <= 100_000 ? page : 1
}

export const communityHref = (page = 1) =>
  page === 1 ? '/dashboard?view=community' : `/dashboard?view=community&page=${page}`
