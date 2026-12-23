# Base de Conhecimento Oficial — Manual de Integração APIs SINESP CAD e Compartilhamento de Dados (v1.7 — 13/08/2026)

> Documento técnico consolidado a partir do Manual Oficial de Integração com as APIs do SINESP CAD e Compartilhamento de Dados (versão 1.7).

---

## 1. Visão Geral e Pré-requisitos de Acesso

As APIs do SINESP CAD (Centro de Comando e Controle Integrado) e de Compartilhamento de Dados permitem:
- Consultar e registrar chamados (que geram automaticamente ocorrências);
- Consultar detalhes de ocorrências, chamados e unidades de serviço;
- Gerenciar pontos de referência, solicitantes e posições de equipamentos (geolocalização);
- Compartilhar dados de ocorrências, chamados e unidades de serviço entre órgãos integrados.

### 1.1. Solicitação ao Barramento SINESP
Enviar ofício para `sinesp.integracao@mj.gov.br` contendo:
- Nome do sistema/aplicação;
- CPF, Nome e E-mail do responsável técnico (receberá as credenciais);
- IP público da rede de saída;
- Certificado digital tipo **A1** (e-CPF ou e-CNPJ) nos formatos `.crt` ou `.cer`;
- CNPJ do órgão;
- Lista dos serviços desejados (ex.: CAD, Compartilhamento de Dados, Unidade de Serviço).

**Atenção ao e-mail de credenciais:**
- O link enviado tem validade de **48 horas** e **uso único**.
- **NÃO CLICAR** diretamente no link no cliente de e-mail (para evitar pré-leitura por antivírus/antispam): copiar o link e abrir no navegador.
- Credenciais fornecidas: `client_id`, `client_secret` e `api_key` (legado). Salvar em local seguro — não é possível recuperá-las posteriormente.

### 1.2. Cadastro no SINESP CAD (CAD Configurações)
Além da liberação no Barramento, a equipe do SINESP CAD realiza o cadastro interno vinculando o usuário (`sinesp-username`) a uma ou mais **agências** ou **centros de captação** no CAD. Sem esse vínculo, o acesso retorna erro de permissão (403).

---

## 2. Ambientes, URLs Base e Paths dos Serviços

| Ambiente | URL Base | Observação |
|---|---|---|
| **Treinamento** | `https://tre-barramento-apis.sinesp.gov.br` | Uso externo para testes (utilizar natureza `NAT-0541`) |
| **Produção** | `https://barramento-apis.sinesp.gov.br` | Uso externo em produção |
| **Homologação** | Exclusivo SENASP | **Não disponível** para órgãos externos |

### Regra Crítica da Versão 1.7 sobre Paths
> **IMPORTANTE:** O prefixo `/agente-campo/v3/` destina-se **exclusivamente** aos Serviços do CAD. Ele **NÃO** se aplica aos endpoints de Compartilhamento de Dados, Ponto de Referência, Solicitante e Geolocalização de Equipamentos.

| Serviço | Path |
|---|---|
| Obtenção de Token (OAuth2) | `/access-token` |
| Serviços do CAD (Chamados, Ocorrências, Naturezas, Agências, Regiões, Tipos de Via) | `/agente-campo/v3/...` |
| Compartilhamento de Chamados | `/cad-compartilhamento-dados/obter/chamado` |
| Compartilhamento de Ocorrências | `/cad-compartilhamento-dados/obter/ocorrencia` |
| Compartilhamento de Unidade de Serviço | `/cad-compartilhamento-dados/obter/unidade-servico` |
| Ponto de Referência (GET, POST, DELETE) | `/cad-configuracao-integracao/ponto-referencia` |
| Solicitante (GET, POST, DELETE) | `/cad-configuracao-integracao/solicitante` |
| Posição de Equipamento / Geolocalização (PUT) | `/cad-equipe-posicao-servico/posicao` |

---

## 3. Autenticação, mTLS e Token JWT

