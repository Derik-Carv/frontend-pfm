export type TabGuideId =
  | 'overview'
  | 'services'
  | 'clients'
  | 'nf'
  | 'finance'
  | 'company'
  | 'privacy'
  | 'admin'

export interface TabGuideSlide {
  badge: string
  icon: string
  title: string
  summary: string
  tools: string[]
  howToUse: string[]
  benefits: string[]
}

export interface TabGuideConfig {
  id: TabGuideId
  tabLabel: string
  eyebrow: string
  subtitle: string
  slides: TabGuideSlide[]
}

export const TAB_GUIDES: Record<TabGuideId, TabGuideConfig> = {
  overview: {
    id: 'overview',
    tabLabel: 'Dashboard (BI)',
    eyebrow: 'GUIA DA ABA · BUSINESS INTELLIGENCE',
    subtitle: 'Explore indicadores, gráficos cruzados e detalhamento financeiro sem risco de alterar registros.',
    slides: [
      {
        badge: 'Slide 1 · Indicadores',
        icon: '📊',
        title: 'KPIs Executivos & Filtros Analíticos',
        summary: 'Acompanhe Valor Total, Ticket Médio, Serviços Concluídos e Pendentes com atualização em tempo real.',
        tools: [
          'Cards de KPI clicáveis (atuam como filtros rápidos)',
          'Barra de filtros por cliente, faixa de preço e período',
          'Badges removíveis de filtros ativos e botão Limpar tudo',
        ],
        howToUse: [
          'Clique em qualquer card de KPI (como Concluídos ou Pendentes) para filtrar a visão instantaneamente.',
          'Combine cliente, valor mínimo/máximo e intervalo de datas na barra de filtros analíticos.',
          'Use "Sincronizar dados" no topo sempre que quiser atualizar os indicadores com o servidor.',
        ],
        benefits: [
          'Leitura gerencial em segundos, sem precisar montar planilhas externas.',
          'Foco imediato nos gargalos e oportunidades de maior valor.',
        ],
      },
      {
        badge: 'Slide 2 · Gráficos',
        icon: '📈',
        title: 'Gráficos Interativos com Filtro Cruzado',
        summary: 'Compare Top 3 Maiores Valores, Datas Recentes e Datas Antigas com navegação direta ao registro.',
        tools: [
          'Cross-filtering (filtro cruzado) ao clicar em qualquer barra',
          'Modo Tela Cheia para apresentações e análise detalhada',
          'Destaque visual automático do serviço selecionado',
        ],
        howToUse: [
          'Clique em uma barra de qualquer gráfico para isolar aquele serviço e abrir o painel de aprofundamento.',
          'Clique novamente na mesma barra para remover o filtro cruzado.',
          'Use o botão de expandir no canto do card para visualizar o gráfico em tela cheia.',
        ],
        benefits: [
          'Identificação visual imediata de contratos relevantes e serviços antigos em aberto.',
          'Experiência analítica inspirada em ferramentas de BI, leve e rápida até no celular.',
        ],
      },
      {
        badge: 'Slide 3 · Drill-Down',
        icon: '🔎',
        title: 'Tabela Analítica & Aprofundamento Seguro',
        summary: 'Inspecione registros com paginação configurável e drill-through em modo 100% somente leitura.',
        tools: [
          'Tabela analítica paginada (5, 10, 20 ou 50 itens por página)',
          'Painel de Aprofundamento Analítico por serviço ou cliente',
          'Ambiente protegido somente leitura (zero risco de edição acidental)',
        ],
        howToUse: [
          'Clique em qualquer linha da tabela analítica ou no nome de um cliente para abrir o detalhamento completo.',
          'Ajuste a quantidade de itens por página conforme sua tela.',
          'Para cadastrar ou editar registros, utilize as abas operacionais Serviços ou Clientes.',
        ],
        benefits: [
          'Segurança operacional para gestores e observadores consultarem dados livremente.',
          'Visão consolidada de Matriz e Filiais ao alternar o seletor de unidade no topo.',
        ],
      },
    ],
  },

  services: {
    id: 'services',
    tabLabel: 'Serviços',
    eyebrow: 'GUIA DA ABA · GESTÃO OPERACIONAL',
    subtitle: 'Cadastre, acompanhe e atualize toda a carteira de serviços da sua empresa.',
    slides: [
      {
        badge: 'Slide 1 · Cadastro',
        icon: '🛠️',
        title: 'Cadastro & Atualização de Serviços',
        summary: 'Registre serviços vinculados a clientes ativos com valor, datas de execução, status e observações.',
        tools: [
          'Botão "+ Novo serviço" com validação de cliente e valores',
          'Controle de status operacional (Fila, Em Andamento, Finalizado)',
          'Suporte a valores decimais no padrão brasileiro (vírgula ou ponto)',
        ],
        howToUse: [
          'Clique em "+ Novo serviço", selecione o cliente ativo e informe nome, valor, data inicial e detalhes.',
          'Para editar, expanda a linha desejada e clique em "Editar serviço".',
          'Salve apenas os campos alterados — o formulário preserva o contexto de cada item.',
        ],
        benefits: [
          'Padronização completa dos atendimentos e contratos em um só lugar.',
          'Atualização instantânea no Dashboard BI após cada salvamento.',
        ],
      },
      {
        badge: 'Slide 2 · Consulta',
        icon: '📋',
        title: 'Lista Paginada & Expansão Master-Detail',
        summary: 'Navegue por grandes volumes de serviços com leveza no desktop e no celular.',
        tools: [
          'Paginação configurável (15, 25, 50 ou 100 serviços por página)',
          'Busca instantânea por nome, cliente, status ou detalhes',
          'Linha expansível em acordeão (clique em qualquer ponto da linha)',
        ],
        howToUse: [
          'Digite na barra de busca no topo para localizar rapidamente qualquer serviço.',
          'Clique em uma linha para abrir detalhes completos, datas e botão de edição.',
          'Use os controles de paginação no rodapé para navegar sem travar o navegador.',
        ],
        benefits: [
          'Interface limpa com foco no essencial e excelente desempenho em smartphones.',
          'Menos rolagem e acesso rápido aos detalhes de cada operação.',
        ],
      },
      {
        badge: 'Slide 3 · Integração',
        icon: '🔗',
        title: 'Conectado ao Financeiro e Notas Fiscais',
        summary: 'Cada serviço cadastrado serve de base direta para faturamento, cobrança e emissão fiscal.',
        tools: [
          'Geração de títulos a receber a partir de serviços no Financeiro',
          'Vinculação direta em Notas Fiscais (PDF)',
          'Separação automática por unidade (Matriz e Filiais)',
        ],
        howToUse: [
          'Mantenha o valor e o cliente do serviço sempre atualizados nesta aba.',
          'Na aba Financeiro, use "Gerar de Serviço" para criar o título a receber automaticamente.',
          'Na aba Notas Fiscais, vincule a NF ao serviço correspondente no momento do upload.',
        ],
        benefits: [
          'Elimina redigitação entre operação, faturamento e controle financeiro.',
          'Rastreabilidade ponta a ponta do serviço prestado até o recebimento em caixa.',
        ],
      },
    ],
  },

  clients: {
    id: 'clients',
    tabLabel: 'Clientes',
    eyebrow: 'GUIA DA ABA · CARTEIRA DE CLIENTES',
    subtitle: 'Centralize dados cadastrais de clientes PF e PJ com máscara automática e conformidade LGPD.',
    slides: [
      {
        badge: 'Slide 1 · Cadastro PF/PJ',
        icon: '👥',
        title: 'Cadastro Unificado com Máscara Automática',
        summary: 'Cadastre pessoas físicas e jurídicas com validação de duplicidade e formatação em tempo real.',
        tools: [
          'Botão "+ Novo cliente" com Razão Social, Nome Fantasia, CPF e CNPJ',
          'Auto-formatação progressiva de CPF e CNPJ durante digitação ou colagem',
          'Validação automática de duplicidade pelo servidor',
        ],
        howToUse: [
          'Clique em "+ Novo cliente" e preencha Razão Social e Nome Fantasia.',
          'Digite ou cole apenas os números de CPF ou CNPJ — a máscara é aplicada automaticamente.',
          'Salve para disponibilizar o cliente imediatamente em Serviços, NFs e Financeiro.',
        ],
        benefits: [
          'Reduz erros de digitação de documentos fiscais.',
          'Base única compartilhada entre todos os módulos da empresa.',
        ],
      },
      {
        badge: 'Slide 2 · Organização',
        icon: '🔍',
        title: 'Busca, Paginação & Detalhes em 1 Clique',
        summary: 'Localize qualquer cliente e consulte situação cadastral sem abrir múltiplas telas.',
        tools: [
          'Tabela responsiva com Nome Fantasia, Documento e Situação (Ativo/Inativo)',
          'Expansão em acordeão com Razão Social, CPF/CNPJ formatado e ações',
          'Paginação configurável e busca rápida na página',
        ],
        howToUse: [
          'Use o campo "Buscar clientes" para filtrar rapidamente por nome ou documento.',
          'Clique na linha do cliente para expandir os dados completos e o botão "Editar cliente".',
          'Altere o número de itens por página no rodapé para navegar por carteiras grandes.',
        ],
        benefits: [
          'Leitura limpa mesmo em telas pequenas de celular.',
          'Agilidade na conferência de documentos antes de emitir notas ou cobranças.',
        ],
      },
      {
        badge: 'Slide 3 · LGPD',
        icon: '🛡️',
        title: 'Governança & Anonimização LGPD',
        summary: 'Proteja os dados dos seus clientes respeitando a legislação brasileira de privacidade.',
        tools: [
          'Controle de status Ativo / Inativo',
          'Anonimização LGPD de dados pessoais sensíveis (perfis autorizados)',
          'Preservação do histórico fiscal e financeiro sem expor PII',
        ],
        howToUse: [
          'Expanda o cadastro do cliente para revisar seus dados e status.',
          'Quando houver solicitação formal de exclusão, utilize a ação de anonimização com confirmação.',
          'Registros anonimizados mantêm a integridade contábil sem expor dados pessoais.',
        ],
        benefits: [
          'Conformidade prática com a LGPD sem quebrar relatórios financeiros antigos.',
          'Mais segurança jurídica para sua empresa e confiança para seus clientes.',
        ],
      },
    ],
  },

  nf: {
    id: 'nf',
    tabLabel: 'Notas Fiscais',
    eyebrow: 'GUIA DA ABA · DOCUMENTOS FISCAIS',
    subtitle: 'Importe PDFs com leitura automática, consulte notas, envie por e-mail e audite desativações.',
    slides: [
      {
        badge: 'Slide 1 · Upload Inteligente',
        icon: '📄',
        title: 'Importação de NF com Leitura Automática de PDF',
        summary: 'Envie o PDF da nota fiscal e deixe o PFM preencher os campos principais automaticamente.',
        tools: [
          'Leitor local de PDF (extrai Número, Chave de Acesso, Emissão e Valor)',
          'Indicadores de confiança (alta, média ou baixa) para revisão humana',
          'Validação de formato PDF, chave de 44/50 dígitos e vínculo com Cliente/Serviço',
        ],
        howToUse: [
          'Clique em "Upload de NF" e selecione o arquivo PDF da nota fiscal.',
          'Confira os campos preenchidos automaticamente e selecione o Tipo de NF, Cliente e Serviço.',
          'Clique em salvar para validar e armazenar o PDF vinculado ao registro.',
        ],
        benefits: [
          'Economiza tempo eliminando digitação manual de chaves de 44 dígitos.',
          'Processamento local no navegador com validação rigorosa de integridade.',
        ],
      },
      {
        badge: 'Slide 2 · Consulta & PDF',
        icon: '🗂️',
        title: 'Filtros Fiscais & Visualização Integrada',
        summary: 'Encontre notas rapidamente por número, chave, faixa de valor, período ou situação.',
        tools: [
          'Filtro por Status (Ativas, Inativas e Canceladas)',
          'Busca por Número da NF, Chave de Acesso, Valor mín./máx. e Período de Emissão',
          'Visualizador de PDF em modal e download direto em 1 clique',
        ],
        howToUse: [
          'Preencha os filtros desejados e clique em "Aplicar filtros" (ou "Limpar filtros" para resetar).',
          'Clique na linha da nota para expandir chave de acesso, data, serviço e ações.',
          'Use "Ver PDF" para inspecionar o documento na tela ou "Baixar PDF" para salvar.',
        ],
        benefits: [
          'Localização imediata de documentos para contabilidade ou atendimento ao cliente.',
          'Arquivos organizados e acessíveis de qualquer dispositivo autorizado.',
        ],
      },
      {
        badge: 'Slide 3 · Envio & Auditoria',
        icon: '✉️',
        title: 'Envio por E-mail Anti-Phishing & Desativação',
        summary: 'Dispare a nota fiscal por e-mail com segurança e registre desativações com justificativa.',
        tools: [
          'Envio de NF por e-mail com PDF anexado e resumo fiscal verificado',
          'Inclusão automática de Contato e PIX configurados em Minha Empresa',
          'Desativação com motivo obrigatório e opção de reativação auditável',
        ],
        howToUse: [
          'Expanda uma nota com PDF anexado e clique em "Enviar por e-mail".',
          'Informe o e-mail de destino — os dados de favorecido/PIX vêm verificados da sua empresa.',
          'Se precisar desativar uma nota, informe o motivo obrigatório para manter a trilha de auditoria.',
        ],
        benefits: [
          'E-mails profissionais que protegem seus clientes contra fraudes de boleto/PIX.',
          'Histórico transparente de todas as alterações e anexos fiscais.',
        ],
      },
    ],
  },

  finance: {
    id: 'finance',
    tabLabel: 'Financeiro',
    eyebrow: 'GUIA DA ABA · REGIME DE CAIXA E LIQUIDEZ',
    subtitle: 'Controle fluxo de caixa, contas a pagar/receber com filtros avançados, baixas imutáveis e bancos.',
    slides: [
      {
        badge: 'Slide 1 · Caixa & Aging',
        icon: '💰',
        title: 'Fluxo de Caixa, Liquidez & Aging de Vencimentos',
        summary: 'Tenha clareza diária sobre o que já entrou, o que vai vencer e o que está em atraso.',
        tools: [
          'KPIs de Saldo em Contas, A Receber, A Pagar e Resultado Projetado',
          'Régua de Aging (vencidos e a vencer por faixas de dias)',
          'Tabela diária de Fluxo de Caixa filtrável por intervalo de datas',
        ],
        howToUse: [
          'Na sub-aba "Fluxo de Caixa & Aging", ajuste as datas De / Até para analisar o período desejado.',
          'Acompanhe as barras de aging para priorizar cobranças vencidas e pagamentos urgentes.',
          'Use "Atualizar" no topo sempre que quiser recalcular os saldos consolidados.',
        ],
        benefits: [
          'Previsibilidade de caixa para evitar surpresas de liquidez.',
          'Visão clara de inadimplência e compromissos futuros em uma única tela.',
        ],
      },
      {
        badge: 'Slide 2 · Filtros Avançados',
        icon: '🎛️',
        title: 'Contas a Pagar / Receber com Filtros Ricos',
        summary: 'Encontre qualquer lançamento em segundos usando atalhos rápidos, busca e filtros combinados.',
        tools: [
          'Atalhos rápidos: Vencidos, Vence hoje, Próx. 7 dias, Este mês, A Pagar/Receber em aberto',
          'Busca em tempo real, período de vencimento e ordenação (valor, vencimento, em aberto)',
          'Filtros avançados: Centro de Custo, Cliente/Fornecedor, Competência, faixa de valor e Intercompany',
        ],
        howToUse: [
          'Clique nos atalhos no topo da lista para aplicar visões prontas em 1 clique.',
          'Abra "Filtros avançados" para refinar por Centro de Custo, Cliente/Fornecedor ou faixa de R$.',
          'Acompanhe o resumo dinâmico (Total Líquido e Em Aberto) e remova filtros individuais clicando no × dos chips.',
        ],
        benefits: [
          'Fechamento financeiro e conferência muito mais rápidos, inclusive no celular.',
          'Totais recalculados dinamicamente conforme os títulos filtrados na tela.',
        ],
      },
      {
        badge: 'Slide 3 · Lançamentos & CSV',
        icon: '🧾',
        title: 'Novo Título, Parcelamento, Serviços & CSV',
        summary: 'Lance contas avulsas ou parceladas, puxe valores direto de serviços e exporte relatórios.',
        tools: [
          '"+ Novo Título" com parcelamento automático e criação rápida de Centro de Custo',
          '"Gerar de Serviço" para transformar serviços prestados em contas a receber',
          '"Exportar CSV" respeitando tipo e período de vencimento selecionados',
        ],
        howToUse: [
          'Use "+ Novo Título" para lançar despesas ou receitas (avulsas ou em parcelas mensais).',
          'Use "Gerar de Serviço" para vincular um serviço já cadastrado sem redigitar valores.',
          'Clique em "Exportar CSV" para baixar a planilha pronta para contabilidade ou BI externo.',
        ],
        benefits: [
          'Menos trabalho manual em despesas recorrentes e parcelamentos.',
          'Integração direta entre operação comercial e contas a receber.',
        ],
      },
      {
        badge: 'Slide 4 · Baixas & Estrutura',
        icon: '🏦',
        title: 'Baixas Imutáveis, Estorno & Plano de Contas',
        summary: 'Registre pagamentos totais ou parciais com trilha auditável e organize bancos e categorias.',
        tools: [
          'Baixas totais ou parciais por conta bancária e forma de pagamento (PIX, TED, Boleto, Cartão)',
          'Estorno auditável que preserva o histórico contábil sem apagar registros',
          'Sub-aba de Contas Bancárias, Categorias e Centros de Custo (códigos Auto ou Manual)',
        ],
        howToUse: [
          'Clique em um título em aberto para expandir detalhes e clique em "Registrar Baixa".',
          'Se houver lançamento incorreto, use "Estornar" na baixa — o saldo é corrigido com histórico completo.',
          'Configure suas contas bancárias, categorias e centros na terceira sub-aba do Financeiro.',
        ],
        benefits: [
          'Segurança contábil com histórico imutável (ideal para auditoria e sócios).',
          'Saldos bancários sempre sincronizados com as movimentações reais.',
        ],
      },
    ],
  },

  company: {
    id: 'company',
    tabLabel: 'Minha Empresa',
    eyebrow: 'GUIA DA ABA · ADMINISTRAÇÃO DA EMPRESA',
    subtitle: 'Gerencie filiais, equipe com perfis RBAC, dados de contato/PIX e servidor SMTP opcional.',
    slides: [
      {
        badge: 'Slide 1 · Unidades',
        icon: '🏢',
        title: 'Gestão de Matriz & Filiais Multi-Tenant',
        summary: 'Expanda sua operação cadastrando filiais com isolamento de dados e gestão unificada.',
        tools: [
          'Listagem de Filiais vinculadas à Matriz com status e CNPJ',
          'Cadastro rápido de novas filiais com máscara automática de CNPJ',
          'Alternância imediata de unidade pelo seletor no topo do sistema',
        ],
        howToUse: [
          'Na aba "Filiais", consulte todas as unidades vinculadas à sua Matriz.',
          'Use "+ Nova Filial" para registrar uma nova unidade operacional.',
          'Troque de unidade no topo do painel para configurar dados específicos de cada empresa.',
        ],
        benefits: [
          'Separação clara de financeiro e notas por CNPJ sem precisar de logins diferentes.',
          'Visão consolidada para a diretoria da Matriz quando necessário.',
        ],
      },
      {
        badge: 'Slide 2 · Equipe & RBAC',
        icon: '🔐',
        title: 'Contas da Equipe & Permissões por Perfil',
        summary: 'Dê a cada colaborador acesso exato às ferramentas que precisa — nem mais, nem menos.',
        tools: [
          'Perfis dedicados: Admin da Empresa, Gestor, Financeiro, Colaborador e Observador',
          'Criação e edição de usuários da equipe com troca de senha protegida',
          'Ativação e desativação imediata de acessos',
        ],
        howToUse: [
          'Acesse a sub-aba "Contas / Usuários" para visualizar toda a equipe.',
          'Crie um novo usuário escolhendo o papel adequado (ex.: Financeiro ou Observador somente leitura).',
          'Desative imediatamente contas de ex-colaboradores em 1 clique para revogar o acesso.',
        ],
        benefits: [
          'Princípio do menor privilégio aplicado na prática.',
          'Mais segurança operacional e rastreabilidade de quem executou cada ação.',
        ],
      },
      {
        badge: 'Slide 3 · PIX & SMTP',
        icon: '💳',
        title: 'Dados de Contato, PIX Verificado & SMTP Próprio',
        summary: 'Personalize os e-mails de Nota Fiscal com seus dados oficiais de contato, PIX e envio próprio.',
        tools: [
          'Card de Contato & PIX (E-mail Reply-To, Telefone, Chave PIX e Banco opcional)',
          'Envio SMTP corporativo opcional (Gmail, Outlook, Zoho, Locaweb, etc.) com Senha de Aplicativo',
          'Botão de teste de conexão SMTP e alternância de códigos manuais no Financeiro',
        ],
        howToUse: [
          'Preencha seus dados de Contato e PIX para que apareçam automaticamente nos e-mails de NF.',
          'Se desejar enviar e-mails pelo seu próprio domínio, selecione o provedor SMTP e informe a Senha de Aplicativo.',
          'Use "Testar conexão SMTP" para validar o envio antes de disparar notas aos clientes.',
        ],
        benefits: [
          'Aumenta a taxa de pagamento com chave PIX confiável e dados verificados.',
          'Reforça a identidade da sua marca e protege clientes contra phishing.',
        ],
      },
    ],
  },

  privacy: {
    id: 'privacy',
    tabLabel: 'Privacidade (LGPD)',
    eyebrow: 'GUIA DA ABA · DIREITOS DO TITULAR (ART. 18)',
    subtitle: 'Consulte seus dados armazenados, exerça portabilidade em JSON e acompanhe seus aceites legais.',
    slides: [
      {
        badge: 'Slide 1 · Meus Dados',
        icon: '👤',
        title: 'Transparência & Correção Cadastral',
        summary: 'Veja exatamente quais dados pessoais o PFM armazena sobre sua conta e corrija-os quando precisar.',
        tools: [
          'Visualização clara dos dados cadastrais (nome, usuário, e-mail, CPF mascarado)',
          'Atualização de nome e sobrenome com validação imediata',
          'Histórico completo de versões aceitas dos Termos de Uso e Política de Privacidade',
        ],
        howToUse: [
          'Revise seus dados no cartão "1. Meus Dados Pessoais".',
          'Se precisar corrigir seu nome ou sobrenome, altere os campos e clique em salvar.',
          'Use os botões no topo para reler a Política de Privacidade e os Termos de Uso vigentes.',
        ],
        benefits: [
          'Atendimento direto aos direitos de acesso e retificação previstos na LGPD.',
          'Total clareza sobre o tratamento dos seus dados na plataforma.',
        ],
      },
      {
        badge: 'Slide 2 · Portabilidade & Exclusão',
        icon: '📦',
        title: 'Exportação JSON & Anonimização Segura',
        summary: 'Baixe uma cópia completa dos seus dados ou solicite anonimização irreversível da conta.',
        tools: [
          'Exportação em 1 clique no formato aberto JSON (Portabilidade)',
          'Fluxo protegido de Anonimização (exige senha atual + digitação literal de ANONIMIZAR)',
          'Contato direto do Encarregado de Dados (DPO) no rodapé',
        ],
        howToUse: [
          'Clique em "Baixar meus dados (JSON)" para fazer download imediato do seu arquivo pessoal.',
          'Apenas se desejar encerrar permanentemente sua identificação na plataforma, utilize a seção de anonimização.',
          'Em caso de dúvidas sobre privacidade, acione o DPO indicado no rodapé da tela.',
        ],
        benefits: [
          'Autonomia total do titular sobre seus próprios dados.',
          'Proteções rígidas contra exclusão acidental da conta.',
        ],
      },
    ],
  },

  admin: {
    id: 'admin',
    tabLabel: 'Painel Admin',
    eyebrow: 'GUIA DA ABA · PLATAFORMA SAAS & BANCO',
    subtitle: 'Monitore saúde da infraestrutura, gerencie empresas em cascata, audite LGPD e edite tabelas brutas.',
    slides: [
      {
        badge: 'Slide 1 · Telemetria',
        icon: '🖥️',
        title: 'Monitoramento Global da Infraestrutura',
        summary: 'Acompanhe RAM da VPS, container da API, Swap/ZRAM e disco com alertas preventivos automáticos.',
        tools: [
          'Banner de alerta automático (Normal, Alerta ≥ 70% e Crítico ≥ 85%)',
          'Métricas de memória com marcador visual de risco OOM (85%)',
          'Indicadores de uptime, armazenamento e volume global da plataforma',
        ],
        howToUse: [
          'Verifique os cartões de telemetria no topo sempre que acessar o centro de comando.',
          'Atue preventivamente quando algum indicador entrar em estado ALERTA (âmbar) antes de atingir CRÍTICO.',
          'Clique em "Atualizar" para coletar uma nova leitura em tempo real da VPS.',
        ],
        benefits: [
          'Antecipa gargalos de memória e disco antes que afetem os clientes em produção.',
          'Visibilidade executiva da saúde do SaaS sem precisar abrir terminal SSH.',
        ],
      },
      {
        badge: 'Slide 2 · Multi-Tenant',
        icon: '🌐',
        title: 'Gestão em Cascata & Aprovação de Cadastros',
        summary: 'Administre todas as empresas Matriz, filiais, solicitações de entrada e carteiras de clientes.',
        tools: [
          '"+ Nova Empresa (Mother)" para provisionar novos tenants com admin inicial',
          'Fila de solicitações pendentes com aprovação ou recusa justificada',
          'Visualização em cascata (Matriz → Filiais → Carteira de Clientes) e toggle de status/códigos',
        ],
        howToUse: [
          'Analise novas solicitações de empresas na seção de cadastros pendentes e aprove ou recuse.',
          'Expanda qualquer empresa Matriz para gerenciar filiais, ativar/suspender acesso ou ver clientes.',
          'Use "+ Nova Empresa (Mother)" para cadastrar diretamente novos clientes SaaS.',
        ],
        benefits: [
          'Onboarding rápido e controlado de novas empresas na plataforma.',
          'Controle centralizado de todo o ecossistema multi-tenant em um único painel.',
        ],
      },
      {
        badge: 'Slide 3 · LGPD & Tabelas',
        icon: '⚖️',
        title: 'Auditoria LGPD, Incidentes & Tabelas Brutas',
        summary: 'Mantenha conformidade regulatória (ANPD) e gerencie registros auxiliares diretamente.',
        tools: [
          'Logs de auditoria LGPD e botão de limpeza automatizada de retenção',
          'Registro e acompanhamento de Incidentes de Segurança (Res. CD/ANPD nº 15/2024)',
          'Modo "Tabelas Brutas" para criar e editar recursos de apoio sem JSON manual',
        ],
        howToUse: [
          'Role até "Governança & Auditoria LGPD" para consultar logs ou acionar rotinas de expurgo.',
          'Em caso de evento de segurança, registre e acompanhe o incidente até o encerramento.',
          'Clique em "Tabelas Brutas" no topo para alternar ao editor tabular de recursos do banco.',
        ],
        benefits: [
          'Documentação pronta para auditorias de conformidade e segurança da informação.',
          'Manutenção ágil de tabelas auxiliares com validação de campos e máscaras automáticas.',
        ],
      },
    ],
  },
}
