export type ChatRole = "user" | "model";

export interface ChatMessage {
  role: ChatRole;
  content: string;
  timestamp?: string;
}

export type ChamadoStatus = "Aberto" | "Em Análise" | "Resolvido";
export type ChamadoAmbiente = "Treinamento" | "Produção";

export interface Chamado {
  id: string;
  protocolo: string;
  nome_responsavel: string;
  orgao_uf: string;
  email: string;
  ambiente: ChamadoAmbiente;
  ip_publico: string | null;
  kong_request_id: string | null;
  resumo_ia: string;
  historico_chat: ChatMessage[];
  historico_assistente_admin?: ChatMessage[];
  status: ChamadoStatus;
  resposta_oficial: string | null;
  respondido_em: string | null;
  created_at: string;
  updated_at: string;
}

export interface ChamadoPublico {
  protocolo: string;
  orgao_uf: string;
  ambiente: ChamadoAmbiente;
  status: ChamadoStatus;
  resumo_ia: string;
  resposta_oficial: string | null;
  respondido_em: string | null;
  created_at: string;
  updated_at: string;
}
