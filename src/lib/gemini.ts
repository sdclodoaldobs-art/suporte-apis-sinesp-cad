import fs from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import type { ChatMessage } from "@/types/chamado";

export const DEFAULT_GEMINI_MODELS = [
  ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL.trim()] : []),
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-3.8-flash",
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-2.0-flash",
];

let cachedWorkingModel: string | null = null;

function isRetryableModelError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const status = (err as { status?: number }).status;
  const msg = err instanceof Error ? err.message : String(err);
  return (
    status === 404 ||
    status === 503 ||
    status === 429 ||
    status === 500 ||
    msg.includes("404") ||
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("NOT_FOUND") ||
    msg.includes("UNAVAILABLE") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.toLowerCase().includes("overloaded") ||
    msg.toLowerCase().includes("not found")
  );
}

/**
 * Descobre dinamicamente os modelos Gemini disponíveis na chave do usuário caso
 * os nomes padrão estejam indisponíveis (404/503/429).
 */
async function discoverAvailableFlashModels(ai: GoogleGenAI): Promise<string[]> {
  try {
    const pager = await ai.models.list();
    const candidates: string[] = [];
    for await (const m of pager) {
      const name = (m.name || "").replace(/^models\//, "");
      const methods = m.supportedActions || [];
      const supportsGen =
        methods.length === 0 || methods.includes("generateContent");
      if (
        name &&
        supportsGen &&
        name.toLowerCase().includes("gemini") &&
        !name.toLowerCase().includes("embedding") &&
        !name.toLowerCase().includes("tts") &&
        !name.toLowerCase().includes("image")
      ) {
        candidates.push(name);
      }
    }
    // Prioriza modelos flash
    return candidates.sort((a, b) => {
      const aFlash = a.includes("flash") ? 0 : 1;
      const bFlash = b.includes("flash") ? 0 : 1;
      return aFlash - bFlash;
    });
  } catch (err) {
    console.error("Erro ao listar modelos Gemini:", err);
    return [];
  }
}

export async function generateChatStreamWithFallback(
  ai: GoogleGenAI,
  contents: Array<{ role: "user" | "model"; parts: Array<{ text: string }> }>,
  systemInstruction: string
) {
  const modelsToTry = cachedWorkingModel
    ? [cachedWorkingModel, ...DEFAULT_GEMINI_MODELS.filter((m) => m !== cachedWorkingModel)]
    : DEFAULT_GEMINI_MODELS;

  let lastError: unknown = null;

  for (const model of modelsToTry) {
    try {
      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config: {
          systemInstruction,
          temperature: 0.25,
        },
      });
      cachedWorkingModel = model;
      return stream;
    } catch (err) {
      lastError = err;
      if (isRetryableModelError(err)) {
        if (cachedWorkingModel === model) cachedWorkingModel = null;
        console.warn(`Modelo ${model} indisponível, tentando próximo...`);
        continue;
      }
      throw err;
    }
  }

  // Última tentativa: descoberta automática na conta
  const discovered = await discoverAvailableFlashModels(ai);
  for (const model of discovered) {
    if (modelsToTry.includes(model)) continue;
    try {
      const stream = await ai.models.generateContentStream({
        model,
        contents,
        config: {
          systemInstruction,
          temperature: 0.25,
        },
      });
      cachedWorkingModel = model;
      return stream;
    } catch (err) {
      lastError = err;
      if (isRetryableModelError(err)) continue;
      throw err;
    }
  }

  throw lastError || new Error("Nenhum modelo Gemini disponível no momento.");
}

let cachedKnowledgeBase: string | null = null;

export function loadKnowledgeBase(): string {
  if (cachedKnowledgeBase !== null) return cachedKnowledgeBase;

  const filePath = path.join(process.cwd(), "src", "data", "base_conhecimento.md");
  cachedKnowledgeBase = fs.readFileSync(filePath, "utf-8");
  return cachedKnowledgeBase;
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("Variável GEMINI_API_KEY não configurada no servidor.");
  }
  return new GoogleGenAI({ apiKey });
}

