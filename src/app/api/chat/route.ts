import { NextRequest } from "next/server";
import {
  buildSystemInstruction,
  GEMINI_MODEL,
  getGeminiClient,
} from "@/lib/gemini";
import type { ChatMessage } from "@/types/chamado";

export const runtime = "nodejs";
export const maxDuration = 60;

const MAX_MESSAGES = 30;
const MAX_MESSAGE_LENGTH = 12000;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const rawMessages = body?.messages as ChatMessage[] | undefined;

    if (!Array.isArray(rawMessages) || rawMessages.length === 0) {
      return Response.json(
        { error: "Envie ao menos uma mensagem para iniciar o diagnóstico." },
        { status: 400 }
      );
    }

    const messages = rawMessages
      .slice(-MAX_MESSAGES)
      .filter(
        (m) =>
          (m.role === "user" || m.role === "model") &&
          typeof m.content === "string" &&
          m.content.trim().length > 0
      )
      .map((m) => ({
        role: m.role,
        parts: [{ text: m.content.slice(0, MAX_MESSAGE_LENGTH) }],
      }));

    if (messages.length === 0) {
      return Response.json(
        { error: "Nenhuma mensagem válida encontrada." },
        { status: 400 }
      );
    }

    const ai = getGeminiClient();
    const systemInstruction = buildSystemInstruction();

    const streamResult = await ai.models.generateContentStream({
      model: GEMINI_MODEL,
      contents: messages,
      config: {
        systemInstruction,
        temperature: 0.25,
      },
    });

    const encoder = new TextEncoder();

    const readableStream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of streamResult) {
            const text = chunk.text;
            if (text) {
              controller.enqueue(encoder.encode(text));
            }
          }
          controller.close();
        } catch (err) {
          console.error("Erro durante streaming do Gemini:", err);
          controller.enqueue(
            encoder.encode(
              "\n\n⚠️ Ocorreu uma interrupção na resposta da IA. Tente enviar novamente."
            )
          );
          controller.close();
        }
      },
    });

    return new Response(readableStream, {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-cache, no-transform",
      },
    });
  } catch (err) {
    console.error("Erro em POST /api/chat:", err);
    const message =
      err instanceof Error && err.message.includes("GEMINI_API_KEY")
        ? "A chave GEMINI_API_KEY não está configurada no servidor."
        : "Não foi possível processar o diagnóstico no momento. Tente novamente.";
    return Response.json({ error: message }, { status: 500 });
  }
}
