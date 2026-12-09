// Shared ECharts styling for the light theme.
export const AXIS = {
  axisLine: { lineStyle: { color: '#CBD5E1' } },
  axisTick: { show: false },
  axisLabel: { color: '#64748B', fontSize: 11 },
  splitLine: { lineStyle: { color: '#EEF2F6' } },
}

export const TOOLTIP = {
  trigger: 'axis',
  backgroundColor: '#FFFFFF',
  borderColor: '#E2E8F0',
  textStyle: { color: '#0F172A', fontSize: 12 },
  axisPointer: { lineStyle: { color: '#94A3B8' } },
}

export const GRID = { left: 48, right: 16, top: 24, bottom: 28, containLabel: false }
export const LEGEND = { textStyle: { color: '#475569', fontSize: 11 }, icon: 'roundRect', itemWidth: 10, itemHeight: 4 }