### 3.1. Exportação do Certificado A1 (`.pfx`)
- Certificado público em PEM com **cadeia completa (fullchain)**: no KeyStore Explorer, clicar com o botão direito no par de chaves -> `Export > Export Certificate Chain` -> escolher **Entire Chain** -> salvar como `.crt`.
- Chave privada em PEM **sem senha**: `Export > Export Private Key` -> formato **OpenSSL** -> **desmarcar** a opção `Encrypt` -> salvar como `.key`.

### 3.2. Requisição de Access Token
- **Endpoint:** `POST {BASE_URL}/access-token`
- **Requisitos:** mTLS (`--cert public.crt --key private.key`) + `Content-Type: application/json`
- **Body:**
```json
{
  "grant_type": "client_credentials",
  "client_id": "SEU_CLIENT_ID",
  "client_secret": "SEU_CLIENT_SECRET"
}
```
- **Resposta 200 OK:**
```json
{
  "expires_in": 7200,
  "token_type": "bearer",
  "access_token": "eyJhbGci..."
}
```
- Validade do token: **2 horas (7200s)**. Após expirar, gerar novo token.
- Uso nas demais requisições: `Authorization: Bearer <access_token>`.

---

## 4. Conceitos de Negócio do CAD e Headers Obrigatórios

- **Chamado vs. Ocorrência:** Não é possível criar uma ocorrência diretamente via API. O sistema externo registra um **Chamado** (`POST /agente-campo/v3/chamados`), e o motor de distribuição do CAD gera automaticamente uma ou mais **Ocorrências** conforme localização, natureza e configuração do centro de captação.
- **Natureza:** Código de classificação do evento. Para testes em Treinamento, usar `NAT-0541` ("teste de sistema"). A natureza deve estar cadastrada e associada ao tipo de agência do usuário.
- **Agências e Regiões (`listaAgencias`, `listaRegioes`):** Opcionais no registro de chamado. Se omitidos, o CAD identifica automaticamente pela localização e natureza. Se informados, devem pertencer ao centro de captação autorizado ao usuário, senão retorna erro de permissão.
- **Código na Origem (`codigoNaOrigem`):** Identificador opcional do sistema externo para correlação de protocolos.
- **Headers obrigatórios de auditoria (operações de escrita no CAD):**
  - `Authorization: Bearer <token>`
  - `sinesp-username`: nome exato do usuário cadastrado no CAD (não usar CPF formatado)
  - `cpf`: CPF válido do responsável (11 dígitos, somente números)
  - `nome`: nome do responsável pela operação

---

## 5. APIs do CAD (Prefixo: `/agente-campo/v3`)

