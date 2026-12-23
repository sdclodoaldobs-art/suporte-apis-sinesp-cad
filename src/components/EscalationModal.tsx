"use client";

import React, { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Copy,
  Loader2,
  Send,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { extractDiagnosticsFromChat } from "@/lib/sanitize";
import type { ChamadoAmbiente, ChatMessage } from "@/types/chamado";

interface EscalationModalProps {
  isOpen: boolean;
  onClose: () => void;
  messages: ChatMessage[];
  onProtocolCreated?: (protocolo: string) => void;
}

interface CreatedResult {
  protocolo: string;
  status: string;
  resumo_ia: string;
  created_at: string;
}

export function EscalationModal({
  isOpen,
  onClose,
  messages,
  onProtocolCreated,
}: EscalationModalProps) {
  const [nomeResponsavel, setNomeResponsavel] = useState("");
  const [orgaoUf, setOrgaoUf] = useState("");
  const [email, setEmail] = useState("");
  const [ambiente, setAmbiente] = useState<ChamadoAmbiente>("Treinamento");
  const [ipPublico, setIpPublico] = useState("");
  const [kongRequestId, setKongRequestId] = useState("");
  const [observacao, setObservacao] = useState("");

  const [autoDetected, setAutoDetected] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreatedResult | null>(null);
  const [copied, setCopied] = useState(false);

  // Pré-preenche automaticamente ambiente, x-kong-request-id e IP quando o modal abre
  useEffect(() => {
    if (isOpen && !result) {
      const extracted = extractDiagnosticsFromChat(messages);
      setAmbiente(extracted.ambiente);
      if (extracted.kongRequestId && !kongRequestId) {
        setKongRequestId(extracted.kongRequestId);
      }
      if (extracted.ipPublico && !ipPublico) {
        setIpPublico(extracted.ipPublico);
      }
      setAutoDetected(Boolean(extracted.kongRequestId || extracted.ipPublico));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  if (!isOpen) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/chamados", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome_responsavel: nomeResponsavel,
          orgao_uf: orgaoUf,
          email,
          ambiente,
          ip_publico: ipPublico,
          kong_request_id: kongRequestId,
          observacao_adicional: observacao,
          historico_chat: messages,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Erro ao registrar o chamado.");
      }

      setResult(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Erro inesperado ao enviar o chamado."
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCopyProtocol() {
    if (!result?.protocolo) return;
    try {
      await navigator.clipboard.writeText(result.protocolo);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback silencioso
    }
  }

  function handleCloseAndReset() {
    const createdProto = result?.protocolo;
    setResult(null);
    setError(null);
    setObservacao("");
    onClose();
    if (createdProto && onProtocolCreated) {
      onProtocolCreated(createdProto);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="escalation-modal-title"
    >
      <div className="relative w-full max-w-xl max-h-[92vh] overflow-y-auto rounded-2xl bg-white shadow-2xl border border-slate-200">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 bg-gov-navy px-6 py-4 text-white rounded-t-2xl">
          <div>
            <h2
              id="escalation-modal-title"
              className="text-base font-semibold flex items-center gap-2"
            >
              <Send className="h-4 w-4 text-gov-yellow" />
              Enviar Conversa para a Equipe Senasp
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              O histórico da conversa e um resumo técnico gerado pela IA serão
              anexados automaticamente.
            </p>
          </div>
          <button
            type="button"
            onClick={result ? handleCloseAndReset : onClose}
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10 hover:text-white transition"
            aria-label="Fechar modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6">
          {result ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4">
                <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <h3 className="text-sm font-semibold text-emerald-900">
                    Chamado registrado com sucesso!
                  </h3>
                  <p className="text-xs text-emerald-800 mt-1">
                    Guarde o número de protocolo abaixo para acompanhar o status
                    e a resposta oficial da equipe Senasp na aba{" "}
                    <strong>Acompanhar Protocolo</strong>.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border-2 border-dashed border-gov-blue/40 bg-gov-blueLight/40 p-5 text-center">
                <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Número do Protocolo
                </span>
                <div className="mt-1.5 flex items-center justify-center gap-3">
                  <span className="text-2xl font-bold tracking-wide text-gov-navy font-mono">
                    {result.protocolo}
                  </span>
                  <button
                    type="button"
                    onClick={handleCopyProtocol}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-gov-blue px-3 py-1.5 text-xs font-medium text-white hover:bg-gov-blueDark transition"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        Copiado
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copiar
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-gov-blue" />
                  Resumo técnico gerado automaticamente
                </span>
                <p className="mt-2 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {result.resumo_ia}
                </p>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={handleCloseAndReset}
                  className="rounded-lg bg-gov-navy px-4 py-2 text-sm font-medium text-white hover:bg-gov-blueDark transition"
                >
                  Acompanhar este Protocolo
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {autoDetected && (
                <div className="flex items-center gap-2 rounded-lg bg-gov-blueLight/70 border border-gov-blue/20 px-3 py-2 text-xs text-gov-blueDark">
                  <Sparkles className="h-4 w-4 shrink-0 text-gov-blue" />
                  <span>
                    Preenchemos automaticamente dados técnicos detectados na sua
                    conversa. Revise antes de enviar.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nome do Responsável *
                  </label>
                  <input
                    type="text"
                    required
                    value={nomeResponsavel}
                    onChange={(e) => setNomeResponsavel(e.target.value)}
                    placeholder="Ex.: Maria Silva"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-gov-blue focus:outline-none focus:ring-2 focus:ring-gov-blue/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Órgão / UF *
                  </label>
                  <input
                    type="text"
                    required
                    value={orgaoUf}
                    onChange={(e) => setOrgaoUf(e.target.value)}
                    placeholder="Ex.: SSP/SP, PMMG, CBMDF"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-gov-blue focus:outline-none focus:ring-2 focus:ring-gov-blue/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    E-mail Institucional *
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="nome@orgao.gov.br"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-gov-blue focus:outline-none focus:ring-2 focus:ring-gov-blue/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ambiente *
                  </label>
                  <select
                    value={ambiente}
                    onChange={(e) =>
                      setAmbiente(e.target.value as ChamadoAmbiente)
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-gov-blue focus:outline-none focus:ring-2 focus:ring-gov-blue/20"
                  >
                    <option value="Treinamento">Treinamento (TRE)</option>
                    <option value="Produção">Produção (PROD)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    IP Público de Saída{" "}
                    <span className="font-normal text-slate-400">
                      (opcional)
                    </span>
                  </label>
                  <input
                    type="text"
                    value={ipPublico}
                    onChange={(e) => setIpPublico(e.target.value)}
                    placeholder="Ex.: 200.198.xxx.xxx"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-gov-blue focus:outline-none focus:ring-2 focus:ring-gov-blue/20"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    x-kong-request-id{" "}
                    <span className="font-normal text-slate-400">
                      (opcional)
                    </span>
                  </label>
                  <input
                    type="text"
                    value={kongRequestId}
                    onChange={(e) => setKongRequestId(e.target.value)}
                    placeholder="Header retornado pelo Kong"
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-mono focus:border-gov-blue focus:outline-none focus:ring-2 focus:ring-gov-blue/20"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observação adicional / Horário do teste{" "}
                  <span className="font-normal text-slate-400">(opcional)</span>
                </label>
                <textarea
                  rows={2}
                  value={observacao}
                  onChange={(e) => setObservacao(e.target.value)}
                  placeholder="Informe o horário exato do teste, client_id ou detalhes extras..."
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-gov-blue focus:outline-none focus:ring-2 focus:ring-gov-blue/20"
                />
              </div>

              <div className="flex items-start gap-2 rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-xs text-slate-600">
                <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Por segurança, eventuais tokens Bearer,{" "}
                  <code>client_secret</code> e chaves privadas presentes no
                  histórico são <strong>mascarados automaticamente</strong>{" "}
                  antes do envio.
                </span>
              </div>

              {error && (
                <div className="rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-lg bg-gov-blue px-4 py-2 text-sm font-semibold text-white hover:bg-gov-blueDark disabled:opacity-60 transition"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Gerando resumo e enviando...
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" />
                      Confirmar Escalonamento
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
