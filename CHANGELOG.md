# Changelog

Registro das versões do **frontend-pfm**, unificado com a linha evolutiva do sistema **PFM**.

## [0.24.1] - 2026-12-19

- **Segurança & Dependências (`package.json`, `bun.lock`):**
  - Atualizados `vite` (`8.3.3 → 8.3.7`, correção crítica `GHSA-p4f5-76q4-ffq7`), `cross-spawn` (`7.0.6 → 7.1.1`) e `semver` (`6.3.1 → 6.3.2`, `7.8.5 → 7.8.6`).
- **Leitura local de PDF multi-documento (`src/services/nfPdf.ts`, `src/NfPanel.tsx`):**
  - Extração automática ampliada para NFS-e Nacional, NF-e (DANFE), CT-e (DACTE), NFC-e (DANFC-e), NF3e e NFCom, normalizando chaves com espaços, números com zeros à esquerda e valores BRL.
- **Modularização & Higiene do Repositório (`src/finance/`, `.gitignore`):**
  - Extraídos `src/finance/financeHelpers.ts` e `src/finance/FinanceCashflowSection.tsx` a partir de `src/FinancePanel.tsx`.
  - Documentação interna movida para `docs/` ignorada no `.gitignore` (mantendo apenas `README.md` e `CHANGELOG.md` no repositório).
  - Versão (`package.json`, `src/version.ts`) e cache PWA (`public/sw.js` → `pfm-shell-v0.24.1`) atualizados.

## [0.24.0] - 2026-12-14

- **Seletor pesquisável e agrupado de Tipos de NF (`src/NfTypeCombobox.tsx`, `src/NfPanel.tsx`, `src/NfPanel.css`):**
  - Substituído o `<select>` nativo de Tipo de NF por um combobox pesquisável (busca sem acento e case-insensitive), com abas rápidas por grupo fiscal (`NFS-e`, `NF-e`, `Varejo`, `Transp.`, `Util.`, `Outros`), cabeçalhos agrupados, navegação por teclado e layout responsivo.
- **Totais reais do filtro no Painel Financeiro (`src/FinancePanel.tsx`, `src/services/finance.ts`):**
  - Exibição de `Total Líquido (filtro)` e `Em Aberto (filtro)` consumindo `summary` agregado no SQL de `GET /finance/entries` (com fallback seguro), refletindo o total completo independente da paginação.
  - Versão (`package.json`, `src/version.ts`) e cache PWA (`public/sw.js` → `pfm-shell-v0.24.0`) atualizados.

## [0.23.2] - 2026-12-14

- **Atalho rápido "Próximo mês" em Contas a Pagar / Receber (`src/FinancePanel.tsx`, `src/data/tabGuides.ts`):**
  - Adicionado o preset `nextMonth` em `getDatePresets()`, `applyQuickPreset()` e nos botões de atalhos rápidos (`Próximo mês`), preenchendo automaticamente do 1º ao último dia do mês seguinte (com suporte a virada de ano e anos bissextos).
  - Atualizado o guia da aba Financeiro (`src/data/tabGuides.ts`) com o novo atalho.
  - Versão (`package.json`, `src/version.ts`) e cache PWA (`public/sw.js` → `pfm-shell-v0.23.2`) atualizados.

## [0.23.1] - 2026-12-13

- **Hotfix nos filtros de Valor e Ordenação (`src/FinancePanel.tsx`):**
  - Unificado o objeto `entriesQueryParams` entre `loadEntries` e o `useEffect` de busca reativa automática, corrigindo o envio de `minAmountCents`, `maxAmountCents` e `sortBy` ao digitar ou alternar filtros/ordenação em `GET /finance/entries`.
  - Versão (`package.json`, `src/version.ts`) e cache PWA (`public/sw.js` → `pfm-shell-v0.23.1`) atualizados.

## [0.23.0] - 2026-12-13

- **Parcelamento por linha e categoria em lote na Importação (`src/FinanceImportModal.tsx`, `src/FinancePanel.css`, `src/services/finance.ts`):**
  - Adicionada coluna **Parcelado** na tabela de pré-visualização permitindo ativar o carnê completo direto por item (com modo de valor, quantidade de parcelas `2–60`, dia do vencimento, data-base auto-calculada em padrões `X/Y`, detecção de parcelas anteriores já quitadas com ou sem juros e trava de segurança de `1.000` lançamentos por importação).
  - Adicionada barra **Aplicar categoria em lote** (`Preencher vazias` / `Aplicar em todas`) acima da tabela de pré-visualização.
