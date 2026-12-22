import { useEffect, useMemo, useRef, useState } from 'react'
import { curveStepAfter, extent, format, line, quadtree, scaleLinear, scaleTime, timeFormat } from 'd3'
import type { SalesFloorData } from '@/types/analytics'

type Point = { time: number; price: number; name?: string }

const dateLabel = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})
const priceLabel = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 6 })

export default function SalesFloorChart({ data, asOf }: { data: SalesFloorData; asOf: number }) {
  const container = useRef<HTMLDivElement>(null)
  const [{ width, height }, setSize] = useState({ width: 0, height: 0 })
  const [selected, setSelected] = useState<number | null>(null)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height })
    )
    if (container.current) observer.observe(container.current)
    return () => observer.disconnect()
  }, [])

  const plot = useMemo(() => {
    const point = ({ date, price_wei }: SalesFloorData['floor'][number]) => ({
      time: Date.parse(date),
      // A missing snapshot breaks the path. It is never a zero-price listing.
      price: price_wei === null ? NaN : Number(price_wei) / 1e18,
    })
    const valid = (p: Point) => Number.isFinite(p.price) && Number.isFinite(p.time)
    const byTime = (a: Point, b: Point) => a.time - b.time
    const sales = data.sales
      .map((s) => ({ ...point(s), name: s.name }))
      .filter(valid)
      .sort(byTime)
    const floor = data.floor.map(point).sort(byTime)
    const points: Point[] = [...sales, ...floor.filter(valid)].sort(byTime)
    if (!points.length) return null
    const days = { '1d': 1, '7d': 7, '30d': 30 }[data.period]
    const end = Math.max(asOf, points[points.length - 1].time)
    const start = Math.min(end - days * 86400000, points[0].time)
    const x = scaleTime([start, end], [58, width - 22])
    // Short month views can otherwise get just one tick on the first of the month.
    const steps = Math.max(2, Math.floor((width - 80) / 75))
    const ticks = x.ticks(steps)
    const dates = ticks.length >= 3 ? ticks : [new Date(start), new Date((start + end) / 2), new Date(end)]
    const [min = 0, max = 0] = extent(points, (p) => p.price)
    const pad = (max - min || max || 1) * 0.08
    const tickCount = Math.max(2, Math.floor(height / 55))
    const y = scaleLinear([Math.max(0, min - pad), max + pad], [height - 30, 14]).nice(tickCount)
    const path = line<Point>()
      .defined(valid)
      .x((p) => x(p.time))
      .y((p) => y(p.price))
      .curve(curveStepAfter)(floor)
    const isolated = floor.filter(
      (p, i) => valid(p) && !Number.isFinite(floor[i - 1]?.price) && !Number.isFinite(floor[i + 1]?.price)
    )
    // Keep pointer movement independent of the number of sales on the chart.
    const lookup = quadtree(
      points.map((p, index) => ({ x: x(p.time), y: y(p.price), index })),
      (p) => p.x,
      (p) => p.y
    )
    const dots = sales.map((p, i) => (
      <a
        key={i}
        href={`/${encodeURIComponent(p.name)}`}
        tabIndex={-1}
        aria-label={`${p.name}, ${priceLabel.format(p.price)} ETH`}
      >
        <circle
          cx={x(p.time)}
          cy={y(p.price)}
          r={3.5}
          className='fill-background stroke-sky-400 hover:fill-sky-400'
          strokeWidth={1.6}
        />
      </a>
    ))
    return {
      lookup,
      dots,
      points,
      sales,
      dates,
      hasFloor: points.length > sales.length,
      x,
      y,
      path,
      isolated,
      tickCount,
    }
  }, [data, asOf, width, height])

  const current = selected === null ? undefined : plot?.points[selected]
  const dateTick = timeFormat(data.period === '1d' ? '%H:%M' : '%b %d')
  return (
    <div className='flex h-full w-full flex-col gap-1'>
      {plot && (
        <div className='flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs'>
          <span className='flex items-center gap-1.5'>
            <span className='h-2 w-2 rounded-full border-2 border-sky-400' />
            {plot.sales.length ? `${plot.sales.length} sale${plot.sales.length === 1 ? '' : 's'}` : 'No sales'}
          </span>
          <span className='flex items-center gap-1.5'>
            <span className='w-4 border-t-2 border-teal-400' />
            {plot.hasFloor ? 'Floor' : 'Floor history unavailable'}
          </span>
          <span className='ml-auto'>ETH</span>
        </div>
      )}
      <div ref={container} className='relative flex min-h-0 flex-1 items-center justify-center'>
        {!plot ? (
          <p>No sales or floor prices for this period.</p>
        ) : (
          width > 0 &&
          height > 0 && (
            <>
              <svg
                width={width}
                height={height}
                tabIndex={0}
                role='group'
                aria-label='Sale prices and floor in ETH. Use left and right arrows to inspect prices and Enter to open a sale.'
                onFocus={() => setSelected((i) => i ?? 0)}
                onBlur={() => setSelected(null)}
                onKeyDown={(event) => {
                  if (event.key === 'Escape') setSelected(null)
                  if (event.key === 'Enter' && current?.name) {
                    window.location.assign('/' + encodeURIComponent(current.name))
                  }
                  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return
                  event.preventDefault()
                  setSelected((i) =>
                    Math.max(0, Math.min(plot.points.length - 1, (i ?? 0) + (event.key === 'ArrowRight' ? 1 : -1)))
                  )
                }}
                onPointerLeave={() => setSelected(null)}
                onPointerMove={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect()
                  const x = event.clientX - rect.left
                  const y = event.clientY - rect.top
                  setSelected(plot.lookup.find(x, y, 24)?.index ?? null)
                }}
              >
                {plot.y.ticks(plot.tickCount).map((t) => (
                  <g key={t} transform={`translate(0,${plot.y(t)})`}>
                    <text x={49} dy='0.32em' textAnchor='end' fontSize={11} fill='currentColor'>
                      {format('.4~g')(t)}
                    </text>
                    <line x1={58} x2={width - 14} stroke='currentColor' opacity={0.14} />
                  </g>
                ))}
                {plot.dates.map((t) => (
                  <text
                    key={+t}
                    x={plot.x(t)}
                    y={height - 6}
                    fill='currentColor'
                    fontSize={11}
                    textAnchor={plot.x(t) > width - 30 ? 'end' : 'middle'}
                  >
                    {dateTick(t)}
                  </text>
                ))}
                {plot.path && <path d={plot.path} className='stroke-teal-400' strokeWidth={2} fill='none' />}
                {plot.isolated.map((p, i) => (
                  <circle key={i} cx={plot.x(p.time)} cy={plot.y(p.price)} r={2.5} className='fill-teal-400' />
                ))}
                {plot.dots}
                {current && (
                  <circle
                    cx={plot.x(current.time)}
                    cy={plot.y(current.price)}
                    r={6}
                    className='stroke-foreground pointer-events-none'
                    fill='none'
                  />
                )}
              </svg>
              {current && (
                <div
                  role='status'
                  className='bg-secondary border-tertiary pointer-events-none absolute max-w-full rounded-md border p-2 text-left text-xs shadow-lg'
                  style={{
                    left: Math.max(0, Math.min(width - 182, plot.x(current.time) - 80)),
                    top: plot.y(current.price) > 82 ? plot.y(current.price) - 80 : plot.y(current.price) + 10,
                  }}
                >
                  <p className='text-foreground max-w-40 truncate font-semibold'>{current.name || 'Floor price'}</p>
                  <p className='text-foreground'>{priceLabel.format(current.price)} ETH</p>
                  {dateLabel.format(current.time)}
                </div>
              )}
            </>
          )
        )}
      </div>
      {data.truncated && <p className='text-xs'>Only a subset of sales is shown.</p>}
    </div>
  )
}
