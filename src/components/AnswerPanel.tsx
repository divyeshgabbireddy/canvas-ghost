import { useState, useEffect } from "react"
import { renderMarkdown } from "../lib/markdown"

export function AnswerPanel() {
  const [answer, setAnswer] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const unsubLoading = window.electronAPI.onAnswerLoading(() => {
      setLoading(true)
      setError(null)
    })
    const unsubResult = window.electronAPI.onAnswerResult((result: string) => {
      setAnswer(result)
      setLoading(false)
      setError(null)
    })
    const unsubError = window.electronAPI.onAnswerError((err: string) => {
      setError(err)
      setLoading(false)
    })
    return () => { unsubLoading(); unsubResult(); unsubError() }
  }, [])

  if (!loading && !answer && !error) {
    return (
      <div className="px-4 py-6 text-center">
        <p className="text-[12px] text-white/30">
          Press{" "}
          <kbd className="px-1 py-0.5 bg-white/[0.06] border border-white/[0.08] rounded text-[11px] text-white/50 font-mono">
            ⌘H
          </kbd>{" "}
          to screenshot a question
        </p>
      </div>
    )
  }

  return (
    <div className="px-4 py-3 max-h-[70vh] overflow-y-auto">
      {loading && (
        <div className="flex items-center gap-2 py-1">
          <div className="w-3 h-3 border-[1.5px] border-white/15 border-t-white/70 rounded-full animate-spin" />
          <span className="text-[12px] text-white/40">Thinking...</span>
        </div>
      )}
      {error && (
        <p className="text-[12px] text-red-400/80 leading-relaxed">{error}</p>
      )}
      {answer && !loading && (
        <div
          className="md-content text-[13px] leading-[1.6] text-white/85"
          dangerouslySetInnerHTML={{ __html: renderMarkdown(answer) }}
        />
      )}
    </div>
  )
}
