import type { ChamadoAmbiente, ChatMessage } from "@/types/chamado";

/**
 * Mascara automaticamente credenciais e segredos (tokens Bearer, client_secret,
 * chaves privadas PEM e api_key) antes de persistir conversas no Supabase.
 */
export function sanitizeSensitiveText(text: string): string {
  if (!text) return text;

  let sanitized = text;

  // 1. Blocos de chave privada PEM
  sanitized = sanitized.replace(
    /-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/gi,
    "[CHAVE_PRIVADA_REMOVIDA_POR_SEGURANCA]"
  );

  // 2. Header Authorization: Bearer <token>
  sanitized = sanitized.replace(
    /(Authorization\s*:\s*Bearer\s+)[A-Za-z0-9._\-+/=]{8,}/gi,
    "$1[TOKEN_OCULTADO]"
  );

  // 3. JWTs soltos (header.payload.signature)
  sanitized = sanitized.replace(
    /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g,
    "[JWT_OCULTADO]"
  );

  // 4. client_secret em JSON ou query/form
  sanitized = sanitized.replace(
    /("client_secret"\s*:\s*")([^"]+)(")/gi,
    '$1[CLIENT_SECRET_OCULTADO]$3'
  );
  sanitized = sanitized.replace(
    /(client_secret\s*[=:]\s*)([^\s&'",}]+)/gi,
    "$1[CLIENT_SECRET_OCULTADO]"
  );

  // 5. api_key em JSON ou header
  sanitized = sanitized.replace(
    /("api_key"\s*:\s*")([^"]+)(")/gi,
    '$1[API_KEY_OCULTADA]$3'
  );
  sanitized = sanitized.replace(
    /(api_key\s*[=:]\s*)([^\s&'",}]+)/gi,
    "$1[API_KEY_OCULTADA]"
  );

  return sanitized;
}

export function sanitizeMessages(messages: ChatMessage[]): ChatMessage[] {
  return messages.map((msg) => ({
    ...msg,
    content: sanitizeSensitiveText(msg.content),
  }));
}

export interface ExtractedDiagnostics {
  kongRequestId: string;
  ambiente: ChamadoAmbiente;
  ipPublico: string;
}

/**
 * Tenta extrair automaticamente x-kong-request-id, ambiente (TRE/PROD) e IP público
 * a partir do histórico da conversa para pré-preencher o modal de escalonamento.
 */
export function extractDiagnosticsFromChat(
  messages: ChatMessage[]
): ExtractedDiagnostics {
  const fullText = messages.map((m) => m.content).join("\n");

  // x-kong-request-id (geralmente 32 chars hex ou UUID/alphanum)
  const kongMatch = fullText.match(
    /x-kong-request-id\s*[:=]\s*["']?([a-zA-Z0-9_-]{8,64})["']?/i
  );
  const kongRequestId = kongMatch ? kongMatch[1] : "";

  // Ambiente: detecta URLs ou menções explícitas
  let ambiente: ChamadoAmbiente = "Treinamento";
  const hasProdUrl = /https?:\/\/barramento-apis\.sinesp\.gov\.br/i.test(fullText);
  const hasTreUrl = /https?:\/\/tre-barramento-apis\.sinesp\.gov\.br/i.test(fullText);
  const mentionsProd = /\b(produ[cç][aã]o|prod)\b/i.test(fullText);

  if (hasProdUrl && !hasTreUrl) {
    ambiente = "Produção";
  } else if (!hasTreUrl && mentionsProd) {
    ambiente = "Produção";
  }

  // IP público IPv4 (ignora privados 10.x, 127.x, 192.168.x, 172.16-31.x)
  let ipPublico = "";
  const ipMatches = fullText.match(/\b(\d{1,3}(?:\.\d{1,3}){3})\b/g) || [];
  for (const ip of ipMatches) {
    const parts = ip.split(".").map(Number);
    const valid = parts.every((n) => n >= 0 && n <= 255);
    if (!valid) continue;
    const isPrivate =
      parts[0] === 10 ||
      parts[0] === 127 ||
      parts[0] === 0 ||
      (parts[0] === 192 && parts[1] === 168) ||
      (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31);
    if (!isPrivate) {
      ipPublico = ip;
      break;
    }
  }

  return { kongRequestId, ambiente, ipPublico };
}
