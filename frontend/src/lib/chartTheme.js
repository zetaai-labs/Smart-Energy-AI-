// Shared ECharts styling for the dark glass theme.
export const AXIS = {
  axisLine: { lineStyle: { color: 'rgba(255,255,255,0.12)' } },
  axisTick: { show: false },
  axisLabel: { color: '#64748B', fontSize: 11, fontFamily: 'JetBrains Mono Variable, monospace' },
  splitLine: { lineStyle: { color: 'rgba(255,255,255,0.05)' } },
}

export const TOOLTIP = {
  trigger: 'axis',
  backgroundColor: 'rgba(10,16,30,0.95)',
  borderColor: 'rgba(255,255,255,0.1)',
  textStyle: { color: '#E2E8F0', fontSize: 12 },
  axisPointer: { lineStyle: { color: 'rgba(34,211,238,0.4)' } },
}

export const GRID = { left: 48, right: 16, top: 24, bottom: 28, containLabel: false }
export const LEGEND = { textStyle: { color: '#94A3B8', fontSize: 11 }, icon: 'roundRect', itemWidth: 10, itemHeight: 4 }
