import { app, BrowserWindow, screen, shell } from "electron"
import path from "path"
import fs from "fs"
import { initializeIpcHandlers } from "./ipcHandlers"
import { ProcessingHelper } from "./ProcessingHelper"
import { ScreenshotHelper } from "./ScreenshotHelper"
import { ShortcutsHelper } from "./shortcuts"
import { configHelper } from "./ConfigHelper"
import * as dotenv from "dotenv"

const isDev = process.env.NODE_ENV === "development"

const state = {
  mainWindow: null as BrowserWindow | null,
  isWindowVisible: false,
  isQuitting: false,
  windowPosition: null as { x: number; y: number } | null,
  windowSize: null as { width: number; height: number } | null,
  screenWidth: 0,
  screenHeight: 0,

  screenshotHelper: null as ScreenshotHelper | null,
  shortcutsHelper: null as ShortcutsHelper | null,
  processingHelper: null as ProcessingHelper | null,

  currentMode: "answer" as AppMode,
}

export type AppMode = "answer" | "chat" | "settings"

export interface IProcessingHelperDeps {
  getMainWindow: () => BrowserWindow | null
  getScreenshotQueue: () => string[]
  clearQueues: () => void
  takeScreenshot: () => Promise<string>
  getImagePreview: (filepath: string) => Promise<string>
}

export interface IShortcutsHelperDeps {
  getMainWindow: () => BrowserWindow | null
  takeScreenshot: () => Promise<string>
  getImagePreview: (filepath: string) => Promise<string>
  processingHelper: ProcessingHelper | null
  isVisible: () => boolean
  getCurrentMode: () => AppMode
  toggleVisibility: () => void
  setMode: (mode: AppMode) => void
  ensureVisible: () => void
}

export interface IIpcHandlerDeps {
  getMainWindow: () => BrowserWindow | null
  processingHelper: ProcessingHelper | null
  takeScreenshot: () => Promise<string>
  getImagePreview: (filepath: string) => Promise<string>
  toggleVisibility: () => void
  clearQueues: () => void
}

function initializeHelpers() {
  state.screenshotHelper = new ScreenshotHelper("queue")
  state.processingHelper = new ProcessingHelper({
    getMainWindow,
    getScreenshotQueue,
    clearQueues,
    takeScreenshot,
    getImagePreview,
  })
  state.shortcutsHelper = new ShortcutsHelper({
    getMainWindow,
    takeScreenshot,
    getImagePreview,
    processingHelper: state.processingHelper,
    isVisible: () => state.isWindowVisible,
    getCurrentMode: () => state.currentMode,
    toggleVisibility,
    setMode,
    ensureVisible,
  })
}

const gotTheLock = app.requestSingleInstanceLock()

if (!gotTheLock) {
  app.quit()
} else {
  app.on("second-instance", () => {
    if (state.mainWindow) {
      if (state.mainWindow.isMinimized()) state.mainWindow.restore()
      state.mainWindow.focus()
    }
  })
}

async function createWindow(): Promise<void> {
  if (state.mainWindow) {
    if (state.mainWindow.isMinimized()) state.mainWindow.restore()
    state.mainWindow.focus()
    return
  }

  const primaryDisplay = screen.getPrimaryDisplay()
  const workArea = primaryDisplay.workAreaSize
  state.screenWidth = workArea.width
  state.screenHeight = workArea.height

  const windowWidth = 380
  const windowHeight = workArea.height - 40
  const xPos = workArea.width - windowWidth - 20

  state.mainWindow = new BrowserWindow({
    width: windowWidth,
    height: windowHeight,
    x: xPos,
    y: 20,
    alwaysOnTop: true,
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: isDev
        ? path.join(__dirname, "../dist-electron/preload.js")
        : path.join(__dirname, "preload.js"),
      scrollBounce: true,
    },
    show: true,
    frame: false,
    transparent: true,
    fullscreenable: false,
    hasShadow: false,
    opacity: 1.0,
    backgroundColor: "#00000000",
    focusable: true,
    skipTaskbar: true,
    type: "panel",
    paintWhenInitiallyHidden: true,
    titleBarStyle: "hidden",
    movable: true,
    resizable: false,
  })

  state.mainWindow.webContents.on("did-finish-load", () => {
    console.log("Window finished loading")
  })

  state.mainWindow.webContents.on(
    "did-fail-load",
    async (_event, errorCode, errorDescription) => {
      console.error("Window failed to load:", errorCode, errorDescription)
      if (isDev) {
        setTimeout(() => {
          state.mainWindow?.loadURL("http://localhost:54321").catch(() => {})
        }, 1000)
      }
    }
  )

  if (isDev) {
    state.mainWindow.loadURL("http://localhost:54321").catch(() => {
      const indexPath = path.join(__dirname, "../dist/index.html")
      if (fs.existsSync(indexPath)) state.mainWindow!.loadFile(indexPath)
    })
  } else {
    const indexPath = path.join(__dirname, "../dist/index.html")
    if (fs.existsSync(indexPath)) state.mainWindow.loadFile(indexPath)
  }

  state.mainWindow.webContents.setZoomFactor(1)
  state.mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: "deny" }
  })

  // Prevent file drops from navigating the window away
  state.mainWindow.webContents.on("will-navigate", (event) => {
    event.preventDefault()
  })

  // Stealth
  state.mainWindow.setContentProtection(true)
  state.mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  state.mainWindow.setAlwaysOnTop(true, "screen-saver", 1)

  if (process.platform === "darwin") {
    state.mainWindow.setHiddenInMissionControl(true)
    state.mainWindow.setWindowButtonVisibility(false)
    state.mainWindow.setBackgroundColor("#00000000")
    state.mainWindow.setSkipTaskbar(true)
    state.mainWindow.setHasShadow(false)
  }

  state.mainWindow.webContents.setBackgroundThrottling(false)
  state.mainWindow.webContents.setFrameRate(60)

  state.mainWindow.on("move", () => {
    if (!state.mainWindow) return
    const bounds = state.mainWindow.getBounds()
    state.windowPosition = { x: bounds.x, y: bounds.y }
  })
  state.mainWindow.on("resize", () => {
    if (!state.mainWindow) return
    const bounds = state.mainWindow.getBounds()
    state.windowSize = { width: bounds.width, height: bounds.height }
  })
  state.mainWindow.on("close", (event) => {
    if (!state.isQuitting) {
      event.preventDefault()
      hideWindow()
    }
  })
  state.mainWindow.on("closed", () => {
    state.mainWindow = null
    state.isWindowVisible = false
  })

  const bounds = state.mainWindow.getBounds()
  state.windowPosition = { x: bounds.x, y: bounds.y }
  state.windowSize = { width: bounds.width, height: bounds.height }

  // Start hidden
  state.mainWindow.setOpacity(0)
  state.mainWindow.setIgnoreMouseEvents(true, { forward: true })
  state.isWindowVisible = false
}

