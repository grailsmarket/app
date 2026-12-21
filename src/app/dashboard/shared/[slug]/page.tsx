import type { Metadata } from 'next'
import SharedDashboard from './SharedDashboard'

export const metadata: Metadata = {
  title: 'Community dashboard',
  description: 'View a published Grails dashboard or save your own copy.',
}

export default async function SharedDashboardPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  return <SharedDashboard key={slug} slug={slug} />
}