### 5.1. Criar Chamado
- **Endpoint:** `POST /agente-campo/v3/chamados`
- **Headers obrigatórios:** `Authorization`, `sinesp-username`, `cpf`, `nome`, `Content-Type: application/json`
- **Campos raiz:**
  - `nomeSolicitante` (string, opcional, máx. 100)
  - `telefoneSolicitante` (string, opcional, 11 dígitos, sem máscara)
  - `estrangeiro` (boolean, **obrigatório**)
  - `natureza` (string, **obrigatório**, ex.: `"NAT-0541"`)
  - `narrativa` (string, **obrigatório**, máx. 4000)
  - `fatoOcorrendoNesteMomento` (boolean, opcional; se `true`, `dataFato` e `horaFato` são ignorados)
  - `dataFato` (string, **condicional** — obrigatório se `fatoOcorrendoNesteMomento = false`, formato `dd/mm/aaaa`)
  - `horaFato` (string, **condicional** — obrigatório se `fatoOcorrendoNesteMomento = false`, formato `hh:mm`)
  - `autorDoFatoNoLocal`, `autorDoFatoArmado`, `feridosComRiscoDeMorte`, `riscoDeTumulto`, `leiMariaPenha` (boolean, opcionais, padrão `false`)
  - `endereco` (objeto, **obrigatório**):
    - `tipoVia` (string, **obrigatório**: `VIA_URBANA`, `VIA_RURAL`, `RODOVIA_ESTADUAL`, `RODOVIA_FEDERAL`)
    - `codIBGEMunicipio` (integer, **obrigatório**, 7 dígitos, ex.: `3550308`)
    - `cep` (string, opcional, 8 dígitos sem máscara)
    - `logradouro`, `bairro`, `pontoReferencia` (string, **condicionais**: pelo menos UM dos três é obrigatório)
    - `numero`, `complemento`, `tipoLocal` (string, opcionais)
    - `latitude` (number, -90 a +90), `longitude` (number, -180 a +180)
  - `envolvidos` (array de objetos, opcional): `participacao`, `nome`, `sexo`, `racaCor`, `nacionalidade` (código RFB), `naturalidade`, `dataNascimento` (`dd/mm/aaaa`), `condicoes` (array), `identidadeGenero`, `orientacaoSexual`, `nomeMae`, `nomePai`, `profissao`, `telefone` (somente dígitos), `email`, `endereco` (`tipo`: `RESIDENCIAL`|`COMERCIAL`, `codIBGEMunicipio`, `logradouro`, `numero`, `bairro`, `cep`, `pontoReferencia`), `documentos` (array: `tipo`, `numero`, `nomeSiglaOrgao`, `uf`).
  - `veiculos` (array de objetos, opcional): `envolvimento`, `placaBrasileira`, `placa`, `uf`, `codIBGEMunicipio`, `pais`, `cor`, `marcaModelo`, `tipoVeiculo`, `emCondicoesDeslocamento` (`"SIM"`/`"NAO"`), `evadiu` (`"SIM"`/`"NAO"`), `nomeProprietario`, `chassi`, `renavam`, `motor`, `tipoDocumento`, `numeroDocumento`, `caracteristicas`.
  - `listaAgencias` (array, opcional): `[{ "siglaAgencia": "...", "codigoNaOrigem": "", "listaRegioes": [{ "siglaRegiao": "...", "codigoNaOrigem": "" }] }]`
- **Resposta 200 OK:** retorna `nroProtocoloChamado`, `uuidChamado` e array `ocorrencias` (com `uuidOcorrencia`, `siglaAgencia`, `nomeAgencia`, `siglaRegiao`, `nroProtocolo`, `dataHoraRegistro`).
- **Erros 400 comuns:**
  - `estrangeiro`, `natureza`, `dataFato`, `horaFato`, `endereco.codIBGEMunicipio` ou `endereco.tipoVia` ausente -> `"Parâmetro(s) necessário(s): \"<campo>\" não está presente."`
  - Nenhum de `logradouro`/`bairro`/`pontoReferencia` -> `"É necessário informar pelo menos um dos campos: Logradouro, Bairro ou Ponto de Referência"`
  - JSON malformado -> `"JSON parse error: Unexpected character ..."`

### 5.2. Detalhar Chamado
- **Endpoint:** `GET /agente-campo/v3/chamados/{uuidChamado}`
- **Headers:** `Authorization`, `sinesp-username` (obrigatório).

### 5.3. Complementar Chamado
- **Endpoint:** `POST /agente-campo/v3/chamados/{uuidChamado}/complementos`
- **Headers obrigatórios:** `Authorization`, `cpf`, `nome`, `sinesp-username`.
- **Body:** esquema `ComplementarChamadoCommand` (novas narrativas, envolvidos, mídias).

