import React from 'react'
import { cn } from '@/utils/tailwind'
import { formatMetric } from '../utils'

export const Metric: React.FC<{ href: string; icon: React.ReactNode; value: number; hoverClass: string }> = ({
  href,
  icon,
  value,
  hoverClass,
}) => (
  <a href={href} target='_blank' rel='noreferrer' className={cn('group text-md flex items-center gap-1', hoverClass)}>
    <span className='flex size-4.5 items-center justify-center'>{icon}</span>
    {value > 0 && <span>{formatMetric(value)}</span>}
  </a>
)
