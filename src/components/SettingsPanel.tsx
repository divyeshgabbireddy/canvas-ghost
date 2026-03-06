import { useState, useEffect, useCallback } from "react"

const OPENAI_MODELS = [
  {
    value: "gpt-5-mini",
    label: "gpt-5-mini",
    description: "Recommended",
  },
  {
    value: "gpt-5.2",
    label: "gpt-5.2",
    description: "Smarter, slower, pricier",
  },
] as const

const GEMINI_MODEL = "gemini-3-flash-preview"
type APIProvider = "openai" | "gemini"

export function SettingsPanel() {
  const [apiProvider, setApiProvider] = useState<APIProvider>("openai")
  const [openAIModel, setOpenAIModel] = useState<
    (typeof OPENAI_MODELS)[number]["value"]
  >("gpt-5-mini")
  const [apiKey, setApiKey] = useState("")
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    window.electronAPI.getConfig().then((c: any) => {
      setApiProvider(c.apiProvider || "openai")
      setOpenAIModel(c.model === "gpt-5.2" ? "gpt-5.2" : "gpt-5-mini")
      setApiKey(c.apiKey || "")
    })
  }, [])

  const handleSave = useCallback(async () => {
    setSaving(true)
    try {
      await window.electronAPI.updateConfig({
        apiProvider,
        apiKey,
        model: apiProvider === "gemini" ? GEMINI_MODEL : openAIModel,
      })
      setSaved(true)
      setTimeout(() => setSaved(false), 1500)
    } catch {}
    setSaving(false)
  }, [apiKey, apiProvider, openAIModel])

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Enter") handleSave()
    },
    [handleSave]
  )

  return (
    <div className="flex flex-col rounded-lg border border-white/[0.06] bg-[#0e0e10]/90 backdrop-blur-xl overflow-hidden">
      <div
        className="flex items-center px-3 h-8 border-b border-white/[0.06] flex-shrink-0"
        style={{ WebkitAppRegion: "drag" } as React.CSSProperties}
      >
        <span className="text-[11px] font-medium text-white/50 tracking-wide uppercase">
          Settings
        </span>
      </div>

      <div className="px-4 py-4 space-y-4">
        <div>
          <label className="text-[11px] text-white/40 block mb-1.5">
            Provider
          </label>
          <div className="grid grid-cols-2 gap-2">
            {[
              ["openai", "OpenAI"],
              ["gemini", "Gemini"],
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setApiProvider(value as APIProvider)}
                className={`rounded-md border px-3 py-2 text-[12px] transition-colors ${
                  apiProvider === value
                    ? "border-white/18 bg-white/[0.09] text-white/88"
                    : "border-white/[0.08] bg-white/[0.03] text-white/42 hover:text-white/68"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-[11px] text-white/40 block mb-1.5">
            {apiProvider === "gemini" ? "Gemini API Key" : "OpenAI API Key"}
          </label>
          <input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={apiProvider === "gemini" ? "AIza..." : "sk-..."}
            autoFocus
            className="w-full bg-white/[0.04] border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white/85 placeholder:text-white/20 focus:outline-none focus:border-white/15 transition-colors"
          />
          <p className="text-[11px] text-white/20 mt-2 leading-relaxed">
            {apiProvider === "gemini"
              ? "Uses Gemini 3 Flash Preview, which currently has an official free Gemini API tier."
              : openAIModel === "gpt-5.2"
                ? "Uses GPT-5.2 for higher-quality answers at higher cost and latency."
                : "Uses GPT-5 mini by default for speed and cost."}
          </p>
        </div>

        {apiProvider === "openai" && (
          <div>
            <label className="text-[11px] text-white/40 block mb-1.5">
              OpenAI Model
            </label>
            <select
              value={openAIModel}
              onChange={(e) =>
                setOpenAIModel(e.target.value as "gpt-5-mini" | "gpt-5.2")
              }
              className="w-full appearance-none bg-white/[0.04] border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white/85 focus:outline-none focus:border-white/15 transition-colors"
            >
              {OPENAI_MODELS.map((model) => (
                <option key={model.value} value={model.value}>
                  {model.label} - {model.description}
                </option>
              ))}
            </select>
          </div>
        )}

        {apiProvider === "gemini" && (
          <div>
            <label className="text-[11px] text-white/40 block mb-1.5">
              Gemini Model
            </label>
            <select
              value={GEMINI_MODEL}
              disabled
              className="w-full appearance-none bg-white/[0.04] border border-white/[0.08] rounded-md px-3 py-2 text-[13px] text-white/75 focus:outline-none"
            >
              <option value={GEMINI_MODEL}>
                gemini-3-flash-preview (free tier)
              </option>
            </select>
          </div>
        )}

        <button
          onClick={handleSave}
          disabled={!apiKey.trim() || saving}
          className="w-full py-2 rounded-md text-[12px] font-medium transition-all bg-white/[0.08] hover:bg-white/[0.12] text-white/70 hover:text-white/90 disabled:opacity-20 disabled:hover:bg-white/[0.08]"
        >
          {saved ? "Saved" : saving ? "Saving..." : "Save"}
        </button>

        <div>
          <label className="text-[11px] text-white/40 block mb-1.5">
            Shortcuts
          </label>
          <div className="space-y-1">
            {[
              ["⌘H", "Screenshot → answer"],
              ["⌘B", "Toggle answer view"],
              ["⌘J", "Toggle chat"],
              ["⌘S", "Toggle settings"],
              ["⌘[ / ]", "Adjust opacity"],
              ["⌘Q", "Quit"],
            ].map(([key, desc]) => (
              <div
                key={key}
                className="flex items-center justify-between py-0.5"
              >
                <kbd className="text-[11px] font-mono text-white/35 bg-white/[0.04] px-1.5 py-0.5 rounded border border-white/[0.06]">
                  {key}
                </kbd>
                <span className="text-[11px] text-white/30">{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
