-- ==============================================================================
-- Suporte APIs SINESP CAD - Schema do Banco de Dados (Supabase / PostgreSQL)
-- ==============================================================================
-- Execute este script no SQL Editor do seu projeto Supabase.
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.chamados (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  protocolo TEXT NOT NULL UNIQUE,
  nome_responsavel TEXT NOT NULL,
  orgao_uf TEXT NOT NULL,
  email TEXT NOT NULL,
  ambiente TEXT NOT NULL CHECK (ambiente IN ('Treinamento', 'Produção')),
  ip_publico TEXT,
  kong_request_id TEXT,
  resumo_ia TEXT NOT NULL,
  historico_chat JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'Aberto' CHECK (status IN ('Aberto', 'Em Análise', 'Resolvido')),
  resposta_oficial TEXT,
  respondido_em TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Índices para consultas rápidas por protocolo, status, órgão e ordenação cronológica
CREATE INDEX IF NOT EXISTS idx_chamados_protocolo ON public.chamados (protocolo);
CREATE INDEX IF NOT EXISTS idx_chamados_status ON public.chamados (status);
CREATE INDEX IF NOT EXISTS idx_chamados_created_at ON public.chamados (created_at DESC);

-- Atualiza automaticamente o campo updated_at em qualquer UPDATE
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_chamados_updated_at ON public.chamados;
CREATE TRIGGER trg_chamados_updated_at
  BEFORE UPDATE ON public.chamados
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

-- Segurança: ativa Row Level Security (RLS) sem políticas para anon/authenticated.
-- Todo acesso ocorre exclusivamente via Route Handlers no backend Next.js
-- utilizando SUPABASE_SERVICE_ROLE_KEY (que ignora RLS de forma controlada).
ALTER TABLE public.chamados ENABLE ROW LEVEL SECURITY;
