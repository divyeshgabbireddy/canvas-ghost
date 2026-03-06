import { ipcMain } from "electron"
import { IIpcHandlerDeps } from "./main"
import { configHelper } from "./ConfigHelper"

export function initializeIpcHandlers(deps: IIpcHandlerDeps): void {
  console.log("Initializing IPC handlers")

  ipcMain.handle("get-config", () => {
    return configHelper.loadConfig()
  })

  ipcMain.handle("update-config", (_event, updates) => {
    return configHelper.updateConfig(updates)
  })

  ipcMain.handle("check-api-key", () => {
    return configHelper.hasApiKey()
  })

  ipcMain.handle("send-chat-message", async (_event, { text, imageData }) => {
    await deps.processingHelper?.sendChatMessage(text, imageData)
  })

  ipcMain.handle("clear-chat", () => {
    deps.processingHelper?.clearChatHistory()
  })

  ipcMain.handle("toggle-window", () => {
    deps.toggleVisibility()
  })
}
