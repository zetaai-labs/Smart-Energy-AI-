import { useCallback, useEffect, useRef, useState } from 'react'
import { getJSON, postSSE } from '../../lib/api'
import { copilotUsesMocks, liveContext } from '../../lib/dataMode'
import { mockChatStream, mockSuggestions } from '../../mocks/copilot'

let nextId = 1

// Chat state for the Copilot panel. Each assistant message fills in as SSE events arrive:
// sources -> tool calls -> streamed tokens -> done.
export function useCopilotChat() {
  const [messages, setMessages] = useState([])
  const [busy, setBusy] = useState(false)
  const [suggestions, setSuggestions] = useState(mockSuggestions.suggestions)
  const abortRef = useRef(null)
  const messagesRef = useRef(messages)

  useEffect(() => {
    messagesRef.current = messages
  }, [messages])

  const refreshSuggestions = useCallback(() => {
    if (copilotUsesMocks()) return
    getJSON('/api/copilot/suggestions')
      .then((data) => setSuggestions(data.suggestions))
      .catch(() => {}) // keep the defaults
  }, [])

  const updateAssistant = (id, fn) =>
    setMessages((list) => list.map((m) => (m.id === id ? { ...m, ...fn(m) } : m)))

  const send = useCallback(async (question, assetId = null) => {
    const text = question.trim()
    if (!text || abortRef.current) return

    const history = messagesRef.current
      .filter((m) => m.content && !m.error)
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.content }))
    const userMsg = { id: nextId++, role: 'user', content: text, assetId }
    const botId = nextId++
    setMessages((list) => [
      ...list,
      userMsg,
      { id: botId, role: 'assistant', content: '', sources: [], tools: [], streaming: true },
    ])
    setBusy(true)
    const controller = new AbortController()
    abortRef.current = controller

    const onEvent = (event) => {
      if (event.type === 'sources') updateAssistant(botId, () => ({ sources: event.sources }))
      else if (event.type === 'tool') updateAssistant(botId, (m) => ({ tools: [...m.tools, event.name] }))
      else if (event.type === 'token') updateAssistant(botId, (m) => ({ content: m.content + event.text }))
      else if (event.type === 'done')
        updateAssistant(botId, () => ({ content: event.answer, sources: event.sources, degraded: event.degraded }))
      else if (event.type === 'error') updateAssistant(botId, () => ({ error: event.message }))
    }

    try {
      const body = { question: text, asset_id: assetId, history, stream: true }
      const context = liveContext(assetId)
      if (context) body.live_context = context
      if (copilotUsesMocks()) await mockChatStream(body, onEvent, controller.signal)
      else await postSSE('/api/copilot/chat', body, onEvent, controller.signal)
    } catch (err) {
      if (err.name !== 'AbortError') {
        updateAssistant(botId, () => ({
          error: err.status === 503 ? 'Copilot is starting or not configured. Try again in a moment.' : err.message,
        }))
      }
    } finally {
      updateAssistant(botId, () => ({ streaming: false }))
      abortRef.current = null
      setBusy(false)
    }
  }, [])

  const stop = useCallback(() => abortRef.current?.abort(), [])
  const clear = useCallback(() => {
    abortRef.current?.abort()
    setMessages([])
  }, [])

  return { messages, busy, suggestions, send, stop, clear, refreshSuggestions }
}
