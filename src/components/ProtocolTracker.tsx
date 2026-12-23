"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileSearch,
  Loader2,
  MessageSquareText,
  Search,
} from "lucide-react";
import type { ChamadoPublico, ChamadoStatus } from "@/types/chamado";

interface ProtocolTrackerProps {
  initialProtocol?: string;
}

function StatusBadge({ status }: { status: ChamadoStatus }) {
  const styles: Record<ChamadoStatus, string> = {
    Aberto: "bg-amber-100 text-amber-800 border-amber-200",
    "Em Análise": "bg-blue-100 text-blue-800 border-blue-200",
    Resolvido: "bg-emerald-100 text-emerald-800 border-emerald-200",
  };

  const icons: Record<ChamadoStatus, React.ReactNode> = {
    Aberto: <Clock className="h-3.5 w-3.5" />,
    "Em Análise": <FileSearch className="h-3.5 w-3.5" />,
    Resolvido: <CheckCircle2 className="h-3.5 w-3.5" />,
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${styles[status]}`}
    >
      {icons[status]}
      {status}
    </span>
  );
}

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

export function ProtocolTracker({ initialProtocol = "" }: ProtocolTrackerProps) {
  const [protocolo, setProtocolo] = useState(initialProtocol);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [chamado, setChamado] = useState<ChamadoPublico | null>(null);

  async function buscarProtocolo(code: string) {
    const clean = code.trim().toUpperCase();
    if (!clean) return;

    setLoading(true);
    setError(null);
    setChamado(null);

    try {
      const res = await fetch(`/api/chamados/${encodeURIComponent(clean)}`);
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Protocolo não encontrado.");
      }
      setChamado(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Erro ao consultar protocolo."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (initialProtocol) {
      setProtocolo(initialProtocol);
      buscarProtocolo(initialProtocol);
    }
  }, [initialProtocol]);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    buscarProtocolo(protocolo);
  }

  return (
    <div className="mx-auto max-w-3xl py-6 px-4 space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gov-navy">
          Acompanhar Protocolo de Atendimento
        </h2>
        <p className="mt-1 text-sm text-slate-600">
          Digite o número do protocolo gerado ao escalonar sua conversa para
          consultar o status e a resposta oficial da equipe Senasp.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={protocolo}
              onChange={(e) => setProtocolo(e.target.value.toUpperCase())}
              placeholder="Ex.: CAD-2026-4821A9"
              className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm font-mono uppercase focus:border-gov-blue focus:outline-none focus:ring-2 focus:ring-gov-blue/20"
            />
          </div>
          <button
            type="submit"
            disabled={loading || !protocolo.trim()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-gov-blue px-5 py-2.5 text-sm font-semibold text-white hover:bg-gov-blueDark disabled:opacity-50 transition"
          >
            {loading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Consultando...
              </>
            ) : (
              "Consultar"
            )}
          </button>
        </form>

        {error && (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {chamado && (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50 px-6 py-4">
            <div>
              <span className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Protocolo
              </span>
              <h3 className="text-xl font-bold text-gov-navy font-mono">
                {chamado.protocolo}
              </h3>
            </div>
            <StatusBadge status={chamado.status} />
          </div>

          <div className="p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                <span className="block text-xs text-slate-500">Órgão / UF</span>
                <span className="font-semibold text-slate-800">
                  {chamado.orgao_uf}
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                <span className="block text-xs text-slate-500">Ambiente</span>
                <span
                  className={`inline-flex mt-0.5 rounded px-2 py-0.5 text-xs font-semibold ${
                    chamado.ambiente === "Produção"
                      ? "bg-red-100 text-red-800"
                      : "bg-sky-100 text-sky-800"
                  }`}
                >
                  {chamado.ambiente}
                </span>
              </div>
              <div className="rounded-xl bg-slate-50 p-3 border border-slate-100">
                <span className="block text-xs text-slate-500">Aberto em</span>
                <span className="font-semibold text-slate-800">
                  {formatDateBR(chamado.created_at)}
                </span>
              </div>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-1.5">
                Resumo Técnico do Chamado
              </h4>
              <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                {chamado.resumo_ia}
              </p>
            </div>

            <div>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-gov-navy mb-2 flex items-center gap-1.5">
                <MessageSquareText className="h-4 w-4 text-gov-blue" />
                Resposta Oficial da Equipe Senasp
              </h4>
              {chamado.resposta_oficial ? (
                <div className="rounded-xl border border-gov-blue/30 bg-gov-blueLight/40 p-4 space-y-2">
                  <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-line">
                    {chamado.resposta_oficial}
                  </p>
                  {chamado.respondido_em && (
                    <p className="text-xs text-slate-500">
                      Atualizado em {formatDateBR(chamado.respondido_em)}
                    </p>
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-sm text-slate-500">
                  Seu chamado está na fila de atendimento da equipe técnica da
                  Senasp. Assim que houver um parecer oficial, ele aparecerá
                  aqui.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
