import { NextRequest } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ protocolo: string }> }
) {
  try {
    const { protocolo: rawProtocolo } = await context.params;
    const protocolo = decodeURIComponent(rawProtocolo || "")
      .trim()
      .toUpperCase();

    if (!protocolo || protocolo.length < 6) {
      return Response.json(
        { error: "Informe um número de protocolo válido (ex.: CAD-2026-1234A1)." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("chamados")
      .select(
        "protocolo, orgao_uf, ambiente, status, resumo_ia, resposta_oficial, respondido_em, created_at, updated_at"
      )
      .ilike("protocolo", protocolo)
      .maybeSingle();

    if (error) {
      console.error("Erro ao consultar protocolo:", error);
      return Response.json(
        { error: "Erro ao consultar protocolo no banco de dados." },
        { status: 500 }
      );
    }

    if (!data) {
      return Response.json(
        { error: `Protocolo "${protocolo}" não encontrado.` },
        { status: 404 }
      );
    }

    return Response.json(data, { status: 200 });
  } catch (err) {
    console.error("Erro em GET /api/chamados/[protocolo]:", err);
    return Response.json(
      { error: "Erro interno ao consultar o protocolo." },
      { status: 500 }
    );
  }
}
