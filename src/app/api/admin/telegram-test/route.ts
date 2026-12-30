import { NextResponse } from "next/server";
import { isAdminAuthenticated } from "@/lib/admin-auth";
import { testarConexaoTelegram } from "@/lib/telegram";

export const runtime = "nodejs";

export async function POST() {
  const authenticated = await isAdminAuthenticated();
  if (!authenticated) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  const result = await testarConexaoTelegram();
  return NextResponse.json(result, { status: result.ok ? 200 : 500 });
}