### 5.4. Listar Ocorrências
- **Endpoint:** `GET /agente-campo/v3/ocorrencias`
- **Headers obrigatórios:** `Authorization`, `sinesp-username`.
- **Regra:** Se a consulta retornar mais de 200 registros, a API retorna um aviso.
- **Filtros de Query:** `uuidAgencias` (array), `protocolo`, `uuidEquipe`, `uuidPessoaEquipe`, `dataInicio`, `dataFim`, `siglaUF`, `codIBGEMunicipio`, `logradouro`, `bairro`, `pontoReferencia`, `tipoLocal`, `latitude`, `longitude`, `raio`, `uuidRegioesAtuacao`, `uuidNatureza`, `situacoes`, `envolvidoNome`, `envolvidoNomeMae`, `envolvidoDataNascimento`, `envolvidoCPF`, `veiculoPlaca`.
- **Resposta 200 OK:** paginada (`metadados`: `paginaAtual`, `tamanhoPagina`, `totalRegistros`, `totalPaginas`; `dados`: array).

### 5.5. Detalhar Ocorrência
- **Endpoint:** `GET /agente-campo/v3/ocorrencias/{uuid}`

### 5.6. Alterar Código na Origem
- **Endpoint:** `PUT /agente-campo/v3/ocorrencias/{uuidOcorrencia}/codigo-na-origem`
- **Headers obrigatórios:** `Authorization`, `cpf`, `nome`, `sinesp-username`.
- **Body:** `{ "novoCodigoNaOrigem": "CHAMADO-2025-001" }`

### 5.7. Naturezas, Agências, Regiões e Tipos de Via
- `GET /agente-campo/v3/naturezas?uuidAgencia={uuid}` — lista naturezas da agência.
- `GET /agente-campo/v3/naturezas/{uuid}` — detalha natureza.
  - **ATENÇÃO:** O retorno desses endpoints de natureza **não traz o código da natureza** (ex.: `NAT-0541`) necessário para criar chamado. Para obter o código, consultar o **CAD Configurações**.
- `GET /agente-campo/v3/agencias` — lista agências disponíveis.
- `GET /agente-campo/v3/regioes-atuacao?uuidAgencia={uuid}` — lista regiões de atuação.
- `GET /agente-campo/v3/tipos-via` — lista tipos de via aceitos em `endereco.tipoVia`.

---

## 6. APIs de Compartilhamento de Dados

**Prefixo:** `/cad-compartilhamento-dados/obter/...` (NÃO usa `/agente-campo/v3/`).

### 6.1. Obter Registros por Período
- **Endpoint:** `POST /cad-compartilhamento-dados/obter/{tipo}`
  - `{tipo}`: `ocorrencia`, `chamado` ou `unidade-servico`.
  - **Regra:** Para `unidade-servico`, utilizar obrigatoriamente `tipoData: "carga"`.
- **Headers:** `Authorization: Bearer <token>`, `sinesp-username`, `Content-Type: application/json`.
- **Body:**
```json
{
  "timestampInicial": "2026-02-10T00:00:00.000000-0300",
  "timestampFinal": "2026-02-10T23:59:59.999999-0300",
  "tipoData": "carga",
  "offset": 0,
  "query": [{"term": {"diaSemanaDescricao": "Sexta"}}]
}
```
- **`tipoData`:**
  - `registro`: data/hora de criação original do registro.
  - `carga`: data/hora da última atualização do registro (`dataHoraCarga`). Ideal para sincronização incremental (não há versionamento; retorna sempre o estado mais recente).
- **Estratégia de Polling Recomendada:**
  1. Salvar `ultimaCarga`;
  2. Definir `timestampInicial = ultimaCarga`, `timestampFinal = agora - 1 minuto` (margem de segurança) e `tipoData = "carga"`;
  3. Paginar incrementando `offset = offset + registrosRecebidos` até obter `totalRegistros`;
  4. Atualizar `ultimaCarga = timestampFinal`.