- **Paginação e filtros sincronizados com o SQL do backend (`src/FinancePanel.tsx`, `src/services/finance.ts`):**
  - Filtros `Valor líquido mín./máx.` (com debounce de `300ms`) e `Ordenar por` enviados diretamente para `GET /finance/entries`, eliminando páginas incompletas causadas por filtragem pós-paginação em memória.
  - Versão (`package.json`, `src/version.ts`) e cache PWA (`public/sw.js` → `pfm-shell-v0.23.0`) atualizados.

## [0.22.0] - 2026-12-13

- **Importação via Planilha `.xlsx` / `.csv` e Fatura Nubank (`src/FinanceImportModal.tsx`, `src/FinancePanel.tsx`, `src/FinancePanel.css`, `src/services/finance.ts`):**
  - Botão **Importar Planilha** ao lado de *Exportar CSV* com fluxo guiado em 3 etapas: download do modelo Excel oficial `.xlsx` (com abas `Lancamentos` e `Instrucoes_e_Codigos`), upload de `.xlsx` ou `.csv` (incluindo faturas Nubank com preenchimento automático de vencimento/categoria padrão) e pré-visualização antes do lançamento.
  - Pré-visualização interativa e **editável inline** em todas as linhas não ignoradas (Tipo, Descrição, Vencimento, Categoria e Valor R$), com revalidação ao vivo (`Válida` / `Erro`), seleção automática ao corrigir pendências e atualização dinâmica dos totais.
  - Ajuste responsivo de larguras (`min(1320px, calc(100vw - 32px))`), especificidade `.fin-modal` para evitar quebra em linha dupla no mobile (`390×844`) e encaixe completo sem rolagem horizontal no desktop (`1440×900`).
  - Atualização da versão (`src/version.ts`, `package.json`) e cache PWA (`public/sw.js` → `pfm-shell-v0.22.0`).

## [0.21.1] - 2026-12-13

- **Cancelamentos/baixas em sequência sem travamento (`src/FinancePanel.tsx`, `src/services/toast.ts`):**
  - Reduzido o número de requisições após cancelar (`1 GET` em vez de `6`) e após baixar/estornar (`3 GETs` em vez de `7`), adiando a recarga dos relatórios do resumo para quando a aba **Fluxo de Caixa & Aging** for aberta.
  - Adicionada deduplicação de notificações de rate limit em `toast.ts` para não empilhar múltiplos alertas repetidos na tela.
- **Ocultação padrão com botão de exibição para cancelados, estornadas e inativos (`src/FinancePanel.tsx`, `src/services/finance.ts`):**
  - **Títulos Financeiros:** títulos `cancelados` ficam ocultos por padrão (`excludeCancelled=true`), com botão **`Mostrar cancelados` / `Ocultar cancelados`** ao lado de *Filtros avançados* (ou via filtro de Situação).
  - **Histórico de Baixas:** baixas estornadas e lançamentos de estorno ficam ocultos por padrão dentro do detalhe expandido do título, com botão **`Mostrar estornadas (N)` / `Ocultar estornadas (N)`**.
  - **Contas Bancárias, Categorias & Centros:** registros inativos ficam ocultos por padrão, com botão **`Mostrar inativos (N)` / `Ocultar inativos (N)`**.
  - Cache PWA atualizado para `pfm-shell-v0.21.1`.

## [0.21.0] - 2026-12-13

- **Nova aba Comprovantes (`src/ReceiptsPanel.tsx`, `src/ReceiptsPanel.css`, `src/services/receipts.ts`, `src/utils/imageCompress.ts`):**
  - Upload mobile/desktop de recibos de despesas (Combustível, Refeições, Transporte, Hospedagem, Materiais, Manutenção e Outros) com compressão automática até `1600px` e remoção de metadados EXIF/GPS no navegador, filtros rápidos, download de Pacote ZIP/CSV e conversão em 1 clique para Contas a Pagar.
