import crypto from "crypto";
import { NextRequest } from "next/server";
import { gerarResumoChamado } from "@/lib/gemini";
import { sanitizeMessages, sanitizeSensitiveText } from "@/lib/sanitize";
import { getSupabaseAdmin } from "@/lib/supabase";
import { notificarTelegramNovoChamado } from "@/lib/telegram";
import type { ChamadoAmbiente, ChatMessage } from "@/types/chamado";

export const runtime = "nodejs";
export const maxDuration = 60;

function gerarProtocolo(): string {
  const ano = new Date().getFullYear();
  const num = crypto.randomInt(1000, 9999);
  const sufixo = crypto.randomBytes(1).toString("hex").toUpperCase();
  return `CAD-${ano}-${num}${sufixo}`;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();

    const nomeResponsavel = String(body?.nome_responsavel || "").trim();
    const orgaoUf = String(body?.orgao_uf || "").trim();
    const email = String(body?.email || "").trim();
    const ambiente = String(body?.ambiente || "").trim() as ChamadoAmbiente;
    const ipPublico = String(body?.ip_publico || "").trim() || null;
    const kongRequestId = String(body?.kong_request_id || "").trim() || null;
    const observacaoAdicional = String(body?.observacao_adicional || "").trim();
    const historicoRaw = Array.isArray(body?.historico_chat)
      ? (body.historico_chat as ChatMessage[])
      : [];

    if (!nomeResponsavel || !orgaoUf || !email) {
      return Response.json(
        {
          error:
            "Preencha os campos obrigatórios: Nome do Responsável, Órgão/UF e E-mail.",
        },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json(
        { error: "Informe um endereço de e-mail válido." },
        { status: 400 }
      );
    }

    if (ambiente !== "Treinamento" && ambiente !== "Produção") {
      return Response.json(
        { error: "Ambiente deve ser 'Treinamento' ou 'Produção'." },
        { status: 400 }
      );
    }

    // Mascara segredos (tokens, client_secret, chaves privadas) antes de persistir
    const historicoSanitizado = sanitizeMessages(historicoRaw);
    if (observacaoAdicional) {
      historicoSanitizado.push({
        role: "user",
        content: `[Observação adicional no escalonamento]: ${sanitizeSensitiveText(observacaoAdicional)}`,
        timestamp: new Date().toISOString(),
      });
    }

    // Gera resumo automático via Gemini
    const resumoIa = await gerarResumoChamado(historicoSanitizado, {
      ambiente,
      kongRequestId: kongRequestId || undefined,
      orgaoUf,
    });

    const supabase = getSupabaseAdmin();

    // Tenta inserir com protocolo único (retry em caso raríssimo de colisão)
    let protocolo = gerarProtocolo();
    let inserted = null;
    let lastError = null;

    for (let attempt = 0; attempt < 3; attempt++) {
      const { data, error } = await supabase
        .from("chamados")
        .insert({
          protocolo,
          nome_responsavel: nomeResponsavel,
          orgao_uf: orgaoUf,
          email,
          ambiente,
          ip_publico: ipPublico,
          kong_request_id: kongRequestId,
          resumo_ia: resumoIa,
          historico_chat: historicoSanitizado,
          status: "Aberto",
        })
        .select("protocolo, status, resumo_ia, created_at")
        .single();

      if (!error && data) {
        inserted = data;
        break;
      }

      lastError = error;
      if (error?.code === "23505") {
        protocolo = gerarProtocolo();
        continue;
      }
      break;
    }

    if (!inserted) {
      console.error("Erro ao salvar chamado no Supabase:", lastError);
      return Response.json(
        {
          error:
            "Erro ao registrar o chamado no banco de dados. Verifique a configuração do Supabase.",
        },
        { status: 500 }
      );
    }

    // Notifica o Bot do Telegram da equipe Senasp (sem bloquear o retorno em caso de falha)
    await notificarTelegramNovoChamado({
      protocolo: inserted.protocolo,
      nomeResponsavel,
      orgaoUf,
      email,
      ambiente,
      ipPublico,
      kongRequestId,
      resumoIa: inserted.resumo_ia,
    });

    return Response.json(inserted, { status: 201 });
  } catch (err) {
    console.error("Erro em POST /api/chamados:", err);
    return Response.json(
      { error: "Não foi possível registrar o chamado no momento." },
      { status: 500 }
    );
  }
}
