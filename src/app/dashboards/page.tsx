import { redirect } from 'next/navigation'
import { communityHref, galleryPage } from '../dashboard/dashboardViews'

export default async function DashboardsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string | string[] }>
}) {
  const { page } = await searchParams
  redirect(communityHref(galleryPage(Array.isArray(page) ? page[0] : page)))
}