- **Boletos PDF, Régua de Cobrança & Parcelas Retroativas (`src/BoletoReminderModal.tsx`, `src/FinancePanel.tsx`, `src/services/finance.ts`):**
  - Modal dedicado para anexar PDF do boleto, informar linha digitável, gerenciar lembretes automáticos (`D-20` até dias vencidos), disparar envio manual imediato e consultar histórico; assistente interativo no lançamento parcelado para pré-quitar parcelas anteriores à data de criação (inclusive com juros/atraso).
- **SMTP próprio separado para Notas Fiscais vs Cobranças (`src/CompanyManagementPanel.tsx`, `src/CompanyManagementPanel.css`, `src/services/companies.ts`):**
  - Seletor em 2 abas (**Notas Fiscais / Geral** e **Cobranças & Boletos (Opcional)**) permitindo cadastrar remetente dedicado de cobrança com fallback automático.
- **Apresentação & Guias atualizados (`src/PlatformPresentation.tsx`, `src/data/tabGuides.ts`):**
  - Atualização completa da landing **Conheça o PFM** (5ª aba demo para Comprovantes & Prestação, RBAC atualizado, 9 cards de recursos, roadmap `Etapas 1, 1.5 e 2A`) e de todos os 9 guias interativos das abas (incluindo Slide 5 no Financeiro).
- **Revisão de UI/UX mobile & redimensionamento (`FinancePanel.css`, `ReceiptsPanel.css`, `Dashboard.tsx`, `Dashboard.css`, `Management.css`, `CompanyManagementPanel.css`, `PlatformPresentation.css`):**
  - Correção de especificidade de `<input type="file">` oculto nos modais de boleto e comprovante, ajuste da barra de navegação superior em `768px` e auto-centralização no mobile, empilhamento de cabeçalhos abaixo de `1100px`, checkbox touch (`18x18px`), topbar não sticky em mobile na apresentação e atualização do cache PWA para `pfm-shell-v0.21.0`.

## [0.20.1] - 2026-12-10

- **Suporte a chave de acesso alfanumérica (DANFSe v2.0) no upload de NF (`src/services/nfPdf.ts`, `src/NfPanel.tsx`):**
  - Atualizada a extração automática de PDF (`CHAVE DE ACESSO DA NFS-e`) para capturar integralmente chaves alfanuméricas de `44` ou `50` caracteres (ex.: `1502400226703647900019700000000000172612700006HWO0`) sem truncar letras finais.
  - Atualizados o `<input>` (`pattern`, remoção de `inputMode="numeric"` restritivo e normalização alfanumérica em maiúsculas), a validação client-side do envio e o cache PWA (`pfm-shell-v0.20.1`).

## [0.20.0] - 2026-12-09

- **Guia interativo em slides em todas as abas (`src/TabGuideModal.tsx`, `src/TabGuideModal.css`, `src/data/tabGuides.ts`):**
  - Adicionado botão **`? Guia da aba`** no cabeçalho de todos os módulos do PFM (**Dashboard BI**, **Serviços**, **Clientes**, **Notas Fiscais**, **Financeiro**, **Minha Empresa**, **Privacidade LGPD** e **Painel Admin**).
  - Modal em slides renderizado via portal com barra de progresso, indicadores clicáveis, atalhos de teclado (`←`, `→`, `Esc`), temas **Escuro/Claro** e layout responsivo (`safe-area-inset` e empilhamento mobile), destacando principais ferramentas, como usar na prática e benefícios de cada aba.

## [0.19.2] - 2026-12-09

- **Endurecimento de CSP, Nginx e PWA (`vercel.json`, `nginx.conf`, `public/sw.js`, `src/InstallAppPrompt.tsx`, `src/version.ts`):**
  - Adicionado `upgrade-insecure-requests` na CSP (`vercel.json` e `nginx.conf`), removidas origens `localhost` da CSP do `nginx.conf`, replicados os cabeçalhos de segurança/HSTS em `location = /sw.js` e `/index.html`, endurecido o cache HTML do Service Worker (`response.type === 'basic'` sem `no-store`/`private`) e atualizado o cache PWA para `pfm-shell-v0.19.2`.
- **Gestão de sessão, JWT e camada HTTP (`src/services/api.ts`, `src/App.tsx`, `src/PrivacyPanel.tsx`):**
  - Adicionado evento global `pfm_unauthorized` em respostas `401` (preservando endpoints de validação de credencial), rejeição explícita de respostas `200` não-JSON, decodificação UTF-8 do JWT, gate de verificação de sessão no boot e exportação LGPD com data local e `revokeObjectURL` seguro.