### 6.2. Camada de Busca (Elasticsearch DSL no parâmetro `query`)
- **`match`:** busca textual analisada (full-text) em campos como `narrativa`, `logradouro`, `naturezaInicialDescricao`, `envolvidosObject.nome`.
- **`term`:** correspondência exata (sem análise). Usar extensão `.keyword` em campos textuais exatos (ex.: `codigoNaturezaInicial.keyword`, `leiMariaPenhaValor.keyword`, `envolvidosObject.uuid.keyword`) e `.raw` em `nomeMunicipio.raw`. Também usado em `id`/`_id`, `nrProtocolo`, `idMunicipio`, `siglaAgencia`, `autorFatoArmadoValor` (`"S"`/`"N"`).
- **`range`:** intervalos numéricos/datas (`gte`, `lte`, `gt`, `lt`) em `latitude`, `longitude`, `idMunicipio`, `anoRegistro`, `mesRegistro`.
- **`geo_distance`:** filtro por raio (ex.: `"10m"`).
  - **Regras Críticas:**
    1. Apontar estritamente para `"coordenadas"` (nunca `coordenadas.coordinates`, que causa falha de shard).
    2. Ordem obrigatória GeoJSON: **`[Longitude, Latitude]`** (inverter causa erro de projeção/busca incorreta).
- **`bool`:** consultas compostas com `"must": [...]` (lógica AND).

### 6.3. Obter Registro por UUID
- **Endpoint:** `GET /cad-compartilhamento-dados/obter/{tipo}/{uuid}`
- Retorna `{ totalRegistros, codigo, mensagem, registro }`.

---

## 7. API de Cadastro de Solicitante

**Base Path:** `/cad-configuracao-integracao/solicitante` (NÃO usa `/agente-campo/v3/`).
- Escopo isolado por Centro de Captação (`siglaCCO`).
- Header `sinesp-username` obrigatório apenas em **POST** e **DELETE**. No **GET**, apenas `Authorization: Bearer`.

### Endpoints
- `POST /cad-configuracao-integracao/solicitante` — cadastra solicitante e envolvidos; retorna UUID como string JSON.
- `GET /cad-configuracao-integracao/solicitante?siglaCCO=...&nome=...&telefone=...&pagina=1` — **obrigatório informar pelo menos um** de `siglaCCO`, `nome` ou `telefone` (máx. 20 registros/página).
- `DELETE /cad-configuracao-integracao/solicitante/{uuid}` — retorna `204 No Content` ou `404 Not Found`.

### Regras Críticas de Validação (erros 400 comuns)
- `siglaCCO` no POST é **string singular** (ex.: `"CCCI"`), **não array** — embora no GET retorne `siglasCCOs` (array).
- `telefone` na raiz é **integer** (apenas dígitos, DDD + número, ex.: `6140045678`).
- `nacionalidade` (integer): código RFB — para Brasil, usar **`105`** (31, 100, 205 são rejeitados).
- `dataNascimento`: formato obrigatório **`dd/mm/aaaa`** no POST (ISO `yyyy-mm-dd` causa erro 400; no GET retorna em ISO).
- `municipio` em `envolvidos[]`: **integer** (7 dígitos IBGE, ex.: `5300108`) no POST — embora no GET retorne como objeto `{ idMunicipio, nome, siglaUf }`. Enviar como objeto no POST causa `JSON parse error: Cannot deserialize...`.
- `cpf`: string de 11 dígitos sem pontos/traços.
- `condicoesEnvolvido`: array de strings (mesmo vazio `[]`).

---

## 8. API de Cadastro de Ponto de Referência

**Base Path:** `/cad-configuracao-integracao/ponto-referencia` (NÃO usa `/agente-campo/v3/`).
- Header `sinesp-username` obrigatório apenas em **POST** e **DELETE**.

### Endpoints
- `POST /cad-configuracao-integracao/ponto-referencia` — retorna UUID como string JSON.
- `GET /cad-configuracao-integracao/ponto-referencia?...` — **obrigatório** informar pelo menos um de (`siglaCCO` ou `siglasAgencia`) **E** pelo menos um de (`nome`, `UF` ou `municipio`). Máx. 20 registros/página. Nota: o objeto de paginação na resposta chama-se `metada` (sem o "t" final) e a lista `pontosReferencia`.
- `DELETE /cad-configuracao-integracao/ponto-referencia/{uuid}` — retorna `204` ou `404`.

