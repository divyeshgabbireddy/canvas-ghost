import { contextBridge, ipcRenderer } from "electron"

const electronAPI = {
  // Config
  getConfig: () => ipcRenderer.invoke("get-config"),
  updateConfig: (config: Record<string, any>) =>
    ipcRenderer.invoke("update-config", config),
  checkApiKey: () => ipcRenderer.invoke("check-api-key"),

  // Chat
  sendChatMessage: (text: string, imageData?: string) =>
    ipcRenderer.invoke("send-chat-message", { text, imageData }),
  clearChat: () => ipcRenderer.invoke("clear-chat"),

  // Events: answer panel
  onAnswerLoading: (callback: () => void) => {
    const sub = () => callback()
    ipcRenderer.on("answer-loading", sub)
    return () => ipcRenderer.removeListener("answer-loading", sub)
  },
  onAnswerResult: (callback: (answer: string) => void) => {
    const sub = (_: any, answer: string) => callback(answer)
    ipcRenderer.on("answer-result", sub)
    return () => ipcRenderer.removeListener("answer-result", sub)
  },
  onAnswerError: (callback: (error: string) => void) => {
    const sub = (_: any, error: string) => callback(error)
    ipcRenderer.on("answer-error", sub)
    return () => ipcRenderer.removeListener("answer-error", sub)
  },

  // Events: chat panel
  onChatLoading: (callback: () => void) => {
    const sub = () => callback()
    ipcRenderer.on("chat-loading", sub)
    return () => ipcRenderer.removeListener("chat-loading", sub)
  },
  onChatResponse: (callback: (response: string) => void) => {
    const sub = (_: any, response: string) => callback(response)
    ipcRenderer.on("chat-response", sub)
    return () => ipcRenderer.removeListener("chat-response", sub)
  },
  onChatError: (callback: (error: string) => void) => {
    const sub = (_: any, error: string) => callback(error)
    ipcRenderer.on("chat-error", sub)
    return () => ipcRenderer.removeListener("chat-error", sub)
  },

  // Events: mode switching
  onSetMode: (callback: (mode: "answer" | "chat" | "settings") => void) => {
    const sub = (_: any, mode: "answer" | "chat" | "settings") => callback(mode)
    ipcRenderer.on("set-mode", sub)
    return () => ipcRenderer.removeListener("set-mode", sub)
  },

  // Events: screenshot taken
  onScreenshotTaken: (
    callback: (data: { path: string; preview: string }) => void
  ) => {
    const sub = (_: any, data: { path: string; preview: string }) =>
      callback(data)
    ipcRenderer.on("screenshot-taken", sub)
    return () => ipcRenderer.removeListener("screenshot-taken", sub)
  },

  // Window
  toggleMainWindow: () => ipcRenderer.invoke("toggle-window"),
  getPlatform: () => process.platform,
}

contextBridge.exposeInMainWorld("electronAPI", electronAPI)
