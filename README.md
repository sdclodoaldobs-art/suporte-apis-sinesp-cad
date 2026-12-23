# Suporte APIs SINESP CAD

Aplicação web completa para que órgãos integradores diagnostiquem erros de integração com as **APIs do SINESP CAD e Barramento SINESP** com auxílio de Inteligência Artificial (**Google Gemini 2.5 Flash**) e, quando necessário, escalonem o atendimento para a equipe da **SENASP** através de uma página de gestão (`/admin`).

Baseada no **Manual Oficial de Integração com as APIs do SINESP CAD e Compartilhamento de Dados (versão 1.7 — 13/08/2026)**.

---

## Stack 100% Gratuita

- **Framework:** Next.js (App Router + TypeScript) + Tailwind CSS — pronto para deploy gratuito na **Vercel**
- **IA:** Google Gemini API (`@google/genai`, modelo `gemini-2.5-flash`) chamada exclusivamente no backend (`/api/chat` com streaming e `/api/chamados` para resumo automático)
- **Banco de Dados:** Supabase (`@supabase/supabase-js`) com PostgreSQL + Row Level Security (RLS)
- **Segurança:**
  - Chave `GEMINI_API_KEY` e `SUPABASE_SERVICE_ROLE_KEY` usadas **apenas no servidor**
  - Mascaramento automático de tokens `Bearer`, JWTs, `client_secret`, `api_key` e blocos `PRIVATE KEY` antes de persistir conversas no banco
  - Painel `/admin` protegido por cookie `HttpOnly` assinado via HMAC-SHA256

---

## Funcionalidades

### Portal do Integrador (`/`)
1. **Chat Inteligente com Streaming:** diagnóstico passo a passo aplicando as Regras Oficiais de Diagnóstico (mTLS ICP-Brasil A1, OAuth2, Kong 401/403/404/422/500/502, CAD Configurações, Compartilhamento Elasticsearch, Solicitante, Ponto de Referência e Geolocalização de Equipamentos).
2. **Chips de Atalho Rápido:** diagnósticos frequentes a um clique.
3. **Botão "Enviar Conversa para a Equipe Senasp":**
   - Pré-preenche automaticamente `x-kong-request-id`, ambiente (`Treinamento`/`Produção`) e IP público detectados no chat;
   - Gera resumo técnico automático via Gemini;
   - Salva histórico sanitizado no Supabase e retorna protocolo único (ex.: `CAD-2026-4821A9`) com botão de copiar.
4. **Aba "Acompanhar Protocolo":** consulta em tempo real do status (`Aberto`, `Em Análise`, `Resolvido`) e da **Resposta Oficial** da equipe Senasp.

### Painel da Equipe Senasp (`/admin`)
1. Login seguro validado contra `ADMIN_PASSWORD` no backend (cookie `HttpOnly` de 12h).
2. Listagem de chamados com filtro por status e busca por protocolo, órgão/UF, responsável ou `x-kong-request-id`.
3. Visualização completa dos metadados (com cópia rápida de IP e `x-kong-request-id`), resumo da IA e histórico completo da conversa.
4. Atualização de status e publicação da **Resposta Oficial**, imediatamente visível ao integrador.

---

## Passo a Passo de Configuração

### 1. Configurar o Supabase (Banco de Dados Gratuito)

