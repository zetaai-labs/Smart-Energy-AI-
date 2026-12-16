// Shared ECharts styling for the light dashboard theme.
// Default series colours: indigo, orange, mint, sky, violet, pink, amber, slate
export const PALETTE = ['#6366F1', '#FF922B', '#20C997', '#339AF0', '#845EF7', '#F06595', '#FCC419', '#868E96']

export const AXIS = {
  axisLine: { lineStyle: { color: '#E2E5EF' } },
  axisTick: { show: false },
  axisLabel: { color: '#8A8FA8', fontSize: 11 },
  splitLine: { lineStyle: { color: '#EEF0F6', type: 'dashed' } },
}

export const TOOLTIP = {
  trigger: 'axis',
  backgroundColor: '#FFFFFF',
  borderColor: '#EEF0F6',
  borderRadius: 12,
  padding: [8, 12],
  extraCssText: 'box-shadow: 0 10px 30px -12px rgba(30,34,57,0.25);',
  textStyle: { color: '#1E2239', fontSize: 12 },
  axisPointer: { lineStyle: { color: '#94A3B8' } },
}

export const GRID = { left: 48, right: 16, top: 24, bottom: 28, containLabel: false }
export const LEGEND = { textStyle: { color: '#475569', fontSize: 11 }, icon: 'roundRect', itemWidth: 10, itemHeight: 4 }
