// Open the Copilot from anywhere (Alerts drawer, Ctrl+K menu, asset drawer):
//   openCopilot({ question: 'What happened at PL-3?', assetId: 'PL-3' })
// A question is sent immediately; without one the panel just opens.
const EVENT = 'petrosense:copilot'

export function openCopilot(detail = {}) {
  window.dispatchEvent(new CustomEvent(EVENT, { detail }))
}

export function onOpenCopilot(handler) {
  const listener = (e) => handler(e.detail || {})
  window.addEventListener(EVENT, listener)
  return () => window.removeEventListener(EVENT, listener)
}
