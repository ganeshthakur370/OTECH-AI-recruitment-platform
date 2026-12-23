import { config } from "../config";

import type { GoogleGenAI } from "@google/genai" with {
  "resolution-mode": "import",
};
type GenAIClient = GoogleGenAI;
let cachedClient: { apiKey: string; client: GenAIClient } | null = null;

async function getGeminiClient(): Promise<GenAIClient> {
  if (!config.gemini.apiKey) {
    throw new Error("GEMINI_API_KEY is not configured");
  }
  if (!cachedClient || cachedClient.apiKey !== config.gemini.apiKey) {
    const { GoogleGenAI } = await import("@google/genai");
    cachedClient = {
      apiKey: config.gemini.apiKey,
      client: new GoogleGenAI({ apiKey: config.gemini.apiKey }),
    };
  }
  return cachedClient.client;
}

export async function generateWithGeminiRetry<T>(
  operation: () => Promise<T>,
  attempts = 2,
  timeoutMs = 20_000,
): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([
        operation(),
        new Promise<T>((_resolve, reject) => {
          timeout = setTimeout(
            () => reject(new Error("Gemini request timed out")),
            timeoutMs,
          );
        }),
      ]);
    } catch (error) {
      lastError = error;
      if (attempt + 1 < attempts)
        await new Promise((resolve) => setTimeout(resolve, 300 * 2 ** attempt));
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }
  throw lastError instanceof Error
    ? lastError
    : new Error("Gemini request failed");
}

export async function generateGeminiText(
  prompt: string,
  attempts = 2,
  timeoutMs = 20_000,
): Promise<string> {
  const client = await getGeminiClient();
  const response = await generateWithGeminiRetry(
    () =>
      client.models.generateContent({
        model: config.gemini.model,
        contents: prompt,
      }),
    attempts,
    timeoutMs,
  );
  return response.text ?? "";
}

export async function generateGeminiWebSearch(
  prompt: string,
  attempts = 1,
  timeoutMs = 45_000,
): Promise<{ text: string; sources: Array<{ title: string; uri: string }> }> {
  const client = await getGeminiClient();
  const response = await generateWithGeminiRetry(
    () =>
      client.models.generateContent({
        model: config.gemini.model,
        contents: prompt,
        config: { tools: [{ googleSearch: {} }] },
      }),
    attempts,
    timeoutMs,
  );
  const groundingChunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const sources = groundingChunks
    .flatMap((chunk) => {
      const web = chunk.web;
      return web?.uri
        ? [{ title: web.title?.trim() || web.uri, uri: web.uri }]
        : [];
    })
    .filter(
      (source, index, all) =>
        all.findIndex((item) => item.uri === source.uri) === index,
    )
    .slice(0, 8);
  return { text: response.text ?? "", sources };
}

export async function generateGeminiJson<T>(
  prompt: string,
  responseJsonSchema: Record<string, unknown>,
  attempts = 2,
  timeoutMs = 20_000,
): Promise<T> {
  const client = await getGeminiClient();
  const response = await generateWithGeminiRetry(
    () =>
      client.models.generateContent({
        model: config.gemini.model,
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseJsonSchema,
          temperature: 0.15,
        },
      }),
    attempts,
    timeoutMs,
  );
  const text = response.text?.trim();
  if (!text) throw new Error("Gemini returned an empty structured response");
  return JSON.parse(
    text
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim(),
  ) as T;
}

export async function transcribeGeminiAudio(
  audio: Buffer,
  mimeType: string,
  attempts = 2,
  timeoutMs = 60_000,
): Promise<string> {
  const client = await getGeminiClient();
  const response = await generateWithGeminiRetry(
    () =>
      client.models.generateContent({
        model: config.gemini.model,
        contents: [
          {
            role: "user",
            parts: [
              { inlineData: { mimeType, data: audio.toString("base64") } },
              {
                text: "Transcribe every clearly audible spoken word in this recording. Return only the transcript, without labels, commentary, or answers. Preserve the original language, names, numbers, and natural wording. Do not summarize, translate, or invent speech. If no intelligible speech is present, return an empty response.",
              },
            ],
          },
        ],
        config: { temperature: 0 },
      }),
    attempts,
    timeoutMs,
  );
  return response.text?.trim() ?? "";
}
