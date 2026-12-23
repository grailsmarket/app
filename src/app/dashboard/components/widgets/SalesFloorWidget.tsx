'use client'

import { useQuery } from '@tanstack/react-query'
import { fetchSalesFloor } from '@/api/analytics'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { updateComponentConfig } from '@/state/reducers/dashboard'
import { selectDashboardComponent } from '@/state/reducers/dashboard/selectors'
import ChartControls from './ChartControls'
import SalesFloorChart from './SalesFloorChart'

export default function SalesFloorWidget({ instanceId }: { instanceId: string }) {
  const dispatch = useAppDispatch()
  const component = useAppSelector((state) => selectDashboardComponent(state, instanceId))
  const config = component?.type === 'sales-floor-chart' ? component : undefined
  const { category, period } = config ?? {}
  const { data, isError, refetch, isFetching, dataUpdatedAt } = useQuery({
    queryKey: ['dashboard', 'sales-floor-chart', category, period],
    enabled: !!category && !!period,
    queryFn: ({ signal }) => {
      if (!category || !period) throw new Error('Missing category or timeframe')
      return fetchSalesFloor(category, period, signal)
    },
    staleTime: 60_000,
    retry: 1,
    refetchOnWindowFocus: false,
  })
  if (!config) return null
  return (
    <div className='flex h-full flex-col'>
      <ChartControls
        category={config.category}
        period={config.period}
        onChange={(patch) => dispatch(updateComponentConfig({ id: instanceId, patch }))}
      />
      <div className='text-neutral flex min-h-0 flex-1 items-center justify-center p-3 text-center text-sm'>
        {!category ? (
          <p>Select a category to see sales and floor prices.</p>
        ) : isError ? (
          <div role='alert'>
            Could not load sales and floor prices.{' '}
            <button className='text-primary cursor-pointer underline' disabled={isFetching} onClick={() => refetch()}>
              Retry
            </button>
          </div>
        ) : !data ? (
          <p role='status'>Loading sales and floor prices…</p>
        ) : (
          <SalesFloorChart key={dataUpdatedAt} data={data} asOf={dataUpdatedAt} />
        )}
      </div>
    </div>
  )
}
