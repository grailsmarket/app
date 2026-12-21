import { useQuery } from '@tanstack/react-query'
import {
  fetchTopSales,
  fetchTopOffers,
  fetchTopRegistrations,
  fetchSalesChart,
  fetchOffersChart,
  fetchRegistrationsChart,
} from '@/api/analytics'
import type { AnalyticsListInstanceConfig, AnalyticsChartInstanceConfig } from '@/state/reducers/dashboard/types'

const topLists = {
  'top-sales': fetchTopSales,
  'top-offers': fetchTopOffers,
  'top-registrations': fetchTopRegistrations,
}
const charts = {
  'sales-chart': fetchSalesChart,
  'offers-chart': fetchOffersChart,
  'registrations-chart': fetchRegistrationsChart,
}

// The analytics page has its own global selections. Each dashboard widget only
// requests its own dataset, keyed by its settings so identical widgets can share it.
export const useDashboardTopList = <T extends keyof typeof topLists>(
  config?: Pick<AnalyticsListInstanceConfig, 'period' | 'source' | 'category'> & { type: T }
) => {
  const { type, period, source, category } = config ?? {}
  return useQuery<Awaited<ReturnType<(typeof topLists)[T]>>>({
    queryKey: ['dashboard', type, period, source, category],
    queryFn: () => {
      if (!type || !period || !source) throw new Error('Missing list settings')
      return topLists[type]({ period, source, categories: category ? [category] : null }) as Promise<
        Awaited<ReturnType<(typeof topLists)[T]>>
      >
    },
    enabled: !!config,
    refetchOnWindowFocus: false,
  })
}

export const useDashboardChart = (config?: AnalyticsChartInstanceConfig) => {
  const { type, period, category } = config ?? {}
  return useQuery({
    queryKey: ['dashboard', type, period, category],
    queryFn: async () => {
      if (!type || !period) throw new Error('Missing chart settings')
      return charts[type]({ period, categories: category ? [category] : null })
    },
    enabled: !!config,
    refetchOnWindowFocus: false,
  })
}
