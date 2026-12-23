import { PERIOD_OPTIONS } from '@/constants/analytics'
import type { AnalyticsPeriod } from '@/types/analytics'
import WidgetCategories from './WidgetCategories'
import { ShortArrow } from 'ethereum-identity-kit'

type ChartControlsProps = {
  category: string | null
  period: AnalyticsPeriod
  allowAll?: boolean
  onChange: (patch: { category: string | null } | { period: AnalyticsPeriod }) => void
}

export default function ChartControls({ category, period, allowAll = false, onChange }: ChartControlsProps) {
  return (
    <div className='border-tertiary flex items-center border-b'>
      <WidgetCategories
        allowAll={allowAll}
        className='flex-1 border-b-0'
        selected={category ? [category] : []}
        onChange={([category = null]) => onChange({ category })}
      />
      <div className='border-tertiary hover:bg-secondary relative min-w-26 shrink-0 border-l'>
        <select
          aria-label='Timeframe'
          value={period}
          onChange={(e) => onChange({ period: e.target.value as AnalyticsPeriod })}
          className='h-10 cursor-pointer appearance-none bg-transparent pr-8 pl-3 text-lg'
        >
          {!PERIOD_OPTIONS.some((option) => option.value === period) && <option value={period}>{period}</option>}
          {PERIOD_OPTIONS.map(({ value, label }) => (
            <option className='bg-background' key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
        <ShortArrow className='pointer-events-none absolute top-3.5 right-3 h-3 w-3 rotate-180' />
      </div>
    </div>
  )
}