- **Dashboard, multi-tenant e empresas (`src/Dashboard.tsx`, `src/CompanySelector.tsx`, `src/CompanyManagementPanel.tsx`):**
  - Reset completo de estado/filtros ao alternar unidade (`handleTenantChanged`), carregamento do overview sob demanda na aba ativa, ajuste de datas ISO sem desvio de fuso, backdrop e retry no seletor de empresas e preferência de códigos manuais aplicada sobre `activeCompany ?? motherCompany` com preservação da senha digitada na edição de usuário.
- **Notas Fiscais, Financeiro, Gestão, Admin e acessibilidade (`src/NfPanel.tsx`, `src/services/nfPdf.ts`, `src/FinancePanel.tsx`, `src/services/finance.ts`, `src/Management.tsx`, `src/PlatformAdmin.tsx`, `src/AdminPanel.tsx`, `src/ToastNotifications.tsx`, CSS):**
  - Validação client-side de PDF (assinatura `%PDF-` + limite de `10 MB`) e `disableFontFace`/`useSystemFonts: false` no PDF.js, correção de `normalizeMoney` em `src/services/nfPdf.ts` para separadores de milhar sem vírgula decimal, `React.lazy` com `Suspense` para code-splitting dos módulos principais (`App.tsx`, `Dashboard.tsx`), suporte a `-R$` em entradas monetárias, validação de `Content-Type` no export CSV, paginação em Serviços (`15/25/50/100`), guarda anti-race-condition, `minLength={8}` + `autoComplete="new-password"` no admin e região `aria-live` persistente nos toasts.

## [0.19.0] - 2026-12-08

- **SMTP próprio opcional por empresa em *Minha Empresa* (`src/CompanyManagementPanel.tsx`, `src/CompanyManagementPanel.css`, `src/services/companies.ts`):**
  - Adicionado card **"E-mail Próprio para Cobrança / NF"** exclusivo para `company_admin`, com seleção do catálogo fechado de 8 provedores homologados, porta/SSL somente leitura, alerta para uso de senha de aplicativo (2FA), campo write-only para senha SMTP, confirmação da senha atual da conta, aceite LGPD de conta dedicada e ações de salvar, testar conexão e remover credenciais em 1 clique.
- **Transparência de remetente no envio de Nota Fiscal (`src/NfPanel.tsx`):**
  - Exibido dinamicamente no modal de envio se o disparo usará o SMTP próprio configurado ou o remetente padrão da plataforma (incluindo tratamento específico para o modo consolidado entre matriz e filiais).
- **Documentação Legal LGPD (`src/LegalDocumentsModal.tsx`):**
  - Atualizados Termos de Uso e Política de Privacidade para a versão `2026-12-08-v3`, incorporando as regras para SMTP próprio opcional por empresa e a Res. CD/ANPD nº 32/2026 (adequação UE).
- **Refinamento de notificações (`src/AdminPanel.tsx`, `src/App.tsx`, `src/FinancePanel.tsx`, `src/PrivacyPanel.tsx`):**
  - Ajustados alertas de validação e aviso de expiração de sessão para `notifyWarning`.

## [0.18.0] - 2026-12-08

- **Filtros avançados em *Contas a Pagar / Receber* (`src/FinancePanel.tsx`, `src/FinancePanel.css`, `src/services/finance.ts`):**
  - Adicionados atalhos rápidos (`Todos`, `Vencidos`, `Vence hoje`, `Próx. 7 dias`, `Este mês`, `Mês anterior`, `A Pagar em aberto`, `A Receber em aberto`) com cálculo local de datas.
  - Adicionados busca em tempo real com debounce (`250ms`), período de vencimento (`Vencimento de`/`até`), ordenação (`Ordenar por`) e seletor de tamanho de página (`Por página`: `15`, `25`, `50`, `100`).
  - Adicionado painel expansível **Filtros avançados** com contador de filtros ativos (`Centro de Custo`, `Cliente / Fornecedor`, `Competência de`/`até`, faixa de `Valor líquido mín./máx.` e checkbox `Ocultar lançamentos intercompany`).
  - Adicionados chips de filtros ativos com remoção individual (`×`), botão `Limpar filtros`, faixa de resumo dinâmico (`Exibindo`, `Total Líquido`, `Em Aberto`), repasse do período de vencimento para `Exportar CSV` e layout responsivo validado em desktop e mobile (`390x844` e `360x740`).

