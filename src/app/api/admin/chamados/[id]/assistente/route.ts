import { NextRequest } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import {
  buildAdminAssistantSystemInstruction,
  generateChatStreamWithFallback,
  getGeminiClient,
} from "@/lib/gemini";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { Chamado, ChatMessage } from "@/types/chamado";

export const runtime = "nodejs";
export const maxDuration = 60;

const PROMPT_SUGESTAO_INICIAL = `Analise este chamado escalonado e apresente um guia prático de resolução para o atendente interno da Senasp, estruturado exatamente assim:

1. **Diagnóstico Técnico:** o que está acontecendo e qual camada está bloqueando (CAD Configurações, Barramento/Kong, Certificado/mTLS, IP ou Payload do integrador).
2. **Checklist de Ações Internas (Equipe Senasp):** passo a passo objetivo do que o atendente deve verificar/executar agora nos sistemas internos.
3. **Se faltarem dados ou a correção for do integrador:** o que solicitar objetivamente ao órgão.

Seja direto, técnico e prático.`;

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const action = body?.action === "gerar_inicial" ? "gerar_inicial" : "perguntar";
    const userPrompt =
      action === "gerar_inicial"
        ? PROMPT_SUGESTAO_INICIAL
        : String(body?.prompt || "").trim().slice(0, 6000);

    if (!userPrompt) {
      return Response.json(
        { error: "Digite uma pergunta para o assistente interno." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data: chamado, error: fetchError } = await supabase
      .from("chamados")
      .select("*")
      .eq("id", id)
      .single();

    if (fetchError || !chamado) {
      return Response.json(
        { error: "Chamado não encontrado." },
        { status: 404 }
      );
    }

    const typedChamado = chamado as Chamado;
    const existingHistory: ChatMessage[] = Array.isArray(
      typedChamado.historico_assistente_admin
    )
      ? typedChamado.historico_assistente_admin
      : [];

    const nowIso = new Date().toISOString();
    const userMessageToSave: ChatMessage = {
      role: "user",
      content:
        action === "gerar_inicial"
          ? "Gerar sugestão de resolução técnica para este chamado."
          : userPrompt,
      timestamp: nowIso,
    };

    const contents = [
      ...existingHistory.slice(-20).map((m) => ({
        role: m.role,
        parts: [{ text: m.content }],
      })),
      {
        role: "user" as const,
        parts: [{ text: userPrompt }],
      },
    ];

    const ai = getGeminiClient();
    const systemInstruction = buildAdminAssistantSystemInstruction(typedChamado);

    const streamResult = await generateChatStreamWithFallback(
      ai,
      contents,
      systemInstruction
    );

    const encoder = new TextEncoder();
    let fullResponseText = "";

    const readableStream = new ReadableStream({
      async start(controller) {
        try {
          for await (const chunk of streamResult) {
            const text = chunk.text;
            if (text) {
              fullResponseText += text;
              controller.enqueue(encoder.encode(text));
            }
          }

          // Persiste a conversa interna no Supabase ao final do streaming
          if (fullResponseText.trim()) {
            const updatedHistory: ChatMessage[] = [
              ...existingHistory,
              userMessageToSave,
              {
                role: "model",
                content: fullResponseText.trim(),
                timestamp: new Date().toISOString(),
              },
            ];

            const { error: updateErr } = await supabase
              .from("chamados")
              .update({ historico_assistente_admin: updatedHistory })
              .eq("id", id);

            if (updateErr) {
              console.error(
                "Erro ao salvar historico_assistente_admin no Supabase:",
                updateErr
              );
            }
          }

          controller.close();
        } catch (err) {
          console.error("Erro no streaming do assistente admin:", err);
          controller.enqueue(
            encoder.encode(
              "\n\n⚠️ Ocorreu uma interrupção ao gerar a orientação. Tente novamente."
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
    console.error("Erro em POST /api/admin/chamados/[id]/assistente:", err);
    return Response.json(
      { error: "Não foi possível consultar o assistente interno no momento." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return Response.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("chamados")
      .update({ historico_assistente_admin: [] })
      .eq("id", id);

    if (error) {
      return Response.json(
        { error: "Erro ao limpar histórico interno." },
        { status: 500 }
      );
    }

    return Response.json({ ok: true }, { status: 200 });
  } catch (err) {
    console.error("Erro em DELETE /api/admin/chamados/[id]/assistente:", err);
    return Response.json(
      { error: "Erro interno ao limpar histórico." },
      { status: 500 }
    );
  }
}