// ── Visibility (independent of mode) ──

function hideWindow(): void {
  const w = state.mainWindow
  if (!w || w.isDestroyed()) return
  w.setIgnoreMouseEvents(true, { forward: true })
  w.setOpacity(0)
  state.isWindowVisible = false
}

function showWindow(): void {
  const w = state.mainWindow
  if (!w || w.isDestroyed()) return
  w.setIgnoreMouseEvents(false)
  w.setAlwaysOnTop(true, "screen-saver", 1)
  w.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  w.setContentProtection(true)
  w.showInactive()
  w.setOpacity(configHelper.getOpacity())
  state.isWindowVisible = true
}

function toggleVisibility(): void {
  if (state.isWindowVisible) {
    hideWindow()
  } else {
    showWindow()
  }
}

function ensureVisible(): void {
  if (!state.isWindowVisible) {
    showWindow()
  }
}

// ── Mode (independent of visibility) ──

function setMode(mode: AppMode): void {
  state.currentMode = mode
  const w = state.mainWindow
  if (w && !w.isDestroyed()) {
    w.webContents.send("set-mode", mode)
  }
}

// ── Env / Init ──

function loadEnvVariables() {
  if (isDev) {
    dotenv.config({ path: path.join(process.cwd(), ".env") })
  } else {
    dotenv.config({ path: path.join(process.resourcesPath, ".env") })
  }
}

async function initializeApp() {
  try {
    const appDataPath = path.join(app.getPath("appData"), "canvas-assistant")
    for (const sub of ["session", "temp", "cache"]) {
      const dir = path.join(appDataPath, sub)
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
    }
    app.setPath("userData", appDataPath)
    app.setPath("sessionData", path.join(appDataPath, "session"))
    app.setPath("temp", path.join(appDataPath, "temp"))
    app.setPath("cache", path.join(appDataPath, "cache"))

    loadEnvVariables()
    initializeHelpers()
    initializeIpcHandlers({
      getMainWindow,
      processingHelper: state.processingHelper,
      takeScreenshot,
      getImagePreview,
      toggleVisibility,
      clearQueues,
    })
    await createWindow()
    state.shortcutsHelper?.registerGlobalShortcuts()
  } catch (error) {
    console.error("Failed to initialize:", error)
    app.quit()
  }
}

app.on("open-url", (event) => event.preventDefault())
app.on("before-quit", () => {
  state.isQuitting = true
})

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit()
  })
}

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow()
})

// ── Getters ──

function getMainWindow(): BrowserWindow | null {
  return state.mainWindow
}

function getScreenshotQueue(): string[] {
  return state.screenshotHelper?.getScreenshotQueue() || []
}

function clearQueues(): void {
  state.screenshotHelper?.clearQueues()
}

async function takeScreenshot(): Promise<string> {
  if (!state.mainWindow) throw new Error("No main window")
  return state.screenshotHelper?.takeScreenshot(() => hideWindow(), () => showWindow()) || ""
}

async function getImagePreview(filepath: string): Promise<string> {
  return state.screenshotHelper?.getImagePreview(filepath) || ""
}

export {
  state,
  hideWindow,
  showWindow,
  toggleVisibility,
  ensureVisible,
  setMode,
  getMainWindow,
  getScreenshotQueue,
  clearQueues,
  takeScreenshot,
  getImagePreview,
}

app.whenReady().then(initializeApp)
