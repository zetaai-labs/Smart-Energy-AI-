// Renders Copilot text: paragraphs, numbered steps, citation chips for [1] and a
// highlight for "(live)" numbers. Plain text in, no HTML injection.

function renderInline(text, sources, keyPrefix) {
  const parts = text.split(/(\[\d+\]|\(live\))/g)
  return parts.map((part, i) => {
    const key = `${keyPrefix}-${i}`
    const cite = part.match(/^\[(\d+)\]$/)
    if (cite) {
      const src = sources?.find((s) => s.ref === Number(cite[1]))
      return (
        <sup
          key={key}
          title={src ? `${src.doc_id} – ${src.title} › ${src.section}` : 'Source'}
          className="mx-0.5 cursor-help rounded bg-[#22D3EE]/15 px-1 font-mono text-[10px] text-[#22D3EE]"
        >
          {cite[1]}
        </sup>
      )
    }
    if (part === '(live)') {
      return (
        <span key={key} className="ml-1 rounded bg-[#10B981]/15 px-1 text-[10px] uppercase tracking-wide text-[#10B981]">
          live
        </span>
      )
    }
    return <span key={key}>{part}</span>
  })
}

export default function AnswerText({ text, sources }) {
  const blocks = text.split(/\n{2,}/)
  return (
    <div className="space-y-2">
      {blocks.map((block, b) => {
        const lines = block.split('\n').filter(Boolean)
        const numbered = lines.length > 0 && lines.every((l) => /^\s*(\d+\.|-)\s/.test(l))
        if (numbered) {
          return (
            <ol key={b} className="space-y-1">
              {lines.map((line, i) => {
                const marker = line.match(/^\s*(\d+\.|-)\s/)[1]
                return (
                  <li key={i} className="flex gap-2">
                    <span className="font-mono text-[#22D3EE]">{marker === '-' ? '•' : marker}</span>
                    <span>{renderInline(line.replace(/^\s*(\d+\.|-)\s/, ''), sources, `${b}-${i}`)}</span>
                  </li>
                )
              })}
            </ol>
          )
        }
        return (
          <p key={b} className="whitespace-pre-wrap">
            {renderInline(block, sources, `${b}`)}
          </p>
        )
      })}
    </div>
  )
}
