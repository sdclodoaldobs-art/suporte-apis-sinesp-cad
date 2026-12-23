import type { ChamadoAmbiente } from "@/types/chamado";

interface NovoChamadoTelegramPayload {
  protocolo: string;
  nomeResponsavel: string;
  orgaoUf: string;
  email: string;
  ambiente: ChamadoAmbiente;
  ipPublico: string | null;
  kongRequestId: string | null;
  resumoIa: string;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/**
 * Envia notificação formatada para o Bot do Telegram da equipe Senasp
 * sempre que um novo chamado for escalonado.
 * Suporta múltiplos chat_ids separados por vírgula em TELEGRAM_CHAT_ID.
 * Nunca lança exceção para fora (não bloqueia a geração do protocolo).
 */
export async function notificarTelegramNovoChamado(
  dados: NovoChamadoTelegramPayload
): Promise<void> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatIdsRaw = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!botToken || !chatIdsRaw) {
    return;
  }

  const chatIds = chatIdsRaw
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);

  if (chatIds.length === 0) return;

  const appUrl = (
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "https://suporte-apis-sinesp-cad.vercel.app")
  ).replace(/\/$/, "");

  const ambienteBadge =
    dados.ambiente === "Produção" ? "🔴 PRODUÇÃO" : "🔵 Treinamento";

  const resumoCurto =
    dados.resumoIa.length > 700
      ? `${dados.resumoIa.slice(0, 697)}...`
      : dados.resumoIa;

  const linhas = [
    `🚨 <b>Novo Chamado — Suporte APIs SINESP CAD</b>`,
    ``,
    `📌 <b>Protocolo:</b> <code>${escapeHtml(dados.protocolo)}</code>`,
    `🌐 <b>Ambiente:</b> ${ambienteBadge}`,
    `🏛️ <b>Órgão/UF:</b> ${escapeHtml(dados.orgaoUf)}`,
    `👤 <b>Responsável:</b> ${escapeHtml(dados.nomeResponsavel)}`,
    `✉️ <b>E-mail:</b> ${escapeHtml(dados.email)}`,
    `🖥️ <b>IP Público:</b> <code>${escapeHtml(dados.ipPublico || "Não informado")}</code>`,
    `🔑 <b>x-kong-request-id:</b> <code>${escapeHtml(dados.kongRequestId || "Não informado")}</code>`,
    ``,
    `🤖 <b>Resumo IA:</b>`,
    escapeHtml(resumoCurto),
    ``,
    `🔗 <a href="${appUrl}/admin">Abrir Painel da Equipe Senasp</a>`,
  ];

  const text = linhas.join("\n");
  const endpoint = `https://api.telegram.org/bot${botToken}/sendMessage`;

  await Promise.allSettled(
    chatIds.map(async (chatId) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6000);
      try {
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: "HTML",
            disable_web_page_preview: true,
          }),
          signal: controller.signal,
        });

        if (!res.ok) {
          const errText = await res.text().catch(() => "");
          console.error(
            `Falha ao notificar Telegram (chat_id=${chatId}): HTTP ${res.status} ${errText}`
          );
        }
      } catch (err) {
        console.error(`Erro ao enviar alerta ao Telegram (chat_id=${chatId}):`, err);
      } finally {
        clearTimeout(timer);
      }
    })
  );
}
