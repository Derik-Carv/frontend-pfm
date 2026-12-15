export type TabGuideId =
  | 'overview'
  | 'services'
  | 'clients'
  | 'nf'
  | 'finance'
  | 'receipts'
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
          'Para cadastrar ou editar registros, utilize as abas Serviços, Clientes, Financeiro, Comprovantes ou Notas Fiscais.',
        ],
        benefits: [
          'Segurança operacional para gestores e observadores consultarem dados livremente.',
          'Visão consolidada ou isolada por CNPJ (Matriz e Filiais) ou conta pessoal (CPF) pelo seletor no topo.',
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
          'Geração de títulos a receber (com opção de boleto e cobrança automática) no Financeiro',
          'Vinculação direta em Notas Fiscais (NF-e e NFS-e em PDF)',
          'Separação automática por unidade (Matriz, Filiais ou Uso Pessoal CPF)',
        ],
        howToUse: [
          'Mantenha o valor e o cliente do serviço sempre atualizados nesta aba.',
          'Na aba Financeiro, use "Gerar de Serviço" para criar o título a receber e, se desejar, anexar boleto com cobrança automática.',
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
          'Botão "+ Novo cliente" com Razão Social, Nome Fantasia, E-mail e CPF/CNPJ',
          'Auto-formatação progressiva de CPF e CNPJ durante digitação ou colagem',
          'Validação automática de duplicidade pelo servidor',
        ],
        howToUse: [
          'Clique em "+ Novo cliente" e preencha Razão Social, Nome Fantasia e o e-mail de contato/cobrança.',
          'Digite ou cole apenas os números de CPF ou CNPJ — a máscara é aplicada automaticamente.',
          'Salve para disponibilizar o cliente em Serviços, Notas Fiscais e lembretes automáticos de boletos.',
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
          'Agilidade na conferência de documentos e e-mail antes de emitir notas ou ativar cobranças.',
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
          'Leitor local de PDF para NF-e (44 dígitos) e NFS-e Padrão Nacional (50 dígitos)',
          'Extração automática de Número, Chave de Acesso, Emissão e Valor com indicadores de confiança',
          'Validação de formato PDF, assinatura e vínculo com Cliente/Serviço',
        ],
        howToUse: [
          'Clique em "Upload de NF" e selecione o arquivo PDF da NF-e ou NFS-e.',
          'Confira os campos preenchidos automaticamente e selecione o Tipo de NF, Cliente e Serviço.',
          'Clique em salvar para validar e armazenar o PDF vinculado ao registro.',
        ],
        benefits: [
          'Economiza tempo eliminando digitação manual de chaves de 44 ou 50 dígitos.',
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
          'Envio de NF por e-mail com texto-base fixo anti-phishing, PDF anexado e resumo fiscal',
          'Inclusão automática de Contato e PIX verificado (Razão Social/CNPJ da unidade)',
          'Uso exclusivo do SMTP de Notas Fiscais / Geral configurado em Minha Empresa (ou padrão PFM) + desativação auditável',
        ],
        howToUse: [
          'Expanda uma nota com PDF anexado e clique em "Enviar por e-mail".',
          'Informe o e-mail de destino — os dados de favorecido/PIX vêm verificados e o disparo sai pelo seu SMTP de NF (ou PFM).',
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
    eyebrow: 'GUIA DA ABA · REGIME DE CAIXA E COBRANÇAS',
    subtitle: 'Controle fluxo de caixa, parcelas retroativas, boletos com cobrança automática, baixas imutáveis e bancos.',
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
          'Atalhos rápidos: Vencidos, Vence hoje, Próx. 7 dias, Este mês, Próximo mês, Mês anterior, A Pagar/Receber em aberto',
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
        badge: 'Slide 3 · Lançamentos & Retroativas',
        icon: '🧾',
        title: 'Novo Título, Parcelas Retroativas & CSV',
        summary: 'Lance contas parceladas (com acerto inteligente de parcelas passadas), puxe serviços e exporte CSV.',
        tools: [
          '"+ Novo Título" com parcelamento automático e criação rápida de Centro de Custo',
          'Assistente automático para parcelas anteriores à data de criação (permite marcar como já quitadas e informar juros/atraso)',
          '"Gerar de Serviço" e "Exportar CSV" respeitando tipo e período selecionados',
        ],
        howToUse: [
          'Use "+ Novo Título" para lançar despesas ou receitas (avulsas ou parceladas com dia fixo).',
          'Se alguma parcela tiver vencimento passado, informe no diálogo se já foi paga (no prazo ou com juros) para deixar em aberto só o que vence para frente.',
          'Use "Gerar de Serviço" para vincular um serviço ou "Exportar CSV" para baixar a planilha.',
        ],
        benefits: [
          'Evita cobranças indevidas ou saldo errado ao cadastrar carnês/contratos já em andamento.',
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
      {
        badge: 'Slide 5 · Boletos & Cobrança',
        icon: '📩',
        title: 'Boletos PDF & Régua Automática de Cobrança',
        summary: 'Anexe o boleto em PDF e deixe o PFM lembrar o cliente automaticamente até a confirmação do pagamento.',
        tools: [
          'Botão "Boleto / Cobrança" em títulos a receber para anexar PDF do boleto e linha digitável',
          'Disparos automáticos faltando 20, 10, 5, 3, 2, 1 dia, no vencimento e durante dias vencidos',
          'Envio pelo SMTP de Cobranças (com fallback), disparo manual imediato e log completo de envios',
        ],
        howToUse: [
          'Em um título a receber em aberto, clique em "Boleto / Cobrança" e envie o PDF do boleto.',
          'Informe o e-mail de destino, revise a régua de dias ativa e clique em salvar (ou use "Enviar agora" para testar).',
          'Quando registrar a baixa total do título em Pagamentos, a régua é encerrada automaticamente.',
        ],
        benefits: [
          'Reduz esquecimentos e inadimplência sem precisar cobrar cliente por cliente no WhatsApp.',
          'Zero risco de enviar cobrança após pago, pois a baixa encerra os disparos automáticos.',
        ],
      },
    ],
  },

  company: {
    id: 'company',
    tabLabel: 'Minha Empresa',
    eyebrow: 'GUIA DA ABA · ADMINISTRAÇÃO DA EMPRESA',
    subtitle: 'Gerencie filiais, equipe com perfis RBAC, dados de contato/PIX e SMTP próprio separado (NF vs Cobranças).',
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
        badge: 'Slide 3 · PIX & SMTP Separados',
        icon: '💳',
        title: 'Contato, PIX Verificado & SMTP Separado (NF vs Cobranças)',
        summary: 'Configure seu PIX oficial e cadastre SMTP independente para Notas Fiscais e para Cobranças & Boletos.',
        tools: [
          'Card de Contato & PIX (E-mail Reply-To, Telefone, Chave PIX e Banco opcional)',
          'Duas abas SMTP independentes: "Notas Fiscais / Geral" e "Cobranças & Boletos (Opcional)"',
          'Criptografia AES-256-GCM (chave fora do banco), fallback automático (Cobranças → NF/Geral → PFM) e teste de envio por aba',
        ],
        howToUse: [
          'Preencha Contato e PIX para que apareçam automaticamente com os dados verificados nos e-mails.',
          'No card "E-mail Próprio de Envio", configure o remetente de Notas Fiscais e, se usar outro e-mail para boletos, preencha a aba "Cobranças & Boletos (Opcional)".',
          'Confirme sua senha do PFM + termo LGPD, salve, valide com "Testar conexão" ou revogue a credencial a qualquer momento.',
        ],
        benefits: [
          'Separa a caixa fiscal da caixa de cobrança financeira com fallback automático se uma não estiver configurada.',
          'Reforça a credibilidade da sua marca com proteção anti-phishing e conformidade LGPD.',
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
          'Atualização de nome e sobrenome com validação imediata e histórico de aceites LGPD',
          'Proteções ativas: remoção de EXIF/GPS em fotos de comprovantes e sigilo das senhas SMTP',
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
          'Exportação em 1 clique no formato aberto JSON (Portabilidade, sem expor senhas/segredos)',
          'Fluxo protegido de Anonimização (exige senha atual + digitação literal de ANONIMIZAR)',
          'Revogação imediata de credenciais SMTP de NF/Cobranças em Minha Empresa e contato do DPO no rodapé',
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
        summary: 'Administre empresas (CNPJ), filiais, contas pessoais (CPF), solicitações de entrada e carteiras.',
        tools: [
          '"+ Nova Empresa (Mother)" para provisionar novos tenants com admin inicial',
          'Fila de solicitações pendentes (CNPJ ou Uso Pessoal CPF) com aprovação ou recusa justificada',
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
          'Logs de auditoria LGPD (incluindo eventos de SMTP e cobranças) e rotina automatizada de retenção',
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

  receipts: {
    id: 'receipts',
    tabLabel: 'Comprovantes',
    eyebrow: 'GUIA DA ABA · PRESTAÇÃO DE CONTAS',
    subtitle: 'Guarde recibos de combustível, refeições e despesas do dia a dia com foto ou PDF e preste contas em segundos.',
    slides: [
      {
        badge: 'Slide 1 · Captura Rápida',
        icon: '📸',
        title: 'Registre Cupons e Recibos no Celular ou Desktop',
        summary: 'Envie fotos da câmera/galeria ou PDFs sem poluir os lançamentos bancários do Financeiro.',
        tools: [
          'Botão "+ Novo Comprovante" para Combustível, Refeições, Transporte, Hospedagem, Materiais, Manutenção e Outros',
          'Otimização automática da foto no navegador (reduz para máx. 1600 px e remove metadados EXIF/GPS de localização)',
          'Status (Avulso, Pendente de prestação, Prestado / Lançado) e preview seguro com cabeçalho no-store',
        ],
        howToUse: [
          'Clique em "+ Novo Comprovante", escolha a categoria e tire ou selecione a foto/PDF da nota.',
          'Preencha título, estabelecimento, valor, data e status (Avulso ou Pendente de prestação).',
          'Consulte ou baixe o anexo a qualquer momento clicando em "Ver anexo".',
        ],
        benefits: [
          'Fim das notas fiscais amassadas ou perdidas no bolso ou WhatsApp.',
          'Privacidade LGPD garantida com remoção automática de geolocalização das fotos.',
        ],
      },
      {
        badge: 'Slide 2 · Prestação & Reembolso',
        icon: '📦',
        title: 'Filtros, Exportação CSV e Pacote ZIP Completo',
        summary: 'Feche o mês ou uma viagem com todos os recibos organizados por período, status e centro de custo.',
        tools: [
          'Filtros por período, categoria, status de prestação e busca por estabelecimento',
          'Exportação "CSV" sanitizado para planilhas (Excel/Sheets)',
          'Pacote "ZIP Prestação" contendo planilha resumo + todos os arquivos originais anexados',
        ],
        howToUse: [
          'Aplique os filtros de data e categoria ou selecione apenas itens "Pendente de prestação".',
          'Clique em "Exportar CSV" ou "Pacote ZIP" para baixar tudo pronto para envio ao financeiro/contabilidade.',
        ],
        benefits: [
          'Colaboradores enxergam exclusivamente os próprios comprovantes; gestores acompanham a equipe.',
          'Fechamento de viagens e reembolsos em poucos cliques.',
        ],
      },
      {
        badge: 'Slide 3 · Contas a Pagar',
        icon: '💸',
        title: 'Conversão em 1 Clique para o Financeiro',
        summary: 'Administradores e Financeiro podem transformar qualquer comprovante aprovado em um título a pagar.',
        tools: [
          'Ação "Lançar no Financeiro" disponível para Admin da Empresa e perfil Financeiro',
          'Escolha de categoria contábil, centro de custo e data de vencimento do reembolso/pagamento',
          'Atualização automática do comprovante para "Prestado / Lançado" com vínculo permanente ao título',
        ],
        howToUse: [
          'No card do comprovante pendente, clique em "Lançar no Financeiro".',
          'Selecione a categoria de despesa e o vencimento e confirme.',
          'O título aparece imediatamente na aba Financeiro → Lançamentos pronto para baixa.',
        ],
        benefits: [
          'Mantém o Contas a Pagar limpo apenas com despesas aprovadas e conferidas.',
          'Evita lançamentos em duplicidade graças ao vínculo direto com o ID do título.',
        ],
      },
    ],
  },
}
