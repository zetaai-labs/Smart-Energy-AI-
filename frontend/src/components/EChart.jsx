import { useEffect, useRef } from 'react'
import * as echarts from 'echarts/core'
import { BarChart, GaugeChart, HeatmapChart, LineChart, PieChart, ScatterChart } from 'echarts/charts'
import {
  DataZoomComponent, GridComponent, LegendComponent, MarkAreaComponent, MarkLineComponent, MarkPointComponent,
  TooltipComponent, VisualMapComponent,
} from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { PALETTE } from '../lib/chartTheme'

echarts.use([
  LineChart, BarChart, GaugeChart, HeatmapChart, PieChart, ScatterChart, GridComponent, TooltipComponent, LegendComponent,
  VisualMapComponent, MarkLineComponent, MarkAreaComponent, MarkPointComponent, DataZoomComponent, CanvasRenderer,
])

// Small ECharts wrapper (echarts-for-react does not support React 19 yet).
export default function EChart({ option, height = 260, className = '', onClick, notMerge = false }) {
  const ref = useRef(null)
  const chart = useRef(null)
  const clickRef = useRef(onClick)

  useEffect(() => {
    clickRef.current = onClick
  }, [onClick])

  useEffect(() => {
    const instance = echarts.init(ref.current, null, { renderer: 'canvas' })
    chart.current = instance
    instance.on('click', (p) => clickRef.current?.(p))
    const ro = new ResizeObserver(() => instance.resize())
    ro.observe(ref.current)
    return () => {
      ro.disconnect()
      instance.dispose()
      chart.current = null
    }
  }, [])

  useEffect(() => {
    chart.current?.setOption({ backgroundColor: 'transparent', animation: false, color: PALETTE, textStyle: { fontFamily: 'Inter Variable, sans-serif' }, ...option }, { notMerge, lazyUpdate: true })
  }, [option, notMerge])

  return <div ref={ref} className={className} style={{ height, width: '100%' }} />
}
