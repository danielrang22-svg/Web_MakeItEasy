import prisma from "@/lib/prisma";
import { decryptSecret } from "@/lib/ai/crypto";

const PROVIDER_BASE_URLS: Record<string, string | undefined> = {
  openai: undefined,
  deepseek: "https://api.deepseek.com",
  gemini: "https://generativelanguage.googleapis.com/v1beta/openai/",
  openrouter: "https://openrouter.ai/api/v1",
};

export interface ResolvedAiConnection {
  apiKey: string;
  proveedor: string;
  modelo: string;
  baseURL?: string;
}

export function compactAiText(text: string, maxChars = 14000): string {
  if (!text) return "";
  const compacted = text
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]{2,}/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return compacted.length > maxChars ? compacted.slice(0, maxChars) : compacted;
}

export function isPlaceholderApiKey(key?: string | null): boolean {
  if (!key) return true;
  const upper = key.trim().toUpperCase();
  return (
    upper.length < 10 ||
    upper.includes("COLOCA") ||
    upper.includes("AQUI_TU_API_KEY") ||
    upper.startsWith("SK-COLOCA")
  );
}

/**
 * Resolves the active AI connection from:
 * 1) Active Agent's linked AiConnection
 * 2) Any valid AiConnection in DB (DeepSeek, OpenAI, Gemini, OpenRouter, etc.)
 * 3) process.env.OPENAI_API_KEY fallback
 */
export async function resolveActiveAiConnection(
  defaultModel = "gpt-4o-mini"
): Promise<ResolvedAiConnection | null> {
  const activeAgent = await prisma.agent.findFirst({
    where: { activo: true },
    include: { conexion: true },
  });

  const activeKey = decryptSecret(activeAgent?.conexion?.apiKey);
  const conn =
    (activeAgent?.conexion && activeKey && !isPlaceholderApiKey(activeKey)
      ? activeAgent.conexion
      : null) || (await prisma.aiConnection.findFirst());

  const plainKey = decryptSecret(conn?.apiKey);
  if (conn && plainKey && !isPlaceholderApiKey(plainKey)) {
    const proveedor = conn.proveedor || "openai";
    return {
      apiKey: plainKey.trim(),
      proveedor,
      modelo: conn.modelo || defaultModel,
      baseURL: conn.baseUrl || PROVIDER_BASE_URLS[proveedor],
    };
  }

  const envKey = process.env.OPENAI_API_KEY?.trim();
  if (envKey && !isPlaceholderApiKey(envKey)) {
    return {
      apiKey: envKey,
      proveedor: "openai",
      modelo: defaultModel,
    };
  }

  return null;
}
