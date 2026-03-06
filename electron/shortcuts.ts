import { globalShortcut, app } from "electron"
import { IShortcutsHelperDeps } from "./main"
import { configHelper } from "./ConfigHelper"

export class ShortcutsHelper {
  private deps: IShortcutsHelperDeps

  constructor(deps: IShortcutsHelperDeps) {
    this.deps = deps
  }

  private adjustOpacity(delta: number): void {
    const mainWindow = this.deps.getMainWindow()
    if (!mainWindow) return

    const current = mainWindow.getOpacity()
    const next = Math.max(0.1, Math.min(1.0, current + delta))
    mainWindow.setOpacity(next)

    try {
      const config = configHelper.loadConfig()
      config.opacity = next
      configHelper.saveConfig(config)
    } catch (error) {
      console.error("Error saving opacity:", error)
    }
  }

  private toggleView(targetMode: "answer" | "chat" | "settings"): void {
    const isVisible = this.deps.isVisible()
    const currentMode = this.deps.getCurrentMode()

    if (currentMode === targetMode && isVisible) {
      this.deps.toggleVisibility()
    } else {
      this.deps.setMode(targetMode)
      this.deps.ensureVisible()
    }
  }

  public registerGlobalShortcuts(): void {
    // Cmd+H: Screenshot → cancel in-flight → force answer view → process
    globalShortcut.register("CommandOrControl+H", async () => {
      const mainWindow = this.deps.getMainWindow()
      if (!mainWindow) return

      console.log("Cmd+H: Screenshot → answer")
      try {
        const screenshotPath = await this.deps.takeScreenshot()
        const preview = await this.deps.getImagePreview(screenshotPath)

        this.deps.setMode("answer")
        this.deps.ensureVisible()

        mainWindow.webContents.send("screenshot-taken", {
          path: screenshotPath,
          preview,
        })

        await this.deps.processingHelper?.processScreenshotForAnswer()
      } catch (error) {
        console.error("Error in Cmd+H flow:", error)
      }
    })

    // Cmd+B: Toggle answer view
    globalShortcut.register("CommandOrControl+B", () => {
      console.log("Cmd+B: Toggle answer view")
      this.toggleView("answer")
    })

    // Cmd+J: Toggle chat view
    globalShortcut.register("CommandOrControl+J", () => {
      console.log("Cmd+J: Toggle chat view")
      this.toggleView("chat")
    })

    // Cmd+S: Toggle settings view
    globalShortcut.register("CommandOrControl+S", () => {
      console.log("Cmd+S: Toggle settings")
      this.toggleView("settings")
    })

    globalShortcut.register("CommandOrControl+[", () => this.adjustOpacity(-0.1))
    globalShortcut.register("CommandOrControl+]", () => this.adjustOpacity(0.1))

    globalShortcut.register("CommandOrControl+Q", () => {
      console.log("Cmd+Q: Quit")
      app.quit()
    })

    app.on("will-quit", () => globalShortcut.unregisterAll())
  }
}
