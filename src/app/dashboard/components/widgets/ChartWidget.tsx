'use client'

import React from 'react'
import { useAppDispatch, useAppSelector } from '@/state/hooks'
import { updateComponentConfig } from '@/state/reducers/dashboard'
import { selectAnalyticsChartConfig } from '@/state/reducers/dashboard/selectors'
import { useDashboardChart } from '../../hooks/useDashboardAnalytics'
import AnalyticsChart from '@/app/analytics/components/AnalyticsChart'
import ChartControls from './ChartControls'

const CHART_TYPE_LABELS: Record<string, string> = {
  'sales-chart': 'Sales',
  'offers-chart': 'Offers',
  'registrations-chart': 'Registrations',
}

interface ChartWidgetProps {
  instanceId: string
}

const ChartWidget: React.FC<ChartWidgetProps> = ({ instanceId }) => {
  const dispatch = useAppDispatch()
  const config = useAppSelector((state) => selectAnalyticsChartConfig(state, instanceId))
  const { data, isLoading, isError } = useDashboardChart(config)

  if (!config) return null

  const chartData = data?.data?.points
  const title = CHART_TYPE_LABELS[config.type] ?? 'Chart'
  return (
    <div className='flex h-full flex-col'>
      <ChartControls
        category={config.category}
        period={config.period}
        allowAll
        onChange={(patch) => dispatch(updateComponentConfig({ id: instanceId, patch }))}
      />

      {/* Chart */}
      <div className='min-h-0 flex-1 overflow-y-auto p-2'>
        {isError ? (
          <div className='text-neutral flex h-full items-center justify-center text-sm'>Could not load chart.</div>
        ) : (
          <AnalyticsChart title={title} hideTitle data={chartData} source='all' isLoading={isLoading} />
        )}
      </div>
    </div>
  )
}

export default ChartWidget
