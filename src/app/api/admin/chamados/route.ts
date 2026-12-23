import { NextRequest, NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { getSupabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get("status")?.trim() || "";
    const q = searchParams.get("q")?.trim() || "";

    const supabase = getSupabaseAdmin();
    let query = supabase
      .from("chamados")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(200);

    if (status && ["Aberto", "Em Análise", "Resolvido"].includes(status)) {
      query = query.eq("status", status);
    }

    if (q) {
      const escaped = q.replace(/[%_,()]/g, "");
      if (escaped) {
        query = query.or(
          `protocolo.ilike.%${escaped}%,orgao_uf.ilike.%${escaped}%,nome_responsavel.ilike.%${escaped}%,kong_request_id.ilike.%${escaped}%`
        );
      }
    }

    const { data, error } = await query;

    if (error) {
      console.error("Erro ao listar chamados:", error);
      return NextResponse.json(
        { error: "Erro ao buscar chamados no Supabase." },
        { status: 500 }
      );
    }

    return NextResponse.json({ chamados: data || [] }, { status: 200 });
  } catch (err) {
    console.error("Erro em GET /api/admin/chamados:", err);
    return NextResponse.json(
      { error: "Erro interno ao listar chamados." },
      { status: 500 }
    );
  }
}