### Regras Críticas de Validação (POST)
- Obrigatórios gerais: `nome` (string), `siglasCCO` (array de strings, min. 1), `tipoVia`, `tipoLocal`, `municipio` (**string de 7 dígitos** no POST — retorna objeto no GET; cuidado com planilhas Excel gerando `5300108.0`), `latitude` (**string** com ponto decimal, `-90` a `90`), `longitude` (**string** com ponto decimal, `-180` a `180`). Vírgula decimal causa `JSON parse error`.
- **Condicionais por `tipoVia`:**
  - `VIA_URBANA` ou `VIA_RURAL`: obrigatórios `logradouro` e `bairro` (`numero`, `cep` opcionais).
  - `RODOVIA_FEDERAL` ou `RODOVIA_ESTADUAL`: obrigatórios `rodovia` e `km`; **`logradouro` e `bairro` NÃO devem ser informados**.
- **TLS 1.2 / Ciphers:** Ajuste `DEFAULT@SECLEVEL=1` aplica-se apenas a scripts rodando **dentro da rede interna do Ministério da Justiça**. Para internet pública, o SSL padrão é suficiente.

---

## 9. API de Geolocalização de Equipamentos

- **Endpoint:** `PUT {BASE_URL}/cad-equipe-posicao-servico/posicao` (NÃO usa `/agente-campo/v3/`).
- **Segurança/Headers:** mTLS (ICP-Brasil A1), `Authorization: Bearer <token>`, `Sinesp-Username`, `Content-Type: application/json`.
- **Envio em Lote (Batch):**
```json
{
  "nomeSistema": "NOME_DO_SISTEMA_INTEGRADOR",
  "geolocalizacaoEquipamentos": [
    {
      "dataHora": "2026-05-29T13:30:18.668Z",
      "latitude": -9.971784756,
      "longitude": -67.8107638,
      "prefixo": "Bgtran - vt 201",
      "siglaAgencia": "GCM-CG"
    }
  ]
}
```
- **Regras de Negócio Críticas (para o ícone da viatura ficar VERDE no mapa):**
  1. O `prefixo` deve bater **exatamente** com o cadastro no **CAD Equipe**;
  2. A viatura deve estar vinculada a uma guarnição/equipe com status **"Em Serviço"** no momento do envio;
  3. **Regra dos 2 minutos + UTC:** `dataHora` deve estar obrigatoriamente em **UTC (Zero)** com atraso máximo de 2 minutos em relação ao relógio do servidor;
  4. **Formato exato:** ISO 8601 com **exatos 3 dígitos de milissegundos** terminando em `Z` (`2026-05-29T13:30:18.668Z`).
     - Nunca pegar horário local (ex.: Brasília) e apenas adicionar `Z` (gera defasagem de 3h e o ícone não fica verde).
     - Enviar microssegundos (6 casas) em vez de milissegundos (3 casas) pode causar **500 Internal Server Error**.
- **Resposta 200 OK:** `{ "resultado": [{ "sucesso": true, "mensagem": null }] }`.

---

## 10. Tabelas Parametrizadas (Valores Permitidos — erro `MSG-ER002` se inválido)

