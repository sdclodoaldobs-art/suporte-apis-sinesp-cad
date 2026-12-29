import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Rota leve acionada pelo Vercel Cron (segundas e quintas às 09:00 UTC)
 * para manter o projeto gratuito do Supabase ativo e evitar pausa por inatividade.
 * Não expõe nenhum dado dos chamados.
 */
export async function GET() {
  try {
    const supabase = getSupabaseAdmin();
    const { error } = await supabase
      .from("chamados")
      .select("id", { head: true, count: "exact" });

    if (error) {
      console.error("Keepalive Supabase erro:", error);
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { ok: true, timestamp: new Date().toISOString() },
      { status: 200 }
    );
  } catch (err) {
    console.error("Erro em GET /api/keepalive:", err);
    return NextResponse.json(
      { ok: false, error: "Erro interno no keepalive." },
      { status: 500 }
    );
  }
}
