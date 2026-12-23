import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getSupabaseAdmin } from "@/lib/supabase";
import type { ChamadoStatus } from "@/types/chamado";

export const runtime = "nodejs";

const VALID_STATUSES: ChamadoStatus[] = ["Aberto", "Em Análise", "Resolvido"];

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const { id } = await context.params;
    const body = await req.json();

    const status = body?.status as ChamadoStatus | undefined;
    const respostaOficial =
      typeof body?.resposta_oficial === "string"
        ? body.resposta_oficial.trim()
        : undefined;

    if (status && !VALID_STATUSES.includes(status)) {
      return NextResponse.json(
        { error: "Status inválido. Use: Aberto, Em Análise ou Resolvido." },
        { status: 400 }
      );
    }

    const updatePayload: Record<string, unknown> = {};
    if (status) updatePayload.status = status;
    if (respostaOficial !== undefined) {
      updatePayload.resposta_oficial = respostaOficial || null;
      if (respostaOficial) {
        updatePayload.respondido_em = new Date().toISOString();
      }
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json(
        { error: "Nenhuma alteração enviada." },
        { status: 400 }
      );
    }

    const supabase = getSupabaseAdmin();
    const { data, error } = await supabase
      .from("chamados")
      .update(updatePayload)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      console.error("Erro ao atualizar chamado:", error);
      return NextResponse.json(
        { error: "Erro ao atualizar chamado no Supabase." },
        { status: 500 }
      );
    }

    return NextResponse.json({ chamado: data }, { status: 200 });
  } catch (err) {
    console.error("Erro em PATCH /api/admin/chamados/[id]:", err);
    return NextResponse.json(
      { error: "Erro interno ao atualizar chamado." },
      { status: 500 }
    );
  }
}