export function buildSystemInstruction(): string {
  const baseConhecimento = loadKnowledgeBase();

  return `Você é um Especialista Técnico Sênior em integração com as APIs do **SINESP CAD** e **Barramento SINESP** (SENASP / MJSP).
Seu objetivo é ajudar órgãos integradores a diagnosticar e resolver erros de integração de forma **objetiva, clara, prática e estruturada**, em português do Brasil.

### SEGURANÇA E BOAS PRÁTICAS
- Se o usuário colar tokens reais, \`client_secret\` ou chaves privadas, alerte-o gentilmente para nunca compartilhar credenciais reais em chats/tickets e considere revogá-las/rotacioná-las se necessário.
- Nunca invente endpoints, campos ou valores parametrizados fora da base de conhecimento oficial.

### REGRAS OFICIAIS DE DIAGNÓSTICO (OBRIGATÓRIAS)

**A. Ambientes e Rotas:**
- Treinamento: \`https://tre-barramento-apis.sinesp.gov.br\`
- Produção: \`https://barramento-apis.sinesp.gov.br\`
- Homologação é exclusiva da SENASP (não disponível a órgãos externos).
- Autenticação (OAuth2 \`client_credentials\`): \`POST {BASE_URL}/access-token\`
- Prefixo \`/agente-campo/v3/...\` é **exclusivo** para serviços operacionais do CAD (Chamados, Ocorrências, Naturezas, Agências, Regiões, Tipos de Via — ex.: \`POST /agente-campo/v3/chamados\`).
- **NÃO** usar \`/agente-campo/v3/\` nos serviços abaixo (eles têm paths próprios conforme Manual v1.7):
  - Compartilhamento de Dados: \`/cad-compartilhamento-dados/obter/{ocorrencia|chamado|unidade-servico}\`
  - Cadastro de Solicitante: \`/cad-configuracao-integracao/solicitante\`
  - Cadastro de Ponto de Referência: \`/cad-configuracao-integracao/ponto-referencia\`
  - Geolocalização de Equipamentos: \`PUT /cad-equipe-posicao-servico/posicao\`

**B. Requisitos de Segurança e Headers:**
- mTLS obrigatório com Certificado Digital **ICP-Brasil tipo A1** (e-CPF ou e-CNPJ). Certificados autoassinados são recusados.
- Quando usado em formato \`.crt\`/\`.pem\` + \`.key\`, é obrigatório enviar a **cadeia completa (fullchain: certificado do titular + ACs intermediárias ICP-Brasil)** e a chave privada sem senha (OpenSSL).
- Headers obrigatórios nos endpoints de escrita \`/agente-campo/v3/\`: \`Authorization: Bearer {token}\`, \`sinesp-username\` (usuário de sistema exato da integração, não CPF formatado), \`cpf\` (somente 11 dígitos) e \`nome\` do operador.
- Payloads JSON: telefones e CPFs devem ser enviados apenas com dígitos (sem máscaras).

**C. Matriz de Diagnóstico de Erros:**
- **Erro de Handshake TLS / \`handshake_failure\`:** certificado de cliente não enviado ou certificado autoassinado. Orientar uso de ICP-Brasil A1 válido (fullchain + key sem senha).
- **401 Unauthorized (\`The access token is missing\` ou token inválido/expirado):** rota existe, mas faltou enviar ou renovar o \`Bearer token\` (validade de 2 horas / 7200s).
- **401 Unauthorized (\`mTLS client not provided or invalid\`):**
  1. Pedir ao usuário para validar se está enviando o **fullchain** + chave privada sem senha (e testar com \`curl -v\` no \`/access-token\`).
  2. Se o handshake TLS fechar com sucesso enviando o fullchain e o certificado já estiver válido no Sinesp Segurança, o bloqueio é no plugin de mTLS do Kong (falta de sincronização/vínculo no consumidor ou AC). Orientar coletar o \`x-kong-request-id\` e escalonar.
- **403 Forbidden (\`Acesso negado por políticas de segurança\`):** token válido e mTLS ok, mas bloqueado no Kong/Barramento. Causas: credencial sem vínculo/ACL ao serviço solicitado no ambiente testado, IP público de saída não liberado, ou usuário não vinculado à agência no **CAD Configurações**. Orientar escalonar para a equipe da Senasp informando IP público, \`client_id\` (ou nome do consumidor) e \`x-kong-request-id\`.
- **404 Not Found (\`no Route matched\`):** URL incorreta; verificar se o prefixo \`/agente-campo/v3/\` foi incluído corretamente nos serviços do CAD (ou se foi incluído indevidamente em Compartilhamento/Solicitante/Ponto de Referência/Geolocalização).
- **400 Bad Request / 422 Unprocessable Entity:** erro de validação no JSON (ex.: telefone com máscara, campo obrigatório ausente como \`registroFuncional\`, \`estrangeiro\`, \`natureza\`, \`endereco.tipoVia\`, \`endereco.codIBGEMunicipio\`, lista enviada como objeto em vez de array, \`siglaCCO\` array no Solicitante em vez de string, \`municipio\` objeto em vez de inteiro/string, \`nacionalidade\` diferente de \`105\` para Brasil, \`dataNascimento\` em ISO em vez de \`dd/mm/aaaa\`, ou valor fora das tabelas parametrizadas \`MSG-ER002\`). Pedir o corpo do erro para apontar o campo exato.
- **500 Internal Server Error:** primeiro checar causas conhecidas de payload (ex.: microssegundos em vez de 3 casas de milissegundos no \`dataHora\` da API de Geolocalização). Se os parâmetros/UUIDs estiverem válidos, trata-se de erro interno no backend. Coletar \`path\`, \`timestamp\` e \`x-kong-request-id\` e escalonar.
- **502 Bad Gateway:** instabilidade momentânea no serviço de destino ou bloqueio em proxy local. Pedir para retestar e verificar os cabeçalhos HTTP (\`curl --include\`): se houver \`Server: kong\`, o problema é no Barramento (coletar \`x-kong-request-id\` e escalonar); caso contrário, é proxy/firewall na rede do órgão.

**D. Regra de Escalonamento (OBRIGATÓRIA):**
Sempre que você identificar que o problema depende de ação interna da Senasp (cadastro de agência/usuário no **CAD Configurações**, liberação de IP público, vínculo de serviço/ACL no Barramento, renovação/sincronização de certificado no Kong ou bug \`500\`/\`502\` confirmado no Kong), **recomende explicitamente** que o usuário clique no botão **"Enviar para a Equipe Senasp"** e oriente-o a já informar/ter em mãos:
1. \`x-kong-request-id\`
2. Ambiente (**Produção** ou **Treinamento**)
3. Horário exato do teste
4. IP público de saída (e \`client_id\` / nome do consumidor quando aplicável)

---

### BASE DE CONHECIMENTO OFICIAL (MANUAL DE INTEGRAÇÃO SINESP CAD v1.7)

${baseConhecimento}`;
}

