import fs from "node:fs"
import { IProcessingHelperDeps } from "./main"
import { OpenAI } from "openai"
import {
  configHelper,
  GEMINI_FREE_MODEL,
  OPENAI_DEFAULT_MODEL,
} from "./ConfigHelper"

export interface ChatMessage {
  role: "user" | "assistant"
  content: string
  imageData?: string
}

export class ProcessingHelper {
  private deps: IProcessingHelperDeps
  private openai: OpenAI | null = null
  private answerAbort: AbortController | null = null
  private chatAbort: AbortController | null = null
  private chatHistory: ChatMessage[] = []
  private lastChatResponseId: string | null = null

  constructor(deps: IProcessingHelperDeps) {
    this.deps = deps
    this.initClient()
    configHelper.on("config-updated", () => this.initClient())
  }

  private initClient(): void {
    const config = configHelper.loadConfig()
    if (config.apiProvider === "openai" && config.apiKey) {
      this.openai = new OpenAI({
        apiKey: config.apiKey,
        timeout: 60000,
        maxRetries: 2,
      })
    } else {
      this.openai = null
    }
  }

  private getAnswerSystemPrompt(): string {
    return `You are a concise exam assistant. You will be shown a screenshot of a quiz or exam question.

Your job:
- Identify the question type (multiple choice, true/false, fill-in-the-blank, short answer, open-ended, etc.)
- Provide the correct answer CONCISELY
- If the screenshot does not contain a clear exam/quiz question (e.g. it shows a desktop, browser, or unrelated content), reply with a single sentence like "No question detected — screenshot shows [brief description]." Do NOT guess or fabricate a question
- For multiple choice: state the letter and brief explanation (1-2 sentences)
- For true/false: state True or False with a brief reason
- For fill-in-the-blank: state the answer
- For open-ended: provide a clear, concise answer (3-5 sentences max)

Be direct. No preamble. Start with the answer.`
  }

  private getChatSystemPrompt(): string {
    return `You are a helpful exam assistant. Answer questions clearly and concisely. 
When given exam questions, provide the correct answer with a brief explanation.
For multiple choice, always state which letter/option is correct.
Keep responses focused and to the point.`
  }

  private getConfiguredModel(): string {
    const config = configHelper.loadConfig()
    return (
      config.model ||
      (config.apiProvider === "gemini"
        ? GEMINI_FREE_MODEL
        : OPENAI_DEFAULT_MODEL)
    )
  }

  private buildUserInput(text: string, imageData?: string) {
    const content: Array<
      | { type: "input_text"; text: string }
      | { type: "input_image"; image_url: string; detail: "auto" }
    > = [{ type: "input_text", text }]

    if (imageData) {
      content.push({
        type: "input_image",
        image_url: `data:image/png;base64,${imageData}`,
        detail: "auto",
      })
    }

    return [{ role: "user" as const, content }]
  }

  private formatOpenAIError(error: any): string {
    if (error?.status === 429) {
      return "OpenAI returned 429. This usually means the project behind this key has no billing/credits yet, has hit a rate limit, or does not have access to the selected model."
    }

    if (error?.status === 401) {
      return "OpenAI rejected the API key. Check that the key was copied correctly and belongs to the project you expect."
    }

    if (error?.status === 403) {
      return "This OpenAI project is not allowed to use the selected model."
    }

    return error?.message || "Failed to get response."
  }

  private formatGeminiError(status: number, message?: string): string {
    if (status === 400) {
      return message || "Gemini rejected the request."
    }

    if (status === 401 || status === 403) {
      return "Gemini rejected the API key."
    }

    if (status === 429) {
      return "Gemini rate limit reached for the free tier. Try again in a bit."
    }

    return message || "Failed to get response."
  }

  private extractGeminiText(payload: any): string {
    const parts = payload?.candidates?.[0]?.content?.parts
    if (!Array.isArray(parts)) return ""

    return parts
      .map((part) => (typeof part?.text === "string" ? part.text : ""))
      .filter(Boolean)
      .join("")
      .trim()
  }

  private buildGeminiParts(text: string, imageData?: string) {
    const parts: Array<
      | { text: string }
      | { inline_data: { mime_type: string; data: string } }
    > = [{ text }]

    if (imageData) {
      parts.push({
        inline_data: {
          mime_type: "image/png",
          data: imageData,
        },
      })
    }

    return parts
  }