1. Acesse [https://supabase.com](https://supabase.com) e crie uma conta gratuita (ou faça login).
2. Clique em **New Project**, escolha um nome (ex.: `suporte-sinesp-cad`), defina uma senha para o banco e selecione a região mais próxima (ex.: `South America (São Paulo)`).
3. Aguarde o provisionamento do projeto.
4. No menu lateral esquerdo, clique em **SQL Editor** → **New query**.
5. Copie todo o conteúdo do arquivo [`supabase_schema.sql`](./supabase_schema.sql) deste repositório, cole no editor e clique em **Run**.
   - Isso criará a tabela `public.chamados`, os índices, o trigger de `updated_at` e habilitará o **RLS** (bloqueando acesso público direto).
6. Para pegar as credenciais, vá em **Project Settings** (ícone de engrenagem) → **API**:
   - Copie a **Project URL** → será `NEXT_PUBLIC_SUPABASE_URL`
   - Em **Project API keys**, copie a chave **`service_role`** (secret) → será `SUPABASE_SERVICE_ROLE_KEY`

> **Atenção:** Nunca exponha a `service_role` no front-end nem faça commit dela no Git.

---

### 2. Obter a Chave Gratuita da API do Google Gemini

1. Acesse o Google AI Studio em [https://aistudio.google.com/apikey](https://aistudio.google.com/apikey).
2. Faça login com sua conta Google.
3. Clique em **Create API key** e selecione ou crie um projeto Google Cloud.
4. Copie a chave gerada → será `GEMINI_API_KEY`.

---

### 3. Executar Localmente (Opcional)

Pré-requisito: **Node.js 20+** instalado.

```bash
# 1. Instale as dependências
npm install

# 2. Crie o arquivo .env.local a partir do modelo
cp .env.example .env.local
```

Edite `.env.local` preenchendo:
```env
GEMINI_API_KEY=sua_chave_gemini
NEXT_PUBLIC_SUPABASE_URL=https://seu-projeto.supabase.co
SUPABASE_SERVICE_ROLE_KEY=sua_service_role_key
ADMIN_PASSWORD=sua_senha_forte_senasp
ADMIN_SESSION_SECRET=uma_string_aleatoria_longa
```

Inicie o servidor de desenvolvimento:
```bash
npm run dev
```

Acesse:
- Portal do Integrador: `http://localhost:3000`
- Painel da Equipe Senasp: `http://localhost:3000/admin`

---

### 4. Publicar Gratuitamente na Vercel

1. Suba este projeto para um repositório no **GitHub**, **GitLab** ou **Bitbucket** (certifique-se de que `.env.local` **não** foi versionado — ele já está no `.gitignore`).
2. Acesse [https://vercel.com](https://vercel.com) e faça login com sua conta Git.
3. Clique em **Add New…** → **Project** e importe o repositório `suporte-apis-sinesp-cad`.
4. Em **Framework Preset**, confirme que **Next.js** foi detectado automaticamente.
5. Expanda a seção **Environment Variables** e cadastre as 5 variáveis:
   - `GEMINI_API_KEY`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ADMIN_PASSWORD`
   - `ADMIN_SESSION_SECRET` (opcional, mas recomendado: use uma string aleatória longa)
6. Clique em **Deploy**.
7. Em poucos instantes sua aplicação estará no ar em `https://seu-projeto.vercel.app` (e o painel administrativo em `https://seu-projeto.vercel.app/admin`).

---

## Estrutura do Projeto

```text
suporte-apis-sinesp-cad/
├── supabase_schema.sql                   # Script SQL para criar a tabela chamados no Supabase
├── .env.example                          # Modelo das variáveis de ambiente
├── next.config.ts                        # Inclui src/data/base_conhecimento.md no bundle serverless
├── src/
│   ├── data/
│   │   └── base_conhecimento.md          # Manual SINESP CAD v1.7 consolidado para a IA
│   ├── lib/
│   │   ├── gemini.ts                     # Cliente Gemini 2.5 Flash + systemInstruction + resumo
│   │   ├── supabase.ts                   # Cliente Supabase server-side (service_role)
│   │   ├── admin-auth.ts                 # Sessão HttpOnly assinada via HMAC-SHA256
│   │   └── sanitize.ts                   # Mascaramento de segredos e extração de kong-id/ambiente/IP
│   ├── types/
│   │   └── chamado.ts                    # Tipagens TypeScript
│   ├── components/
│   │   ├── ChatPortal.tsx                # Interface do Portal do Integrador
│   │   ├── EscalationModal.tsx           # Modal de escalonamento com auto-preenchimento
│   │   ├── ProtocolTracker.tsx           # Consulta pública de protocolo
│   │   ├── AdminDashboard.tsx            # Painel administrativo da Senasp
│   │   └── MarkdownMessage.tsx           # Renderização Markdown/GFM das respostas da IA
│   └── app/
│       ├── page.tsx                      # Página inicial (/)
│       ├── admin/page.tsx                # Página de gestão (/admin)
│       └── api/
│           ├── chat/route.ts             # POST /api/chat (streaming Gemini)
│           ├── chamados/route.ts         # POST /api/chamados (escalonamento + resumo)
│           ├── chamados/[protocolo]/route.ts # GET /api/chamados/:protocolo
│           └── admin/
│               ├── login/route.ts        # GET/POST/DELETE /api/admin/login
│               └── chamados/
│                   ├── route.ts          # GET /api/admin/chamados
│                   └── [id]/route.ts     # PATCH /api/admin/chamados/:id
```