## [0.17.0] - 2026-12-06

- **Configuração de Contato & PIX em *Minha Empresa* (`src/CompanyManagementPanel.tsx`, `src/CompanyManagementPanel.css`, `src/services/companies.ts`):**
  - Adicionado card **"Dados de Contato & E-mail de Nota Fiscal"** para o `company_admin` preencher e-mail (`Reply-To` e rodapé), telefone e chave PIX opcional (`Não incluir PIX`, `CNPJ automático`, `E-mail`, `Telefone`, `EVP`) com Banco opcional, exibindo Razão Social e CNPJ fixos como favorecido e aviso anti-phishing.
- **Modal endurecido de envio de Nota Fiscal (`src/NfPanel.tsx`, `src/NfPanel.css`):**
  - Removida a referência fixa redundante; o modal passa a exibir resumo fiscal somente leitura (Nº, Cliente, Valor BRL, Data BR), aviso de preenchimento verificado via *Minha Empresa* e apenas o campo editável **E-mail de destino**, enviando `{ nfId, destinationEmail }`.

## [0.16.1] - 2026-12-05

- **Correção de autopreenchimento indevido no código OTP (`src/App.tsx`, `src/App.css`):**
  - Adicionadas chaves (`key`) distintas em todos os `<form>` de autenticação (`login`, `register-form`, `register-code`, `forgot-email`, `forgot-reset`), evitando reutilização do nó `<input>` DOM entre etapas.
  - Convertido o campo de código da recuperação de senha (`#reset-code`) para estado controlado somente numérico (6 dígitos), com campo oculto de referência `autoComplete="username"` (`.sr-only-autofill`) e atributos `data-1p-ignore`/`data-lpignore`/`data-bwignore`/`data-form-type="otp"` em `#reset-code` e `#register-code` para impedir que gerenciadores de senha preencham o e-mail no campo do código.

## [0.16.0] - 2026-12-05

- **Instalação como aplicativo móvel (PWA):**
  - Adicionados `manifest.webmanifest`, ícones PNG (`192x192`, `512x512`, `maskable`, `apple-touch-icon.png`), `favicon.svg` da marca PFM, `offline.html` estático compatível com CSP e meta tags mobile/iOS em `index.html` com sincronização dinâmica de `theme-color`.
  - Implementado Service Worker `public/sw.js` com cache restrito a assets/shell da mesma origem (sem armazenar chamadas de API ou requisições com `Authorization`), headers em `nginx.conf` e `vercel.json`, e prompt in-app (`InstallAppPrompt.tsx`, `src/services/pwa.ts`) com suporte a `beforeinstallprompt` (Android/Desktop) e instruções para Safari iOS.
- **Responsividade mobile e redimensionamento de modais (`*.css`, `Dashboard.tsx`):**
  - Endurecido o redimensionamento de todos os modais (`CompanySelector`, `PlatformAdmin`, `FinancePanel`, `LegalDocumentsModal`, `NfPanel`, `Dashboard`) com centralização vertical segura (`align-items: flex-start` + `margin: auto 0`), cabeçalho fixo com corpo rolável, quebra segura de títulos/DPO e `@media (max-height: 540px)` para modo landscape e teclado virtual.
  - Convertidos grids mobile para `minmax(0, 1fr)` (evitando estouro horizontal por `<select>`/`input` largos), habilitada rolagem horizontal fluida em tabelas amplas (`FinancePanel`, `CompanyManagementPanel`, `AdminPanel`, `Dashboard`, `PlatformPresentation`), ocultadas colunas espaçadoras vazias em telas `<=600px` (`Management`, `NfPanel`) e ajustado posicionamento mobile de `ToastNotifications`.
- **Revalidação proativa de expiração JWT e alerta pré-expiração (`src/App.tsx`):**
  - Validação imediata do `exp` no carregamento inicial (limpando sessão expirada antes de renderizar o painel) e ao retornar à aba (`visibilitychange`).
  - Aviso preventivo 5 minutos antes do vencimento (`Sua sessão expira em 5 minutos. Salve seus lançamentos.`) e logout automático ao atingir 1 hora, alinhado ao TTL `1h` do backend.
