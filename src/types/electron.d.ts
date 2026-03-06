export interface ElectronAPI {
  getConfig: () => Promise<any>
  updateConfig: (config: Record<string, any>) => Promise<any>
  checkApiKey: () => Promise<boolean>

  sendChatMessage: (text: string, imageData?: string) => Promise<void>
  clearChat: () => Promise<void>

  onAnswerLoading: (callback: () => void) => () => void
  onAnswerResult: (callback: (answer: string) => void) => () => void
  onAnswerError: (callback: (error: string) => void) => () => void

  onChatLoading: (callback: () => void) => () => void
  onChatResponse: (callback: (response: string) => void) => () => void
  onChatError: (callback: (error: string) => void) => () => void

  onSetMode: (callback: (mode: "answer" | "chat" | "settings") => void) => () => void

  onScreenshotTaken: (
    callback: (data: { path: string; preview: string }) => void
  ) => () => void

  toggleMainWindow: () => Promise<any>
  getPlatform: () => string
}

declare global {
  interface Window {
    electronAPI: ElectronAPI
  }
}
