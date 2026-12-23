"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Bot,
  FileSearch,
  Headphones,
  Loader2,
  Lock,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  User,
} from "lucide-react";
import { EscalationModal } from "@/components/EscalationModal";
import { MarkdownMessage } from "@/components/MarkdownMessage";
import { ProtocolTracker } from "@/components/ProtocolTracker";
import type { ChatMessage } from "@/types/chamado";

const QUICK_PROMPTS = [
  {
    label: "Erro 401 mTLS",
    prompt:
      "Estou recebendo 401 Unauthorized com 'mTLS client not provided or invalid' ao chamar POST /access-token em Treinamento. Como validar meu certificado A1?",
  },
  {
    label: "403 Acesso negado no Kong",
    prompt:
      "Consegui gerar o token JWT, mas ao chamar POST /agente-campo/v3/chamados recebo 403 Forbidden 'Acesso negado por políticas de segurança'. O que devo verificar?",
  },
  {
    label: "Validar JSON de Chamado",
    prompt:
      "Quais são os headers e campos obrigatórios para criar um chamado em POST /agente-campo/v3/chamados e evitar erro 400/422?",
  },
  {
    label: "Viatura não fica verde no mapa",
    prompt:
      "Estou enviando posições para PUT /cad-equipe-posicao-servico/posicao e retorna 200 OK, mas o ícone da viatura não fica verde no mapa do CAD. O que pode ser?",
  },
];

const WELCOME_MESSAGE: ChatMessage = {
  role: "model",
  content: `Olá! Sou o **Assistente Técnico de Integração das APIs do SINESP CAD e Barramento SINESP** (baseado no Manual Oficial v1.7).

Como posso ajudar hoje? Você pode:
- **Colar saídas de \`curl -v\` / \`curl --include\`**, códigos HTTP (\`401\`, \`403\`, \`404\`, \`422\`, \`500\`, \`502\`) ou mensagens de erro;
- **Enviar payloads JSON** para validarmos campos obrigatórios, formatos e tabelas parametrizadas;
- **Tirar dúvidas** sobre mTLS (ICP-Brasil A1), Chamados, Ocorrências, Compartilhamento de Dados (Elasticsearch), Solicitante, Ponto de Referência ou Geolocalização.

Se identificarmos que o caso exige ação interna da Senasp, você poderá encaminhar toda a conversa pelo botão **"Enviar para a Equipe Senasp"**.`,
};