- **Auto-formatação em tempo real de CPF e CNPJ (`src/utils/documentFormat.ts`):**
  - Adicionada máscara progressiva automática de CPF (`000.000.000-00`) e CNPJ (`00.000.000/0000-00`) durante digitação e colagem nos formulários de clientes, solicitação de cadastro, matriz/filiais, usuários e painel administrativo, mantendo `inputMode="numeric"` no mobile e preservando a posição do cursor.
  - Exibição formatada nas tabelas, detalhes e seletores de espaço sem alterar valores já mascarados pela LGPD (`***.XXX.XXX-**` e `ANON-...`) e mantendo o envio normalizado em dígitos.
- **Resiliência de rede e diagnóstico na camada HTTP (`src/services/api.ts`):**
  - Adicionado retry automático único (`350ms`) em requisições `GET`/`HEAD` quando ocorre falha transitória de socket/rede (ex.: conexão HTTP/2 ociosa derrubada pelo NAT), mantendo mutações (`POST`/`PATCH`/`DELETE`) sem retry para evitar duplicidade.
  - Adicionado log de diagnóstico (`console.warn('[PFM API] Network failure:', ...)`) expondo o erro original do `fetch` no console do navegador.

## [0.15.0] - 2026-11-28

- **Monitoramento alarmante de infraestrutura no Admin SaaS (`PlatformAdmin.tsx`, `PlatformAdmin.css`, `adminSystem.ts`):**
  - Adicionado banner de alerta no topo (`ALERTA PREVENTIVO` / `ALERTA CRÍTICO`) e estados visuais `NORMAL` / `ALERTA` / `CRÍTICO` nos cards quando memória ou armazenamento atingem os limites (`>= 70%` alerta, `>= 85%` crítico, `>= 55%/80%` swap).
  - Card de **Memória RAM · VPS & API** agora exibe uso vs limite real da VPS, barra de progresso com marcador de risco OOM (`85%`), consumo/limite do container da API e uso de Swap/ZRAM.
  - Adicionado card de **Armazenamento · Disco VPS** com uso vs limite total do disco, espaço livre, tamanho do banco PostgreSQL e tamanho da pasta de PDFs (`archives/`), reorganizando o grid superior para `3x2`.
- **Seletor de Espaços (`WorkspacePicker`), Conta Pessoal in-app e tratamento explícito de erros de API:**
  - Adicionado `WorkspacePicker` pós-login para usuários com múltiplos espaços (Matriz consolidada, Filiais e Espaço Pessoal CPF), além de criação de Conta Pessoal (CPF) in-app via `POST /companies/personal` tanto no seletor inicial quanto no `CompanySelector`.
  - Melhorada a camada `src/services/api.ts` com classificação tipada de falhas (`network`, `route`, `server`, `http`) e banners visíveis `.api-error-banner` com botão "Tentar novamente" no `Dashboard`, `FinancePanel`, `Management`, `NfPanel` e `WorkspacePicker`.
  - Hardening de segurança: validação de magic bytes `%PDF-` e `enableXfa: false` no parser `pdfjs-dist` (`nfPdf.ts`), além de normalização de padding base64url na decodificação de payload JWT.

## [0.14.2] - 2026-11-28

- Versão alinhada com o release `v0.14.2` do backend (sincronização do Nginx de produção e hardening de PDF). Headers de segurança do domínio `pfm.derikdev.cloud` verificados em produção (CSP, HSTS, `X-Frame-Options`, `Permissions-Policy`, `Referrer-Policy`, `nosniff`).

## [0.14.1] - 2026-11-28

- **Manutenção de segurança e alinhamento de release (`v0.14.1`):**
  - Verificação de dependências (`bun audit fix`): o único aviso moderado restante (`minimatch` via `eslint` / `typescript-eslint`) restringe-se a `devDependencies` (ferramentas de lint em desenvolvimento, ausentes do bundle estático gerado em `dist/`) e aguarda faixa `^11` nos pacotes upstream.
  - Versão alinhada com o release `v0.14.1` do backend.

## [0.14.0] - 2026-11-28

