import fs from "node:fs"
import path from "node:path"
import { app } from "electron"
import { EventEmitter } from "events"
import { OpenAI } from "openai"

export type APIProvider = "openai" | "gemini"

interface Config {
  apiProvider: APIProvider
  apiKey: string
  model: string
  language: string
  opacity: number
}

export const OPENAI_DEFAULT_MODEL = "gpt-5-mini"
export const OPENAI_PREMIUM_MODEL = "gpt-5.2"
export const GEMINI_FREE_MODEL = "gemini-3-flash-preview"

const ALLOWED_MODELS: Record<APIProvider, string[]> = {
  openai: [OPENAI_DEFAULT_MODEL, OPENAI_PREMIUM_MODEL],
  gemini: [GEMINI_FREE_MODEL],
}

export class ConfigHelper extends EventEmitter {
  private configPath: string
  private defaultConfig: Config = {
    apiProvider: "openai",
    apiKey: "",
    model: OPENAI_DEFAULT_MODEL,
    language: "python",
    opacity: 1.0,
  }

  constructor() {
    super()
    try {
      this.configPath = path.join(app.getPath("userData"), "config.json")
      console.log("Config path:", this.configPath)
    } catch (err) {
      console.warn("Could not access user data path, using fallback")
      this.configPath = path.join(process.cwd(), "config.json")
    }
    this.ensureConfigExists()
  }

  private ensureConfigExists(): void {
    try {
      if (!fs.existsSync(this.configPath)) {
        this.saveConfig(this.defaultConfig)
      }
    } catch (err) {
      console.error("Error ensuring config exists:", err)
    }
  }

  private sanitizeProvider(provider: unknown): APIProvider {
    return provider === "gemini" ? "gemini" : "openai"
  }

  private getDefaultModel(provider: APIProvider): string {
    return provider === "gemini" ? GEMINI_FREE_MODEL : OPENAI_DEFAULT_MODEL
  }

  private sanitizeModel(model: string, provider: APIProvider): string {
    if (!ALLOWED_MODELS[provider].includes(model)) {
      const fallback = this.getDefaultModel(provider)
      console.warn(`Invalid model: ${model}. Falling back to ${fallback}`)
      return fallback
    }
    return model
  }

  public loadConfig(): Config {
    try {
      if (fs.existsSync(this.configPath)) {
        const configData = fs.readFileSync(this.configPath, "utf8")
        const config = JSON.parse(configData)

        config.apiProvider = this.sanitizeProvider(config.apiProvider)
        config.model = this.sanitizeModel(
          config.model || this.getDefaultModel(config.apiProvider),
          config.apiProvider
        )

        return { ...this.defaultConfig, ...config }
      }

      this.saveConfig(this.defaultConfig)
      return this.defaultConfig
    } catch (err) {
      console.error("Error loading config:", err)
      return this.defaultConfig
    }
  }

  public saveConfig(config: Config): void {
    try {
      const configDir = path.dirname(this.configPath)
      if (!fs.existsSync(configDir)) {
        fs.mkdirSync(configDir, { recursive: true })
      }
      fs.writeFileSync(this.configPath, JSON.stringify(config, null, 2))
    } catch (err) {
      console.error("Error saving config:", err)
    }
  }

  public updateConfig(updates: Partial<Config>): Config {
    try {
      const currentConfig = this.loadConfig()
      const nextProvider = this.sanitizeProvider(
        updates.apiProvider ?? currentConfig.apiProvider
      )

      updates.apiProvider = nextProvider

      if (updates.model) {
        updates.model = this.sanitizeModel(updates.model, nextProvider)
      } else if (
        updates.apiProvider &&
        updates.apiProvider !== currentConfig.apiProvider
      ) {
        updates.model = this.getDefaultModel(nextProvider)
      }

      const newConfig = { ...currentConfig, ...updates }
      this.saveConfig(newConfig)

      if (
        updates.apiProvider !== undefined ||
        updates.apiKey !== undefined ||
        updates.model !== undefined
      ) {
        this.emit("config-updated", newConfig)
      }

      return newConfig
    } catch (error) {
      console.error("Error updating config:", error)
      return this.defaultConfig
    }
  }

  public hasApiKey(): boolean {
    const config = this.loadConfig()
    return !!config.apiKey && config.apiKey.trim().length > 0
  }

  public getOpacity(): number {
    const config = this.loadConfig()
    return config.opacity !== undefined ? config.opacity : 1.0
  }

  public async testApiKey(
    apiKey: string
  ): Promise<{ valid: boolean; error?: string }> {
    try {
      const openai = new OpenAI({ apiKey })
      await openai.responses.create({
        model: OPENAI_DEFAULT_MODEL,
        input: "Reply with OK.",
        max_output_tokens: 5,
      })
      return { valid: true }
    } catch (error: any) {
      if (error.status === 401) {
        return { valid: false, error: "Invalid API key." }
      } else if (error.status === 429) {
        return {
          valid: false,
          error:
            "OpenAI returned 429. This usually means the project behind this key has no billing/credits yet or has hit a rate limit.",
        }
      }
      return { valid: false, error: error.message || "Unknown error." }
    }
  }
}

export const configHelper = new ConfigHelper()
