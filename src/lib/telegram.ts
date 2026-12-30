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

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function enviarMensagemTelegram(
  botToken: string,
  chatId: string,
  text: string
): Promise<{ ok: boolean; detail: string }> {
  const endpoint = `https://api.telegram.org/bot${botToken}/sendMessage`;

  for (let attempt = 1; attempt <= 2; attempt++) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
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

      if (res.ok) {
        return { ok: true, detail: `Enviado com sucesso para chat_id ${chatId}` };
      }

      const errText = await res.text().catch(() => "");
      const detail = `HTTP ${res.status} (${chatId}): ${errText}`;
      console.error(`Falha ao notificar Telegram (tentativa ${attempt}/2): ${detail}`);

      // Só faz retry em erros transitórios (5xx ou 429)
      if (attempt < 2 && (res.status >= 500 || res.status === 429)) {
        await sleep(1000);
        continue;
      }
      return { ok: false, detail };
    } catch (err) {
      const detail = `Erro de rede/timeout (${chatId}): ${err instanceof Error ? err.message : String(err)}`;
      console.error(`Erro ao enviar alerta ao Telegram (tentativa ${attempt}/2): ${detail}`);
      if (attempt < 2) {
        await sleep(1000);
        continue;
      }
      return { ok: false, detail };
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, detail: "Falha desconhecida ao enviar para o Telegram." };
}

/**
 * Envia notificação formatada para o Bot do Telegram da equipe Senasp
 * sempre que um novo chamado for escalonado.
 * Nunca lança exceção para fora (não bloqueia a geração do protocolo).
 */
export async function notificarTelegramNovoChamado(
  dados: NovoChamadoTelegramPayload
): Promise<void> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatIdsRaw = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!botToken || !chatIdsRaw) {
    console.warn("Telegram não configurado: TELEGRAM_BOT_TOKEN ou TELEGRAM_CHAT_ID ausente.");
    return;
  }

  const chatIds = chatIdsRaw
    .split(",")
    .map((id) => id.trim().replace(/^#/, ""))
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

  await Promise.allSettled(
    chatIds.map((chatId) => enviarMensagemTelegram(botToken, chatId, text))
  );
}

/**
 * Testa o envio de uma mensagem de verificação para o Telegram configurado.
 * Usado pelo botão "Testar Telegram" no painel /admin.
 */
export async function testarConexaoTelegram(): Promise<{
  ok: boolean;
  message: string;
}> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatIdsRaw = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!botToken || !chatIdsRaw) {
    return {
      ok: false,
      message:
        "Variáveis TELEGRAM_BOT_TOKEN e/ou TELEGRAM_CHAT_ID não estão configuradas na Vercel.",
    };
  }

  const chatIds = chatIdsRaw
    .split(",")
    .map((id) => id.trim().replace(/^#/, ""))
    .filter(Boolean);

  if (chatIds.length === 0) {
    return {
      ok: false,
      message: "TELEGRAM_CHAT_ID está vazio.",
    };
  }

  const text = `✅ <b>Teste de Notificação — Suporte APIs SINESP CAD</b>\nConexão do Painel Senasp com o Telegram está funcionando normalmente!`;
  const results = await Promise.all(
    chatIds.map((chatId) => enviarMensagemTelegram(botToken, chatId, text))
  );

  const failed = results.filter((r) => !r.ok);
  if (failed.length === 0) {
    return {
      ok: true,
      message: `Mensagem de teste enviada com sucesso para ${chatIds.join(", ")}!`,
    };
  }

  return {
    ok: false,
    message: failed.map((f) => f.detail).join(" | "),
  };
}
