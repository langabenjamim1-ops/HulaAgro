type GeminiPart = {
  text?: string
  inlineData?: { mimeType: string; data: string }
  functionCall?: { name: string; args?: Record<string, unknown>; id?: string }
  functionResponse?: { name: string; response: Record<string, unknown>; id?: string }
}

export type GeminiContent = {
  role: 'user' | 'model'
  parts: GeminiPart[]
}

type GeminiOptions = {
  systemInstruction?: string
  tools?: Array<Record<string, unknown>>
  maxOutputTokens?: number
  responseMimeType?: string
  model?: string
  fallbackModels?: string[]
  timeoutMs?: number
}

export type GeminiCandidate = {
  content?: GeminiContent
  finishReason?: string
}

class GeminiRequestError extends Error {
  constructor(message: string, readonly retryable: boolean) {
    super(message)
    this.name = 'GeminiRequestError'
  }
}

export async function generateGeminiContent(
  contents: GeminiContent[],
  options: GeminiOptions = {},
): Promise<GeminiCandidate> {
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) throw new Error('GEMINI_API_KEY not configured')

  const models = [options.model ?? 'gemini-3.8-flash', ...(options.fallbackModels ?? [])]
  let lastError: unknown

  for (let index = 0; index < models.length; index++) {
    const model = models[index]
    const controller = new AbortController()
    const timeout = options.timeoutMs ? setTimeout(() => controller.abort(), options.timeoutMs) : undefined

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          body: JSON.stringify({
            contents,
            ...(options.systemInstruction
              ? { systemInstruction: { parts: [{ text: options.systemInstruction }] } }
              : {}),
            ...(options.tools ? { tools: options.tools } : {}),
            generationConfig: {
              maxOutputTokens: options.maxOutputTokens ?? 1024,
              ...(options.responseMimeType ? { responseMimeType: options.responseMimeType } : {}),
            },
          }),
          cache: 'no-store',
          signal: controller.signal,
        },
      )

      let result: { candidates?: GeminiCandidate[]; error?: { message?: string } } | null = null
      try {
        result = await response.json()
      } catch {
        if (controller.signal.aborted) {
          throw new GeminiRequestError(`Gemini request timed out after ${options.timeoutMs} ms`, true)
        }
        if (response.ok) throw new GeminiRequestError('Gemini returned an invalid response.', true)
      }

      if (!response.ok) {
        const retryable = response.status === 408 || response.status === 429 || response.status >= 500
        throw new GeminiRequestError(
          `Gemini API request failed: ${result?.error?.message || `HTTP ${response.status}`}`,
          retryable,
        )
      }

      return result?.candidates?.[0] ?? { content: { role: 'model', parts: [] } }
    } catch (error) {
      const cause = error instanceof Error
        ? error
        : new Error('Unknown Gemini request error')
      lastError = cause

      if (!(cause instanceof GeminiRequestError)) {
        const message = controller.signal.aborted
          ? `Gemini request timed out after ${options.timeoutMs} ms`
          : `Gemini network request failed: ${cause.message}`
        lastError = new GeminiRequestError(message, true)
      }

      if (!(lastError instanceof GeminiRequestError) || !lastError.retryable || index === models.length - 1) {
        throw lastError
      }

      console.warn(`[gemini] ${model} unavailable; trying fallback model ${models[index + 1]}.`)
    } finally {
      if (timeout) clearTimeout(timeout)
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Gemini request failed')
}

export function toGeminiContents(messages: Array<{ role: string; content: unknown }>): GeminiContent[] {
  return messages
    .filter((message) => ['user', 'assistant', 'model'].includes(message.role))
    .map((message) => ({
      role: message.role === 'user' ? 'user' : 'model',
      parts: [{ text: typeof message.content === 'string' ? message.content : JSON.stringify(message.content ?? '') }],
    }))
}

export function getGeminiText(candidate: GeminiCandidate): string {
  return candidate.content?.parts
    ?.map((part) => part.text)
    .filter((text): text is string => Boolean(text))
    .join('\n') ?? ''
}