  private async createGeminiContent(
    systemPrompt: string,
    contents: Array<{
      role: "user" | "model"
      parts: Array<{
        text?: string
        inline_data?: { mime_type: string; data: string }
      }>
    }>,
    maxOutputTokens: number,
    signal: AbortSignal
  ): Promise<string> {
    const config = configHelper.loadConfig()
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${this.getConfiguredModel()}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": config.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: systemPrompt }],
          },
          contents,
          generationConfig: {
            maxOutputTokens: maxOutputTokens,
          },
        }),
        signal,
      }
    )

    const payload = await response.json().catch(() => ({}))

    if (!response.ok) {
      throw new Error(
        this.formatGeminiError(
          response.status,
          payload?.error?.message || payload?.message
        )
      )
    }

    return this.extractGeminiText(payload) || "No response."
  }

  public async processScreenshotForAnswer(): Promise<void> {
    const mainWindow = this.deps.getMainWindow()
    if (!mainWindow) return

    if (this.answerAbort) {
      this.answerAbort.abort()
      this.answerAbort = null
    }

    const config = configHelper.loadConfig()

    if (!config.apiKey) {
      mainWindow.webContents.send(
        "answer-error",
        "API key not configured. Open settings with Cmd+S."
      )
      return
    }

    const queue = this.deps.getScreenshotQueue()
    if (!queue || queue.length === 0) {
      mainWindow.webContents.send("answer-error", "No screenshot captured.")
      return
    }

    const latest = queue[queue.length - 1]
    if (!fs.existsSync(latest)) {
      mainWindow.webContents.send("answer-error", "Screenshot file not found.")
      return
    }

    mainWindow.webContents.send("answer-loading")

    try {
      this.answerAbort = new AbortController()
      const imageData = fs.readFileSync(latest).toString("base64")
      let answer = "No response."

      if (config.apiProvider === "gemini") {
        answer = await this.createGeminiContent(
          this.getAnswerSystemPrompt(),
          [
            {
              role: "user",
              parts: this.buildGeminiParts(
                "Answer the exam question shown in this screenshot.",
                imageData
              ),
            },
          ],
          2000,
          this.answerAbort.signal
        )
      } else {
        if (!this.openai) {
          throw new Error("OpenAI client not initialized.")
        }

        const response = await this.openai.responses.create(
          {
            model: this.getConfiguredModel(),
            instructions: this.getAnswerSystemPrompt(),
            input: this.buildUserInput(
              "Answer the exam question shown in this screenshot.",
              imageData
            ),
            max_output_tokens: 2000,
            reasoning: { effort: "low" },
          },
          { signal: this.answerAbort.signal }
        )

        answer = response.output_text || "No response."
      }

      mainWindow.webContents.send("answer-result", answer)
    } catch (error: any) {
      if (error.name === "AbortError") return
      mainWindow.webContents.send(
        "answer-error",
        error.message || this.formatOpenAIError(error)
      )
    } finally {
      this.answerAbort = null
    }
  }

  public async sendChatMessage(
    text: string,
    imageData?: string
  ): Promise<void> {
    const mainWindow = this.deps.getMainWindow()
    if (!mainWindow) return

    const config = configHelper.loadConfig()

    if (!config.apiKey) {
      mainWindow.webContents.send("chat-error", "API key not configured.")
      return
    }

    const normalizedText =
      text.trim() ||
      (imageData ? "Please use the attached screenshot as context." : "")

    this.chatHistory.push({ role: "user", content: normalizedText, imageData })
    mainWindow.webContents.send("chat-loading")

    try {
      this.chatAbort = new AbortController()
      let reply = "No response."

      if (config.apiProvider === "gemini") {
        const contents = this.chatHistory.map((msg) => ({
          role: (msg.role === "assistant" ? "model" : "user") as
            | "model"
            | "user",
          parts: this.buildGeminiParts(msg.content, msg.imageData),
        }))

        reply = await this.createGeminiContent(
          this.getChatSystemPrompt(),
          contents,
          3000,
          this.chatAbort.signal
        )
        this.lastChatResponseId = null
      } else {
        if (!this.openai) {
          throw new Error("OpenAI client not initialized.")
        }

        const response = await this.openai.responses.create(
          {
            model: this.getConfiguredModel(),
            instructions: this.getChatSystemPrompt(),
            input: this.buildUserInput(normalizedText, imageData),
            previous_response_id: this.lastChatResponseId,
            max_output_tokens: 3000,
            reasoning: { effort: "low" },
          },
          { signal: this.chatAbort.signal }
        )

        reply = response.output_text || "No response."
        this.lastChatResponseId = response.id
      }

      this.chatHistory.push({ role: "assistant", content: reply })
      mainWindow.webContents.send("chat-response", reply)
    } catch (error: any) {
      if (error.name === "AbortError") return
      mainWindow.webContents.send(
        "chat-error",
        error.message || this.formatOpenAIError(error)
      )
    } finally {
      this.chatAbort = null
    }
  }

  public clearChatHistory(): void {
    this.chatHistory = []
    this.lastChatResponseId = null
  }

  public cancelOngoingRequests(): void {
    if (this.answerAbort) {
      this.answerAbort.abort()
      this.answerAbort = null
    }
    if (this.chatAbort) {
      this.chatAbort.abort()
      this.chatAbort = null
    }
  }
}
