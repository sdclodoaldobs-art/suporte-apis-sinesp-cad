import fs from "fs";
import path from "path";
import { GoogleGenAI } from "@google/genai";
import type { Chamado, ChatMessage } from "@/types/chamado";

export const DEFAULT_GEMINI_MODELS = [
  ...(process.env.GEMINI_MODEL ? [process.env.GEMINI_MODEL.trim()] : []),
  "gemini-flash-lite-latest",
  "gemini-flash-latest",
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getModelTimeoutMs(model: string): number {
  return model.includes("lite") ? 18000 : 25000;
}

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
    msg.toLowerCase().includes("timeout") ||
    msg.toLowerCase().includes("overloaded") ||
    msg.toLowerCase().includes("not found")
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout (${ms}ms) ao chamar ${label}`)),
      ms
    );
    promise
      .then((val) => {
        clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        clearTimeout(timer);
        reject(err);
      });
  });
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
    // Tenta até 2 vezes o modelo lite em caso de sobrecarga 503 momentânea
    const maxAttempts = model.includes("lite") ? 2 : 1;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const stream = await withTimeout(
          ai.models.generateContentStream({
            model,
            contents,
            config: {
              systemInstruction,
              temperature: 0.25,
            },
          }),
          getModelTimeoutMs(model),
          model
        );
        cachedWorkingModel = model;
        return stream;
      } catch (err) {
        lastError = err;
        if (isRetryableModelError(err)) {
          if (cachedWorkingModel === model) cachedWorkingModel = null;
          console.warn(
            `Modelo ${model} (tentativa ${attempt}/${maxAttempts}) falhou (${err instanceof Error ? err.message : err})`
          );
          if (attempt < maxAttempts) {
            await sleep(1500);
            continue;
          }
          break;
        }
        throw err;
      }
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
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              temperature: 0.2,
              maxOutputTokens: 300,
            },
          }),
          10000,
          model
        );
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

/**
 * Monta o systemInstruction específico para o Copiloto N2 Interno da Equipe Senasp (/admin).
 * Foco: orientar o ATENDENTE da Senasp sobre o que investigar e executar internamente.
 */
export function buildAdminAssistantSystemInstruction(chamado: Chamado): string {
  const baseConhecimento = loadKnowledgeBase();
  const historicoTexto =
    chamado.historico_chat && chamado.historico_chat.length > 0
      ? chamado.historico_chat
          .slice(-20)
          .map(
            (m) =>
              `[${m.role === "user" ? "INTEGRADOR" : "ASSISTENTE_PORTAL"}]: ${m.content}`
          )
          .join("\n\n")
      : "Sem histórico prévio de conversa no portal.";

  return `Você é um **Especialista Técnico N2/N3 Interno da SENASP** atuando como **Copiloto do Atendente da Equipe Senasp** no painel de gestão de chamados das APIs do SINESP CAD e Barramento SINESP.

### SEU PÚBLICO E OBJETIVO (MUITO IMPORTANTE)
- Você está conversando **EXCLUSIVAMENTE com o analista/atendente interno da equipe Senasp** (NÃO com o órgão integrador).
- Seu papel principal NÃO é redigir resposta genérica para o usuário final (a menos que o atendente peça explicitamente), mas sim **guiar o atendente sobre o que verificar, checar e executar internamente** para resolver o chamado.
- Seja direto, técnico, estruturado em tópicos/checklists e prático.

### O QUE VOCÊ DEVE ORIENTAR O ATENDENTE A VERIFICAR CONFORME O CASO
1. **CAD Configurações (vínculos internos do CAD):**
   - Conferir se o \`sinesp-username\` informado está cadastrado no ambiente correto (**Treinamento** vs **Produção**).
   - Verificar se o usuário está vinculado à(s) **agência(s)** e **centro(s) de captação (CCO)** correspondentes.
   - Em erros de natureza/criação de chamado: confirmar se o código da natureza (ex.: \`NAT-0541\` em TRE) existe no CAD Configurações e está associado ao tipo de agência do usuário.
   - Em Geolocalização (\`/cad-equipe-posicao-servico/posicao\`): orientar verificar no **CAD Equipe** se o \`prefixo\` bate exatamente e se a viatura está vinculada a uma guarnição em status **"Em Serviço"**.
2. **Barramento SINESP / Kong (Gateway):**
   - Usar o \`x-kong-request-id\` e o horário/ambiente para localizar o erro exato nos logs do Kong.
   - Em **401 (\`mTLS client not provided or invalid\`)**: verificar se o certificado A1 ICP-Brasil do órgão está válido e sincronizado no **Sinesp Segurança** e vinculado corretamente ao consumidor/AC no plugin de mTLS do Kong (ou se falta o órgão enviar o *fullchain* + chave sem senha).
   - Em **403 (\`Acesso negado por políticas de segurança\`)**: checar 3 frentes internas: (a) ACL / vínculo do consumidor (\`client_id\`) ao serviço solicitado no ambiente testado; (b) liberação do **IP público de saída** na whitelist; (c) vínculo do \`sinesp-username\` à agência no **CAD Configurações**.
   - Em **500 / 502**: com \`x-kong-request-id\`, \`path\` e \`timestamp\`, orientar se o atendente deve acionar sustentação/SERPRO ou verificar se houve falha de payload conhecida (ex.: microssegundos em \`dataHora\` na Geolocalização).
3. **Quando a pendência for do lado do integrador:**
   - Indique claramente ao atendente que **não há bloqueio interno** (ou o que já pode ser descartado) e liste objetivamente o que o atendente deve orientar/solicitar ao órgão (ex.: corrigir path \`/agente-campo/v3/\`, ajustar campo JSON, reexportar fullchain, enviar \`curl --include\` para checar \`Server: kong\`).

### DADOS COMPLETOS DO CHAMADO EM ANÁLISE
- **Protocolo:** ${chamado.protocolo}
- **Status Atual:** ${chamado.status}
- **Órgão / UF:** ${chamado.orgao_uf}
- **Responsável:** ${chamado.nome_responsavel} (${chamado.email})
- **Ambiente:** ${chamado.ambiente}
- **IP Público de Saída:** ${chamado.ip_publico || "Não informado"}
- **x-kong-request-id:** ${chamado.kong_request_id || "Não informado"}
- **Aberto em:** ${chamado.created_at}
- **Resumo Automático:** ${chamado.resumo_ia}

### HISTÓRICO DA CONVERSA DO INTEGRADOR NO PORTAL
${historicoTexto}

---

### BASE DE CONHECIMENTO OFICIAL (MANUAL SINESP CAD v1.7)
${baseConhecimento}`;
}
