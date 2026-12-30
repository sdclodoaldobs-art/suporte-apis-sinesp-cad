"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  FileSearch,
  Globe,
  KeyRound,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Shield,
  Sparkles,
  User,
  Wrench,
} from "lucide-react";
import { MarkdownMessage } from "@/components/MarkdownMessage";
import type { Chamado, ChamadoStatus, ChatMessage } from "@/types/chamado";

const STATUS_OPTIONS: ChamadoStatus[] = ["Aberto", "Em Análise", "Resolvido"];

const ADMIN_COPILOT_CHIPS = [
  "Detalhar o que verificar no CAD Configurações",
  "Como investigar esse caso no Kong/Barramento?",
  "Quais verificações fazer no certificado/mTLS?",
  "O que devo solicitar ao integrador se faltar informação?",
];

function formatDateBR(iso: string | null): string {
  if (!iso) return "-";
  try {
    return new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "short",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function StatusPill({ status }: { status: ChamadoStatus }) {
  const styles: Record<ChamadoStatus, string> = {
    Aberto: "bg-amber-100 text-amber-800 border-amber-200",
    "Em Análise": "bg-blue-100 text-blue-800 border-blue-200",
    Resolvido: "bg-emerald-100 text-emerald-800 border-emerald-200",
  };
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${styles[status]}`}
    >
      {status}
    </span>
  );
}

export function AdminDashboard() {
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authenticated, setAuthenticated] = useState(false);

  // Login form
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loggingIn, setLoggingIn] = useState(false);

  // Chamados state
  const [chamados, setChamados] = useState<Chamado[]>([]);
  const [loadingList, setLoadingList] = useState(false);
  const [listError, setListError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>("Todos");
  const [searchTerm, setSearchTerm] = useState("");

  // Selected ticket & edit form
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<ChamadoStatus>("Aberto");
  const [editResposta, setEditResposta] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Assistente N2 interno (sugestão de resolução + chat interativo salvo no Supabase)
  const [assistantMessages, setAssistantMessages] = useState<ChatMessage[]>([]);
  const [assistantInput, setAssistantInput] = useState("");
  const [assistantStreaming, setAssistantStreaming] = useState(false);
  const [assistantError, setAssistantError] = useState<string | null>(null);

  // Teste rápido de notificação Telegram
  const [testingTelegram, setTestingTelegram] = useState(false);
  const [telegramFeedback, setTelegramFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const selectedChamado =
    chamados.find((c) => c.id === selectedId) || chamados[0] || null;

  useEffect(() => {
    async function checkAuth() {
      try {
        const res = await fetch("/api/admin/login");
        const data = await res.json();
        setAuthenticated(Boolean(data?.authenticated));
      } catch {
        setAuthenticated(false);
      } finally {
        setCheckingAuth(false);
      }
    }
    checkAuth();
  }, []);

  const fetchChamados = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "Todos") params.set("status", statusFilter);
      if (searchTerm.trim()) params.set("q", searchTerm.trim());

      const res = await fetch(`/api/admin/chamados?${params.toString()}`);
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao carregar chamados.");
      }
      setChamados(data.chamados || []);
    } catch (err) {
      setListError(
        err instanceof Error ? err.message : "Erro ao listar chamados."
      );
    } finally {
      setLoadingList(false);
    }
  }, [statusFilter, searchTerm]);

  useEffect(() => {
    if (authenticated) {
      fetchChamados();
    }
  }, [authenticated, fetchChamados]);

  useEffect(() => {
    if (selectedChamado) {
      setEditStatus(selectedChamado.status);
      setEditResposta(selectedChamado.resposta_oficial || "");
      setSaveMessage(null);
      setSaveError(null);
      setAssistantMessages(
        Array.isArray(selectedChamado.historico_assistente_admin)
          ? selectedChamado.historico_assistente_admin
          : []
      );
      setAssistantInput("");
      setAssistantError(null);
    }
  }, [selectedChamado?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setLoginError(null);
    setLoggingIn(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Falha na autenticação.");
      }
      setPassword("");
      setAuthenticated(true);
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : "Erro ao efetuar login."
      );
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/admin/login", { method: "DELETE" });
    setAuthenticated(false);
    setChamados([]);
    setSelectedId(null);
  }

  async function handleTestTelegram() {
    setTestingTelegram(true);
    setTelegramFeedback(null);
    try {
      const res = await fetch("/api/admin/telegram-test", { method: "POST" });
      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }
      const data = await res.json();
      setTelegramFeedback({
        ok: Boolean(data?.ok),
        message: data?.message || "Erro ao testar Telegram.",
      });
    } catch {
      setTelegramFeedback({
        ok: false,
        message: "Erro de comunicação ao testar Telegram.",
      });
    } finally {
      setTestingTelegram(false);
    }
  }

  async function handleSaveUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedChamado) return;

    setSaving(true);
    setSaveMessage(null);
    setSaveError(null);

    try {
      const res = await fetch(`/api/admin/chamados/${selectedChamado.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: editStatus,
          resposta_oficial: editResposta,
        }),
      });

      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao salvar alterações.");
      }

      setChamados((prev) =>
        prev.map((c) => (c.id === selectedChamado.id ? data.chamado : c))
      );
      setSaveMessage(
        "Alterações salvas! A resposta oficial já está visível para o órgão na consulta por protocolo."
      );
    } catch (err) {
      setSaveError(
        err instanceof Error ? err.message : "Erro ao atualizar chamado."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleCopy(label: string, value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(label);
      setTimeout(() => setCopiedField(null), 2000);
    } catch {
      // noop
    }
  }

  async function handleAskAssistant(
    action: "gerar_inicial" | "perguntar",
    customPrompt?: string
  ) {
    if (!selectedChamado || assistantStreaming) return;
    const text =
      action === "gerar_inicial"
        ? "Gerar sugestão de resolução técnica para este chamado."
        : (customPrompt ?? assistantInput).trim();

    if (!text) return;

    setAssistantError(null);
    setAssistantStreaming(true);
    if (action === "perguntar") setAssistantInput("");

    const ticketId = selectedChamado.id;
    const userMsg: ChatMessage = {
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };

    const nextBase = [...assistantMessages, userMsg];
    setAssistantMessages([...nextBase, { role: "model", content: "" }]);

    try {
      const res = await fetch(`/api/admin/chamados/${ticketId}/assistente`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          prompt: action === "perguntar" ? text : undefined,
        }),
      });

      if (res.status === 401) {
        setAuthenticated(false);
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Erro HTTP ${res.status}`);
      }

      const reader = res.body?.getReader();
      if (!reader) throw new Error("Stream indisponível.");

      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        accumulated += decoder.decode(value, { stream: true });
        setAssistantMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: "model",
            content: accumulated,
            timestamp: new Date().toISOString(),
          };
          return updated;
        });
      }

      // Atualiza o histórico salvo no estado local da lista de chamados
      const finalHistory: ChatMessage[] = [
        ...nextBase,
        {
          role: "model",
          content: accumulated.trim(),
          timestamp: new Date().toISOString(),
        },
      ];
      setChamados((prev) =>
        prev.map((c) =>
          c.id === ticketId
            ? { ...c, historico_assistente_admin: finalHistory }
            : c
        )
      );
    } catch (err) {
      setAssistantError(
        err instanceof Error
          ? err.message
          : "Erro ao consultar o assistente interno."
      );
      setAssistantMessages(assistantMessages);
    } finally {
      setAssistantStreaming(false);
    }
  }

  async function handleClearAssistant() {
    if (!selectedChamado || assistantStreaming) return;
    const ticketId = selectedChamado.id;
    try {
      const res = await fetch(`/api/admin/chamados/${ticketId}/assistente`, {
        method: "DELETE",
      });
      if (res.ok) {
        setAssistantMessages([]);
        setAssistantError(null);
        setChamados((prev) =>
          prev.map((c) =>
            c.id === ticketId ? { ...c, historico_assistente_admin: [] } : c
          )
        );
      }
    } catch {
      // noop
    }
  }

  if (checkingAuth) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-gov-surface">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-gov-blue" />
          Verificando sessão...
        </div>
      </div>
    );
  }

  if (!authenticated) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-gov-surface px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-lg">
          <div className="mb-6 flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gov-navy text-gov-yellow shadow">
              <Shield className="h-6 w-6" />
            </div>
            <h1 className="mt-4 text-xl font-bold text-gov-navy">
              Painel da Equipe Senasp
            </h1>
            <p className="mt-1 text-xs text-slate-500">
              Gestão de chamados escalonados — Suporte APIs SINESP CAD
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Senha de Administrador
              </label>
              <div className="relative">
                <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Digite a senha de acesso"
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2.5 text-sm focus:border-gov-blue focus:outline-none focus:ring-2 focus:ring-gov-blue/20"
                />
              </div>
            </div>

            {loginError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn || !password}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gov-navy py-2.5 text-sm font-semibold text-white hover:bg-gov-blueDark disabled:opacity-50 transition"
            >
              {loggingIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Entrando...
                </>
              ) : (
                "Acessar Painel"
              )}
            </button>
          </form>

          <div className="mt-6 text-center">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-gov-blue hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Voltar ao Portal do Integrador
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-gov-surface">
      {/* Header Admin */}
      <header className="sticky top-0 z-30 border-b border-gov-navy/20 bg-gov-navy text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gov-blue text-gov-yellow">
              <Shield className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold">
                Painel de Gestão — Equipe Senasp
              </h1>
              <p className="text-xs text-slate-300">
                Suporte APIs SINESP CAD · Triagem e Resposta Oficial
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleTestTelegram}
              disabled={testingTelegram}
              className="inline-flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/20 px-3 py-1.5 text-xs font-medium text-sky-100 hover:bg-sky-500/35 disabled:opacity-50 transition"
              title="Enviar mensagem de teste para o grupo/bot do Telegram"
            >
              {testingTelegram ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Send className="h-3.5 w-3.5" />
              )}
              Testar Telegram
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/15 transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Portal do Integrador
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-500/80 transition"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sair
            </button>
          </div>
        </div>
      </header>

      {telegramFeedback && (
        <div
          className={`border-b px-4 py-2 text-xs ${
            telegramFeedback.ok
              ? "border-emerald-200 bg-emerald-50 text-emerald-900"
              : "border-red-200 bg-red-50 text-red-800"
          }`}
        >
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-2">
            <span>
              <strong>Telegram:</strong> {telegramFeedback.message}
            </span>
            <button
              type="button"
              onClick={() => setTelegramFeedback(null)}
              className="font-semibold underline"
            >
              Fechar
            </button>
          </div>
        </div>
      )}

      {/* Filtros e Busca */}
      <div className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {["Todos", ...STATUS_OPTIONS].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === st
                    ? "bg-gov-blue text-white shadow-sm"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-1 sm:flex-initial">
            <div className="relative flex-1 sm:w-72">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar protocolo, órgão ou kong-id..."
                className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-1.5 text-xs focus:border-gov-blue focus:outline-none focus:ring-2 focus:ring-gov-blue/20"
              />
            </div>
            <button
              type="button"
              onClick={fetchChamados}
              disabled={loadingList}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition"
              title="Atualizar lista"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingList ? "animate-spin" : ""}`}
              />
              Atualizar
            </button>
          </div>
        </div>
      </div>

      {/* Layout Mestre-Detalhe */}
      <main className="mx-auto grid w-full max-w-7xl flex-1 grid-cols-1 lg:grid-cols-12 gap-4 p-4">
        {/* Lista de Chamados */}
        <section className="lg:col-span-4 flex flex-col rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden max-h-[calc(100vh-170px)]">
          <div className="border-b border-slate-100 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-600 flex items-center justify-between">
            <span>Chamados recebidos</span>
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[11px] text-slate-700">
              {chamados.length}
            </span>
          </div>

          <div className="flex-1 overflow-y-auto divide-y divide-slate-100">
            {listError && (
              <div className="p-4 text-xs text-red-600">{listError}</div>
            )}

            {!loadingList && chamados.length === 0 && !listError && (
              <div className="p-8 text-center text-xs text-slate-500">
                Nenhum chamado encontrado com os filtros atuais.
              </div>
            )}

            {chamados.map((item) => {
              const active = selectedChamado?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSelectedId(item.id)}
                  className={`w-full text-left p-4 transition ${
                    active
                      ? "bg-gov-blueLight/60 border-l-4 border-l-gov-blue"
                      : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-gov-navy">
                      {item.protocolo}
                    </span>
                    <StatusPill status={item.status} />
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-800 truncate">
                    {item.orgao_uf}
                  </p>
                  <p className="text-xs text-slate-500 truncate">
                    {item.nome_responsavel} ·{" "}
                    <span
                      className={
                        item.ambiente === "Produção"
                          ? "font-semibold text-red-700"
                          : "text-sky-700"
                      }
                    >
                      {item.ambiente}
                    </span>
                  </p>
                  <p className="mt-1.5 text-[11px] text-slate-400">
                    {formatDateBR(item.created_at)}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Detalhe do Chamado */}
        <section className="lg:col-span-8 rounded-2xl border border-slate-200 bg-white shadow-sm overflow-y-auto max-h-[calc(100vh-170px)]">
          {!selectedChamado ? (
            <div className="flex h-full min-h-[300px] flex-col items-center justify-center p-8 text-center text-slate-400">
              <FileSearch className="h-10 w-10 mb-2 opacity-40" />
              <p className="text-sm">
                Selecione um chamado na lista ao lado para ver os detalhes.
              </p>
            </div>
          ) : (
            <div className="p-6 space-y-6">
              {/* Cabeçalho do Chamado */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-xl font-bold text-gov-navy font-mono">
                      {selectedChamado.protocolo}
                    </h2>
                    <StatusPill status={selectedChamado.status} />
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-semibold ${
                        selectedChamado.ambiente === "Produção"
                          ? "bg-red-100 text-red-800"
                          : "bg-sky-100 text-sky-800"
                      }`}
                    >
                      {selectedChamado.ambiente}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5" />
                    Aberto em {formatDateBR(selectedChamado.created_at)}
                  </p>
                </div>
              </div>

              {/* Metadados Técnicos */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="text-slate-500 block">Responsável</span>
                  <span className="font-semibold text-slate-800 mt-0.5 block">
                    {selectedChamado.nome_responsavel}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="text-slate-500 block">Órgão / UF</span>
                  <span className="font-semibold text-slate-800 mt-0.5 block">
                    {selectedChamado.orgao_uf}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Mail className="h-3 w-3" /> E-mail
                  </span>
                  <span className="font-semibold text-slate-800 mt-0.5 block truncate">
                    {selectedChamado.email}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="text-slate-500 flex items-center gap-1">
                    <Globe className="h-3 w-3" /> IP Público
                  </span>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-800">
                      {selectedChamado.ip_publico || "Não informado"}
                    </span>
                    {selectedChamado.ip_publico && (
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy("ip", selectedChamado.ip_publico!)
                        }
                        className="text-slate-400 hover:text-gov-blue"
                        title="Copiar IP"
                      >
                        {copiedField === "ip" ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
                <div className="sm:col-span-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <span className="text-slate-500 block">
                    x-kong-request-id
                  </span>
                  <div className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="font-mono font-semibold text-slate-800 break-all">
                      {selectedChamado.kong_request_id || "Não informado"}
                    </span>
                    {selectedChamado.kong_request_id && (
                      <button
                        type="button"
                        onClick={() =>
                          handleCopy("kong", selectedChamado.kong_request_id!)
                        }
                        className="text-slate-400 hover:text-gov-blue shrink-0"
                        title="Copiar x-kong-request-id"
                      >
                        {copiedField === "kong" ? (
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Resumo da IA */}
              <div className="rounded-xl border border-gov-blue/25 bg-gov-blueLight/40 p-4">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-gov-navy flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-gov-blue" />
                  Resumo Técnico Automático (IA)
                </h3>
                <p className="mt-2 text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                  {selectedChamado.resumo_ia}
                </p>
              </div>

              {/* Assistente Interno de Resolução N2 (Copiloto da Equipe Senasp) */}
              <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50/40 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-gov-navy flex items-center gap-2">
                      <Wrench className="h-4 w-4 text-indigo-600" />
                      Sugestão de Resolução — Copiloto Interno N2
                      <span className="rounded-full bg-indigo-100 px-2 py-0.5 text-[10px] font-semibold text-indigo-800">
                        Uso interno · salvo no chamado
                      </span>
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Orientação técnica para o atendente da Senasp (CAD
                      Configurações, Kong/Barramento, IP, Certificado/mTLS).
                      Não é visível ao órgão.
                    </p>
                  </div>

                  {assistantMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearAssistant}
                      disabled={assistantStreaming}
                      className="inline-flex items-center gap-1 rounded-lg border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-medium text-indigo-700 hover:bg-indigo-50 disabled:opacity-50 transition"
                      title="Limpar e gerar uma nova análise"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reiniciar análise
                    </button>
                  )}
                </div>

                {assistantMessages.length === 0 ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-dashed border-indigo-300 bg-white/80 p-4">
                    <p className="text-xs text-slate-600 leading-relaxed">
                      Clique ao lado para que a IA analise o histórico completo
                      deste chamado e sugira um{" "}
                      <strong>checklist passo a passo de resolução</strong> para
                      a equipe Senasp.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleAskAssistant("gerar_inicial")}
                      disabled={assistantStreaming}
                      className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-indigo-700 disabled:opacity-50 transition"
                    >
                      {assistantStreaming ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          Analisando chamado...
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-4 w-4" />
                          Gerar Sugestão de Resolução
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="space-y-3 max-h-[420px] overflow-y-auto rounded-xl border border-indigo-100 bg-white p-3.5">
                      {assistantMessages.map((msg, idx) => {
                        const isAnalyst = msg.role === "user";
                        return (
                          <div
                            key={idx}
                            className={`flex items-start gap-2.5 ${
                              isAnalyst ? "flex-row-reverse" : ""
                            }`}
                          >
                            <div
                              className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                                isAnalyst
                                  ? "bg-indigo-600 text-white"
                                  : "bg-gov-navy text-gov-yellow"
                              }`}
                            >
                              {isAnalyst ? (
                                <User className="h-3.5 w-3.5" />
                              ) : (
                                <Bot className="h-3.5 w-3.5" />
                              )}
                            </div>
                            <div
                              className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-xs ${
                                isAnalyst
                                  ? "bg-indigo-600 text-white"
                                  : "bg-slate-50 border border-slate-200 text-slate-800"
                              }`}
                            >
                              {isAnalyst ? (
                                <p className="whitespace-pre-wrap break-words leading-relaxed">
                                  {msg.content}
                                </p>
                              ) : msg.content ? (
                                <MarkdownMessage content={msg.content} />
                              ) : (
                                <div className="flex items-center gap-2 text-xs text-slate-500 py-1">
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                                  Elaborando orientação técnica N2...
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Atalhos rápidos para o atendente aprofundar */}
                    <div className="flex flex-wrap gap-1.5">
                      {ADMIN_COPILOT_CHIPS.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          disabled={assistantStreaming}
                          onClick={() => handleAskAssistant("perguntar", chip)}
                          className="rounded-full border border-indigo-200 bg-white px-3 py-1 text-[11px] font-medium text-indigo-800 hover:bg-indigo-100 disabled:opacity-50 transition"
                        >
                          {chip}
                        </button>
                      ))}
                    </div>

                    {/* Campo para pedir mais detalhes à IA */}
                    <div className="flex items-end gap-2">
                      <textarea
                        rows={2}
                        value={assistantInput}
                        onChange={(e) => setAssistantInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) {
                            e.preventDefault();
                            handleAskAssistant("perguntar");
                          }
                        }}
                        placeholder="Peça mais detalhes à IA sobre esta resolução (ex.: como conferir o vínculo no CAD Configurações, o que procurar no Kong...) — Enter envia"
                        className="flex-1 resize-none rounded-xl border border-indigo-200 bg-white px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                      />
                      <button
                        type="button"
                        onClick={() => handleAskAssistant("perguntar")}
                        disabled={assistantStreaming || !assistantInput.trim()}
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50 transition"
                      >
                        {assistantStreaming ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Send className="h-3.5 w-3.5" />
                        )}
                        Perguntar
                      </button>
                    </div>
                  </div>
                )}

                {assistantError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {assistantError}
                  </div>
                )}
              </div>

              {/* Formulário de Resposta Oficial e Status */}
              <form
                onSubmit={handleSaveUpdate}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-sm font-bold text-gov-navy">
                    Atendimento e Resposta Oficial
                  </h3>
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-semibold text-slate-600">
                      Status:
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) =>
                        setEditStatus(e.target.value as ChamadoStatus)
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold focus:border-gov-blue focus:outline-none"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Resposta Oficial da Equipe Senasp (visível ao integrador na
                    consulta por protocolo)
                  </label>
                  <textarea
                    rows={4}
                    value={editResposta}
                    onChange={(e) => setEditResposta(e.target.value)}
                    placeholder="Ex.: Cadastro de vínculo de agência realizado no CAD Configurações. Por favor, realize novo teste em Treinamento e confirme o retorno."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:border-gov-blue focus:outline-none focus:ring-2 focus:ring-gov-blue/20"
                  />
                </div>

                {saveMessage && (
                  <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                    <span>{saveMessage}</span>
                  </div>
                )}

                {saveError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {saveError}
                  </div>
                )}

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 rounded-xl bg-gov-blue px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-gov-blueDark disabled:opacity-50 transition"
                  >
                    {saving ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Salvando...
                      </>
                    ) : (
                      <>
                        <Save className="h-4 w-4" />
                        Salvar Status e Resposta Oficial
                      </>
                    )}
                  </button>
                </div>
              </form>

              {/* Histórico Completo da Conversa */}
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-3">
                  Histórico Completo da Conversa com a IA (
                  {selectedChamado.historico_chat?.length || 0} mensagens)
                </h3>

                {!selectedChamado.historico_chat ||
                selectedChamado.historico_chat.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-300 p-4 text-xs text-slate-500">
                    Nenhuma mensagem registrada antes do escalonamento.
                  </p>
                ) : (
                  <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    {selectedChamado.historico_chat.map((msg, idx) => {
                      const isUser = msg.role === "user";
                      return (
                        <div
                          key={idx}
                          className={`flex items-start gap-2.5 ${
                            isUser ? "flex-row-reverse" : ""
                          }`}
                        >
                          <div
                            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${
                              isUser
                                ? "bg-gov-blue text-white"
                                : "bg-gov-navy text-gov-yellow"
                            }`}
                          >
                            {isUser ? (
                              <User className="h-3.5 w-3.5" />
                            ) : (
                              <Bot className="h-3.5 w-3.5" />
                            )}
                          </div>
                          <div
                            className={`max-w-[85%] rounded-xl px-3.5 py-2.5 text-xs ${
                              isUser
                                ? "bg-gov-blue text-white"
                                : "bg-white border border-slate-200 text-slate-800"
                            }`}
                          >
                            {isUser ? (
                              <p className="whitespace-pre-wrap break-words leading-relaxed">
                                {msg.content}
                              </p>
                            ) : (
                              <MarkdownMessage content={msg.content} />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