export function ChatPortal() {
  const [activeTab, setActiveTab] = useState<"chat" | "protocolo">("chat");
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [trackedProtocol, setTrackedProtocol] = useState("");

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, isStreaming]);

  async function sendMessage(textToSend?: string) {
    const content = (textToSend ?? input).trim();
    if (!content || isStreaming) return;

    setError(null);
    const userMsg: ChatMessage = {
      role: "user",
      content,
      timestamp: new Date().toISOString(),
    };

    const nextHistory = [...messages, userMsg];
    setMessages([...nextHistory, { role: "model", content: "" }]);
    setInput("");
    setIsStreaming(true);

    // Envia apenas mensagens reais (ignora a saudação inicial local no payload)
    const apiMessages = nextHistory.slice(1).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: apiMessages }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Erro HTTP ${res.status}`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("Stream indisponível na resposta.");

      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "model",
            content: accumulated,
            timestamp: new Date().toISOString(),
          };
          return updated;
        });
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Erro ao consultar o assistente de IA.";
      setError(msg);
      setMessages((prev) => prev.slice(0, -1));
    } finally {
      setIsStreaming(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  function handleResetChat() {
    if (isStreaming) return;
    setMessages([WELCOME_MESSAGE]);
    setError(null);
    setInput("");
  }

  // Histórico real sem a mensagem fixa de boas-vindas
  const realConversation = messages.slice(1);

  return (
    <div className="flex min-h-screen flex-col bg-gov-surface">
      {/* Header Institucional */}
      <header className="sticky top-0 z-30 border-b border-gov-navy/20 bg-gov-navy text-white shadow-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gov-blue text-white shadow-inner">
              <Headphones className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-base sm:text-lg font-bold tracking-tight">
                  Suporte APIs SINESP CAD
                </h1>
                <span className="hidden sm:inline-flex rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-medium text-gov-yellow">
                  Manual v1.7
                </span>
              </div>
              <p className="text-xs text-slate-300">
                Portal do Integrador · Diagnóstico Técnico e Escalonamento SENASP
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gov-yellow px-3.5 py-2 text-xs sm:text-sm font-bold text-gov-navy shadow hover:bg-amber-300 transition"
            >
              <Send className="h-3.5 w-3.5" />
              Enviar para a Equipe Senasp
            </button>

            <Link
              href="/admin"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-white/15 transition"
              title="Painel de Gestão da Equipe Senasp"
            >
              <Lock className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Painel Senasp</span>
            </Link>
          </div>
        </div>

        {/* Navegação por Abas */}
        <div className="border-t border-white/10 bg-gov-blueDark/60">
          <div className="mx-auto flex max-w-6xl gap-1 px-4">
            <button
              type="button"
              onClick={() => setActiveTab("chat")}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs sm:text-sm font-medium transition ${
                activeTab === "chat"
                  ? "border-gov-yellow text-white"
                  : "border-transparent text-slate-300 hover:text-white"
              }`}
            >
              <MessageSquare className="h-4 w-4" />
              Diagnóstico com IA
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("protocolo")}
              className={`inline-flex items-center gap-2 border-b-2 px-4 py-2.5 text-xs sm:text-sm font-medium transition ${
                activeTab === "protocolo"
                  ? "border-gov-yellow text-white"
                  : "border-transparent text-slate-300 hover:text-white"
              }`}
            >
              <FileSearch className="h-4 w-4" />
              Acompanhar Protocolo
            </button>
          </div>
        </div>
      </header>

      {/* Conteúdo Principal */}
      {activeTab === "protocolo" ? (
        <main className="flex-1">
          <ProtocolTracker initialProtocol={trackedProtocol} />
        </main>
      ) : (
        <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-3 sm:px-4 py-4">
          {/* Aviso de Segurança */}
          <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-3.5 py-2 text-xs text-amber-900">
            <div className="flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                <strong>Segurança:</strong> evite colar{" "}
                <code>client_secret</code>, chaves privadas (<code>.key</code>)
                ou tokens reais. Ao escalonar, credenciais detectadas são
                mascaradas automaticamente.
              </span>
            </div>
            {realConversation.length > 0 && (
              <button
                type="button"
                onClick={handleResetChat}
                disabled={isStreaming}
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-medium text-amber-900 hover:bg-amber-100 transition"
              >
                <RotateCcw className="h-3 w-3" />
                Nova conversa
              </button>
            )}
          </div>

          {/* Área de Mensagens */}
          <div className="flex-1 space-y-4 overflow-y-auto rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm">
            {messages.map((msg, idx) => {
              const isUser = msg.role === "user";
              return (
                <div
                  key={idx}
                  className={`flex items-start gap-3 ${
                    isUser ? "flex-row-reverse" : ""
                  }`}
                >
                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                      isUser
                        ? "bg-gov-blue text-white"
                        : "bg-gov-navy text-gov-yellow"
                    }`}
                  >
                    {isUser ? (
                      <User className="h-4 w-4" />
                    ) : (
                      <Bot className="h-4 w-4" />
                    )}
                  </div>

                  <div
                    className={`max-w-[88%] sm:max-w-[82%] rounded-2xl px-4 py-3 ${
                      isUser
                        ? "bg-gov-blue text-white rounded-tr-sm"
                        : "bg-slate-50 border border-slate-200 text-slate-800 rounded-tl-sm"
                    }`}
                  >
                    {isUser ? (
                      <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                        {msg.content}
                      </p>
                    ) : msg.content ? (
                      <MarkdownMessage content={msg.content} />
                    ) : (
                      <div className="flex items-center gap-2 text-xs text-slate-500 py-1">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-gov-blue" />
                        Analisando com base no Manual SINESP CAD v1.7...
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Chips de atalho rápido quando ainda não há interação */}
            {realConversation.length === 0 && (
              <div className="pt-2">
                <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2.5 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-gov-blue" />
                  Diagnósticos frequentes
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {QUICK_PROMPTS.map((item) => (
                    <button
                      key={item.label}
                      type="button"
                      onClick={() => sendMessage(item.prompt)}
                      className="text-left rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 hover:border-gov-blue hover:bg-gov-blueLight/40 transition"
                    >
                      <span className="block text-xs font-semibold text-gov-navy">
                        {item.label}
                      </span>
                      <span className="block text-xs text-slate-500 line-clamp-1 mt-0.5">
                        {item.prompt}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700">
                {error}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Composer + Ação de Escalonamento no Rodapé */}
          <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
            <div className="flex items-end gap-2">
              <textarea
                ref={textareaRef}
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Descreva o erro, cole a saída do curl -v, headers HTTP ou o JSON enviado... (Enter envia, Shift+Enter quebra linha)"
                className="flex-1 resize-none rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm focus:border-gov-blue focus:bg-white focus:outline-none focus:ring-2 focus:ring-gov-blue/20"
              />
              <button
                type="button"
                onClick={() => sendMessage()}
                disabled={isStreaming || !input.trim()}
                className="inline-flex h-11 items-center justify-center gap-1.5 rounded-xl bg-gov-blue px-4 text-sm font-semibold text-white hover:bg-gov-blueDark disabled:opacity-50 transition"
              >
                {isStreaming ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
                <span className="hidden sm:inline">Enviar</span>
              </button>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-500">
              <span>
                Precisa de liberação de IP, cadastro no CAD Configurações ou
                análise de <code>x-kong-request-id</code>?
              </span>
              <button
                type="button"
                onClick={() => setModalOpen(true)}
                className="inline-flex items-center gap-1 font-semibold text-gov-blue hover:text-gov-blueDark hover:underline"
              >
                <Send className="h-3 w-3" />
                Enviar Conversa para a Equipe Senasp
              </button>
            </div>
          </div>
        </main>
      )}

      {/* Modal de Escalonamento */}
      <EscalationModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        messages={realConversation}
        onProtocolCreated={(proto) => {
          setTrackedProtocol(proto);
          setActiveTab("protocolo");
        }}
      />
    </div>
  );
}
