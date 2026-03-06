import React, { useEffect, useState } from "react"
import { AnswerPanel } from "./components/AnswerPanel"
import { ChatPanel } from "./components/ChatPanel"
import { SettingsPanel } from "./components/SettingsPanel"

type AppMode = "answer" | "chat" | "settings"

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false }

  static getDerivedStateFromError() {
    return { hasError: true }
  }

  componentDidCatch(error: Error) {
    console.error("UI crash:", error)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="h-screen flex flex-col items-center justify-center gap-3 bg-[#0e0e10]/95 rounded-lg">
          <p className="text-[13px] text-white/60">Something crashed.</p>
          <button
            onClick={() => this.setState({ hasError: false })}
            className="text-[12px] text-white/40 hover:text-white/70 bg-white/[0.06] px-3 py-1.5 rounded-md transition-colors"
          >
            Recover
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

function App() {
  const [mode, setMode] = useState<AppMode>("answer")
  const [initialized, setInitialized] = useState(false)

  useEffect(() => {
    const init = async () => {
      try {
        const hasKey = await window.electronAPI.checkApiKey()
        if (!hasKey) setMode("settings")
      } catch {}
      setInitialized(true)
    }
    init()
  }, [])

  useEffect(() => {
    const unsub = window.electronAPI.onSetMode((m) => setMode(m))
    return () => { unsub() }
  }, [])

  if (!initialized) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="w-3 h-3 border-[1.5px] border-white/15 border-t-white/60 rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <ErrorBoundary>
      <div className="h-screen flex flex-col overflow-hidden relative select-none bg-transparent">
        <div
          className="flex flex-col h-full relative"
          style={{ WebkitAppRegion: "no-drag" } as React.CSSProperties}
        >
          {/* Answer view */}
          <div
            className="flex flex-col h-full"
            style={{ display: mode === "answer" ? "flex" : "none" }}
          >
            <div className="rounded-lg border border-white/[0.06] bg-[#0e0e10]/90 backdrop-blur-xl overflow-hidden">
              <div
                className="flex items-center justify-between px-3 h-8 border-b border-white/[0.06]"
                style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
              >
                <span className="text-[11px] font-medium text-white/50 tracking-wide uppercase">Answer</span>
              </div>
              <AnswerPanel />
            </div>
          </div>

          {/* Chat view — always mounted so thread persists */}
          <div
            className="flex flex-col h-full min-h-0"
            style={{ display: mode === "chat" ? "flex" : "none" }}
          >
            <ChatPanel visible={mode === "chat"} />
          </div>

          {/* Settings view */}
          <div
            className="flex flex-col h-full"
            style={{ display: mode === "settings" ? "flex" : "none" }}
          >
            <SettingsPanel />
          </div>
        </div>
      </div>
    </ErrorBoundary>
  )
}

export default App