- **Contas Pessoais (CPF) & Onboarding Unificado:**
  - Adicionado seletor `Empresa (CNPJ)` vs `Uso Pessoal (CPF)` na tela de cadastro (`App.tsx`) com ativação imediata via código OTP no e-mail para contas CPF.
  - Navegação dedicada para contas pessoais (`Dashboard.tsx`, `CompanySelector.tsx`): exibe **Financeiro**, **Serviços**, **Clientes** e **Privacidade (LGPD)**, ocultando Dashboard BI, Notas Fiscais, Minha Empresa e criação de filiais.
  - Lançamentos financeiros em contas CPF sem vínculo obrigatório com cliente cadastrado (`FinancePanel.tsx`, com campo opcional de estabelecimento/pessoa) e identificação `PF · CPF` / `PJ · CNPJ` no Admin SaaS e Privacidade (`PlatformAdmin.tsx`, `PrivacyPanel.tsx`, `PlatformPresentation.tsx`).

- **Códigos Automáticos/Manuais e Correção de Modais Financeiros:**
  - Ocultação do campo Código por padrão ao criar Categorias e Centros de Custo (geração automática), com opção administrativa para habilitar código manual no Painel Financeiro, modal de novo título, Minha Empresa e Central SaaS.
  - Corrigido recorte de viewport nos modais de `FinancePanel.css` / `FinancePanel.tsx` (removendo `transform` persistente em `.fin-view` e adicionando `.fin-modal-header` fixo com botão fechar e rolagem em `.fin-modal-body`).

## [0.13.3] - 2026-11-28

- **Versionamento e Blindagem Financeiro/LGPD:**
  - Definida versão oficial `0.13.3` em `package.json`, injetada no build via `vite.config.ts` (`src/version.ts`), visível na tela de login/acesso e no rodapé de todas as páginas (`App.tsx`, `Dashboard.tsx`, `PlatformPresentation.tsx`).
  - Retry seguro com chave estável de `Idempotency-Key` em `FinancePanel.tsx` e contabilização de `deletedExpiredIdempotencyKeys` em `services/privacy.ts`.

## [0.13.2] - 2026-11-27

- Sanitização completa da página pública de apresentação para usar exclusivamente exemplos fictícios (`PlatformPresentation.tsx`).

## [0.13.1] - 2026-11-27

- Reescrita da apresentação pública em linguagem acessível para empresários, com comparativo prático, passo a passo em 4 etapas e FAQ.

## [0.13.0] - 2026-11-27

- Criada a apresentação pública da plataforma (`PlatformPresentation`) com demonstrativo interativo, roadmap Financeiro/Contabilidade e atalho na tela de login.

## [0.12.0] - 2026-11-26

- **Módulo Financeiro — Fase 1:** painel completo (`FinancePanel.tsx`), toasts globais no topo (`ToastNotifications`), bordas suaves globais de hover/foco (`index.css`) e correções de tabela/lint.

## [0.11.0] - 2026-11-25 - 2026-11-26

- Hardening de segurança (CSP, Nginx não-root, sincronização de sessão/token) e redesign visual completo para temas Light e Dark.

## [0.10.0] - 2026-11-24

- Conformidade LGPD (Termos/DPA, Portal de Privacidade, anonimização, metadados ANPD e DPO dinâmico) e rebranding para **PFM**.

## [0.9.0] - 2026-11-20 - 2026-11-24

- Suporte Multi-Tenant hierárquico (Matriz/Filiais + visão consolidada), separação Admin SaaS × Company Admin, onboarding de empresa e recuperação de senha via OTP.

## [0.8.0] - 2026-11-15 - 2026-11-20

- Transformação do Dashboard em painel analítico (BI) com filtros cruzados, drill-down e padrão Master-Detail nas listagens.

## [0.7.0] - 2026-11-08

- Envio de Notas Fiscais por e-mail com anexo PDF e ajustes de layout na tabela de notas.

## [0.6.0] - 2026-11-02

- Leitura local e preview modal de PDF de Notas Fiscais, download, reanexo, reativação e detalhes expansíveis.

## [0.5.0] - 2026-11-01

- Primeiro lançamento em produção integrado ao `backend-pfm` (deploy Vercel, painel administrativo, perfis de usuário e troca obrigatória de senha).
