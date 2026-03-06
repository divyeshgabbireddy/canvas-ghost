import { useState, useEffect, useRef, useCallback } from "react"
import { renderMarkdown } from "../lib/markdown"

interface ChatMessage {
  role: "user" | "assistant"
  content: string
}

export function ChatPanel({ visible }: { visible: boolean }) {
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [input, setInput] = useState("")
  const [loading, setLoading] = useState(false)
  const endRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const scrollToBottom = useCallback(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [])

  useEffect(() => { scrollToBottom() }, [messages, loading, scrollToBottom])

  useEffect(() => {
    if (visible) setTimeout(() => inputRef.current?.focus(), 100)
  }, [visible])

  useEffect(() => {
    const el = inputRef.current
    if (!el) return
    el.style.height = "0"
    el.style.height = Math.min(el.scrollHeight, 150) + "px"
  }, [input])

  useEffect(() => {
    const unsubLoading = window.electronAPI.onChatLoading(() => setLoading(true))
    const unsubResponse = window.electronAPI.onChatResponse((r: string) => {
      setMessages((p) => [...p, { role: "assistant", content: r }])
      setLoading(false)
    })
    const unsubError = window.electronAPI.onChatError((e: string) => {
      setMessages((p) => [...p, { role: "assistant", content: `Error: ${e}` }])
      setLoading(false)
    })
    return () => { unsubLoading(); unsubResponse(); unsubError() }
  }, [])

  const handleSend = useCallback(async () => {
    const text = input.trim()
    if (!text) return

    setMessages((p) => [...p, { role: "user", content: text }])
    setInput("")

    try {
      await window.electronAPI.sendChatMessage(text)
    } catch {
      setMessages((p) => [...p, { role: "assistant", content: "Error: Failed to send." }])
      setLoading(false)
    }
  }, [input])

  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault()
      handleSend()
    }
  }, [handleSend])

  const handleClear = useCallback(async () => {
    setMessages([])
    await window.electronAPI.clearChat()
  }, [])

  return (
    <div className="flex flex-col h-full overflow-hidden rounded-lg border border-white/[0.06] bg-[#0e0e10]/90 backdrop-blur-xl">
      {/* Header */}
      <div
        className="flex items-center justify-between px-3 h-8 border-b border-white/[0.06] flex-shrink-0"
        style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
      >
        <span className="text-[11px] font-medium text-white/50 tracking-wide uppercase">Chat</span>
        {messages.length > 0 && (
          <button
            onClick={handleClear}
            className="text-[11px] text-white/25 hover:text-white/50 transition-colors"
            style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
          >
            Clear
          </button>
        )}
      </div>

      {/* Messages */}
      <div className="flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-3">
        {messages.length === 0 && !loading && (
          <div className="flex h-full items-center justify-center">
            <p className="text-[12px] text-white/20">Ask a question</p>
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i}>
            {msg.role === "user" ? (
              <div className="py-1">
                <p className="text-[13px] text-white/70 leading-[1.55]">{msg.content}</p>
              </div>
            ) : (
              <div className="py-1 pl-2 border-l-2 border-white/[0.06]">
                <div
                  className="md-content text-[13px] leading-[1.6] text-white/85"
                  dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.content) }}
                />
              </div>
            )}
          </div>
        ))}

        {loading && (
          <div className="py-1 pl-2 border-l-2 border-white/[0.06]">
            <div className="flex items-center gap-2">
              <div className="w-2.5 h-2.5 border-[1.5px] border-white/15 border-t-white/60 rounded-full animate-spin" />
              <span className="text-[12px] text-white/30">Thinking...</span>
            </div>
          </div>
        )}

        <div ref={endRef} />
      </div>

      {/* Input */}
      <div className="px-3 py-2 border-t border-white/[0.06] flex-shrink-0">
        <div className="flex items-end gap-2">
          <textarea
            ref={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything..."
            rows={1}
            className="flex-1 resize-none bg-transparent text-[13px] text-white/85 placeholder:text-white/20 leading-[1.55] py-1 focus:outline-none min-h-[24px] max-h-[150px]"
          />
          <button
            onClick={handleSend}
            disabled={loading || !input.trim()}
            className="text-[11px] font-medium text-white/50 hover:text-white/80 disabled:text-white/15 transition-colors py-1 px-0.5 flex-shrink-0"
          >
            ↵
          </button>
        </div>
      </div>
    </div>
  )
}