- **Tipos de Via (`endereco.tipoVia`):** `VIA_URBANA`, `VIA_RURAL`, `RODOVIA_ESTADUAL`, `RODOVIA_FEDERAL`
- **Sentido da Via (`endereco.sentido`):** `AMBOS`, `CRESCENTE`, `DECRESCENTE`, `IGNORADO`
- **Pista da Via (`endereco.pista`):** `DUPLA`, `SIMPLES`, `MARGINAL` (legados migrados: `AUXILIAR`->`MARGINAL`, `LATERAL`->`MARGINAL`, `CENTRAL`->`DUPLA`)
- **Faixa da Via (`endereco.faixaVia`):** `DIREITA`, `ESQUERDA`, `CENTRAL`, `DE_ACELERACAO`, `DE_DESACELERACAO`
- **Participação do Envolvido (`envolvidos[].participacao`):** `ADVOGADO`, `AUSENTE`, `AVERIGUADO`, `AUTOR`, `AUTOR_VITIMA`, `COMUNICANTE`, `CONDUTOR_VEICULAR`, `CONSELHEIRO_TUTELAR`, `DESAPARECIDO`, `FORAGIDO`, `INFRATOR`, `OUTRO`, `TESTEMUNHA`, `VITIMA`, `VITIMA_FATAL`
- **Sexo (`envolvidos[].sexo`):** `MASCULINO`, `FEMININO`, `NAO_DEFINIDO`
- **Raça/Cor (`envolvidos[].racaCor`):** `AMARELA`, `BRANCA`, `PARDA`, `IGNORADO`, `INDIGENA`, `PRETA`
- **Identidade de Gênero (`envolvidos[].identidadeGenero`):** `CIS`, `TRANS`, `TRAVESTI`, `BIGENERO`, `AGENERO`, `OUTROS`
- **Orientação Sexual (`envolvidos[].orientacaoSexual`):** `HETEROSSEXUAL`, `HOMOSSEXUAL`, `BISEXUAL`, `ASSEXUAL`, `OUTROS`
- **Condições do Envolvido (`envolvidos[].condicoes` / `condicoesEnvolvido`):** `ANDARILHO`, `CORTADOR_ENERGIA`, `DEFICIENTE_FISICO`, `DEFICIENTE_MENTAL`, `DEPENDENTE_QUIMICO`, `EM_SITUACAO_RUA`, `POLICIAL`, `TRANSEUNTE`, `TURISTA`, `VENDEDOR_AMBULANTE`
- **Tipo de Documento (`envolvidos[].documentos[].tipo`):** `CARTEIRA_TRABALHO`, `CERTIDAO_CASAMENTO`, `CERTIDAO_NASCIMENTO`, `CNH`, `CPF`, `CONSELHOS_PROFISSIONAIS`, `IDENTIDADE_FUNCIONAL`, `INSS`, `MINISTERIO_FAZENDA`, `PASSAPORTE`, `PIS_PASEP`, `RG`, `RIC`, `TITULO_ELEITORAL`, `RNE`
- **Tipos de Local (`endereco.tipoLocal` — códigos 1 a 69):** `ACAMPAMENTO_SEM_TERRA` (1), `AEROPORTO_PISTA_POUSO` (2), `ALDEIA_INDIGENA` (3), `AMBIENTE_VIRTUAL` (4), `AREA_EXTRACAO_MINERIO` (5), `AREA_FRONTEIRA` (6), `AREA_MILITAR` (7), `AREA_RURAL` (8), `ASSENTAMENTO_RURAL` (9), `ASSOCIACAO_SINDICATO` (10), `CARRO_TRANSPORTE_VALORES` (11), `CARVOARIA` (12), `CASA_NOTURNA` (13), `CEMITERIO` (14), `EM_VEICULO` (15), `EMBARCACAO` (16), `ESTABELECIMENTO_COMERCIAL` (17), `ESTABELECIMENTO_ENSINO` (18), `ESTABELECIMENTO_INDUSTRIAL` (19), `ESTABELECIMENTO_PRISIONAL` (20), `ESTABELECIMENTOS_SAUDE` (21), `ESTACAO_METRO_TREM` (22), `ESTACIONAMENTO` (23), `ESTADIO_ESPORTIVO` (24), `HOTEL_POUSADA_MOTEL` (25), `IGREJA_TEMPLO_MESQUITA` (26), `IMOVEL_ABANDONADO` (27), `INSTITUICAO_FINANCEIRA` (28), `MADEIREIRA_SERRALHERIA` (29), `OBRA_CONSTRUCAO_CIVIL` (30), `ONG_INSTITUICAO_FILANTROPICA` (31), `PARQUE_DIVERSOES` (32), `POSTO_COMBUSTIVEL` (33), `PRACA_PARQUE` (34), `PRAIA` (35), `QUILOMBO` (36), `REPARTICAO_PUBLICA` (37), `RESERVA_AMBIENTAL` (38), `RESIDENCIA` (39), `RIO_LAGO_REPRESA` (40), `SHOPPING` (41), `SUPERMERCADO` (42), `TERMINAL_ONIBUS` (43), `TERRENO_BALDIO` (44), `TRANSPORTE_COLETIVO` (45), `VIA_URBANA` (46), `VEGETACAO` (47), `DESCONHECIDO` (48), `OUTROS` (49), `CORRESPONDENTE_BANCARIO` (50), `FAZENDA_SITIO` (51), `BARREIRA_POLICIAL` (52), `CASA_ABRIGO_ASSISTENCIA` (53), `CLUBES_AGREMIAÇOES` (54), `CONCESSIONARIAS_PUBLICAS` (55), `ESPACO_AEREO` (56), `ESTABELECIMENTO_DIVERSAO_COLETIVA` (57), `ESTACAO_TRATAMENTO_AGUA_ESGOTOS` (58), `ESTACAO_FERROVIARIA` (59), `IGARAPE` (60), `INSTITUICAO_PRIVADA` (61), `INSTITUICAO_PUBLICA` (62), `LOCAL_PROSTITUICAO` (63), `MAR_OCEANO` (64), `PORTOS_MARINAS_ATRACADOUROS` (65), `USINAS_ENERGIA` (66), `ZONA_PERIURBANA` (67), `ZONA_URBANA` (68), `PONTO_TURISTICO` (69)
- **Envolvimento do Veículo (`veiculos[].envolvimento`):** `ROUBADO` (1), `FURTADO` (2), `ACAO_CRIMINOSA` (3), `ENTREGUE` (4), `CLONADO` (5), `SEQUESTRO` (6), `DESAPARECIDO` (7), `APREENDIDO` (9), `LOCALIZADO` (10), `RECUPERADO` (10), `ACIDENTE_TRANSITO` (15), `OUTROS` (16), `MEIO_EMPREGADO` (17)
- **Situações de Unidade de Serviço (`situacoesUnidadeServico`):** `AT` (Ativa), `IN` (Inativa), `EX` (Excluída), `ES` (Em Serviço), `EP` (Empenhada), `PO` (Em Pausa Operacional)
- **Tipo de Endereço de Envolvidos (`endereco.tipo` / `tipoEndereco`):** `RESIDENCIAL`, `COMERCIAL`
- **Nacionalidade (Tabela RFB):** `105` = Brasil (demais códigos conforme tabela RFB).

---

## 11. Códigos HTTP Comuns

- `200 OK`: requisição bem-sucedida.
- `201 Created`: recurso criado.
- `204 No Content`: exclusão bem-sucedida sem corpo.
- `400 Bad Request`: erro de validação (campos obrigatórios, formatos ou tabelas parametrizadas).
- `401 Unauthorized`: token ausente/inválido/expirado ou falha mTLS.
- `403 Forbidden`: sem permissão para agência/região, ACL no Barramento ou IP não liberado.
- `404 Not Found`: rota incorreta (`no Route matched`) ou UUID inexistente.
- `409 Conflict`: violação de regra de negócio (ex.: duplicidade).
- `422 Unprocessable Entity`: erro de validação semântica/campos condicionais.
- `500 Internal Server Error`: erro interno no servidor (ex.: microssegundos em `dataHora` da geolocalização ou bug interno).
- `502 Bad Gateway`: instabilidade no serviço de destino (se `Server: kong`) ou proxy/firewall local.
