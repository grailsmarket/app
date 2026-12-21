import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import DashboardGallery, { GalleryLoading } from './components/DashboardGallery'

export const metadata: Metadata = {
  title: 'Community Dashboards',
  description: 'Explore public ENS dashboards shared by the Grails community and copy a layout to your account.',
  openGraph: {
    title: 'Community Dashboards | Grails',
    description: 'Explore public ENS dashboards shared by the Grails community.',
    siteName: 'Grails',
    url: 'https://grails.app/dashboards',
  },
}

const DashboardsPage = () => (
  <main className='min-h-screen w-full'>
    <div className='border-tertiary px-md py-md @[40rem]/app:px-lg flex min-h-14 flex-wrap items-center justify-between gap-2 border-b-2'>
      <h1 className='text-2xl font-bold'>Community Dashboards</h1>
      <Link href='/dashboard' className='text-primary text-lg font-semibold hover:underline'>
        My Dashboards
      </Link>
    </div>
    <Suspense fallback={<GalleryLoading />}>
      <DashboardGallery />
    </Suspense>
  </main>
)

export default DashboardsPage
