// Mock Copilot matching POST /api/copilot/chat (SSE events) and explain-alert.

const SOURCE = {
  ref: 1, doc_id: 'SOP-PL-01', title: 'Pipeline Leak Response',
  section: 'Immediate actions (first 5 minutes)', source: 'pipeline_leak_response.md', score: 0.78,
}

const ANSWER =
  'PL-3 shows a possible leak: outlet flow is 616 m³/h vs 700 m³/h inlet, 12% lower (live), ' +
  'and outlet pressure is falling.\n\n' +
  '1. Acknowledge the alert so the team knows you own it [1].\n' +
  '2. Isolate PL-3: close the PL-2/PL-3 junction valve and the PL-3 outlet valve [1].\n' +
  '3. Reduce P-101 and P-102 speed so upstream segments are not over-pressured [1].\n' +
  '4. Send the field crew to about 60% along PL-3 with a gas detector [1].'

const sleep = (ms, signal) =>
  new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms)
    signal?.addEventListener('abort', () => {
      clearTimeout(t)
      reject(new DOMException('Aborted', 'AbortError'))
    })
  })

export async function mockChatStream(body, onEvent, signal) {
  onEvent({ type: 'sources', sources: [SOURCE] })
  await sleep(300, signal)
  onEvent({ type: 'tool', name: 'get_active_alerts', args: { asset_id: 'PL-3' } })
  await sleep(400, signal)
  onEvent({ type: 'tool', name: 'get_latest_readings', args: { asset_id: 'PL-3' } })
  await sleep(400, signal)
  for (const word of ANSWER.split(/(?<= )/)) {
    onEvent({ type: 'token', text: word })
    await sleep(25, signal)
  }
  onEvent({ type: 'done', answer: ANSWER, sources: [SOURCE], tools_used: ['get_active_alerts', 'get_latest_readings'], degraded: false })
}

export function mockExplain(alert) {
  return {
    alert_id: alert.id, asset_id: alert.asset_id, severity: alert.severity,
    cause: `${alert.message} This matches the pattern of ${alert.title.toLowerCase()} in the SOP.`,
    risk: 'If nobody acts, product loss and safety risk grow quickly. Act within 15 minutes.',
    steps: [alert.recommended_action || 'Acknowledge the alert', 'Confirm with the related live trends [1]', 'Inform the shift supervisor [1]'],
    sources: [SOURCE], degraded: false, cached: false,
  }
}

export const mockSuggestions = {
  suggestions: [
    'What happened at PL-3 and what should we do?',
    'What is happening in the plant right now?',
    'Which machine is most likely to fail next?',
    'How can we reduce energy use?',
  ],
}