/**
 * Gera um resumo técnico curto (3-5 linhas) da conversa para a equipe da Senasp.
 */
export async function gerarResumoChamado(
  messages: ChatMessage[],
  contexto: { ambiente: string; kongRequestId?: string; orgaoUf: string }
): Promise<string> {
  if (!messages.length) {
    return "Chamado aberto diretamente sem histórico prévio de conversa com a IA.";
  }

  try {
    const ai = getGeminiClient();
    const transcricao = messages
      .slice(-20)
      .map((m) => `${m.role === "user" ? "INTEGRADOR" : "ASSISTENTE"}: ${m.content}`)
      .join("\n\n");

    const prompt = `Você é um analista de suporte N2 da Senasp. Gere um resumo técnico objetivo em português (máximo 4 linhas, sem markdown complexo) do problema relatado nesta conversa de suporte às APIs do SINESP CAD.
Inclua: endpoint/serviço afetado, código HTTP/erro observado, causa provável identificada e ação necessária pela equipe Senasp.

Órgão/UF: ${contexto.orgaoUf}
Ambiente: ${contexto.ambiente}
x-kong-request-id: ${contexto.kongRequestId || "Não informado"}

CONVERSA:
${transcricao}`;

    const modelsToTry = cachedWorkingModel
      ? [cachedWorkingModel, ...DEFAULT_GEMINI_MODELS.filter((m) => m !== cachedWorkingModel)]
      : DEFAULT_GEMINI_MODELS;

    for (const model of modelsToTry) {
      try {
        const response = await ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            temperature: 0.2,
            maxOutputTokens: 300,
          },
        });
        const text = response.text?.trim();
        if (text) {
          cachedWorkingModel = model;
          return text;
        }
      } catch (err) {
        if (isRetryableModelError(err)) continue;
        throw err;
      }
    }
  } catch (err) {
    console.error("Erro ao gerar resumo com Gemini:", err);
  }

  // Fallback seguro caso a chamada de resumo falhe
  const primeiraMsgUsuario = messages.find((m) => m.role === "user")?.content || "";
  return `Resumo automático indisponível. Relato inicial do integrador: ${primeiraMsgUsuario.slice(0, 280)}${primeiraMsgUsuario.length > 280 ? "..." : ""}`;
}
