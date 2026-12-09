# Roteiro de pitch — Gestlux (5 min, 4 pessoas)

---

## Samuel — Problema real (0:00–1:00)

**Objetivo:** situar a dor que o MVP resolve.

**Fala sugerida:**
> “O Gestlux nasce para resolver um problema comum no varejo: o controle da operação fica disperso — produtos, vendas e estoque acabam sendo acompanhados de forma improvisada.
> Quando isso acontece, o gestor perde visibilidade do que vendeu, do que precisa repor e do que está acontecendo na operação.
> Nosso foco é resolver esse básico com clareza, começando pelo varejo.”

**Ponto-chave (fato):** o produto hoje foca no varejo como fluxo operacional completo.

---

## Davi — Solução simples (1:00–2:15)

**Objetivo:** mostrar o que o Gestlux faz, de forma concreta.

**Fala sugerida:**
> “O Gestlux é um MVP operacional de gestão multi-setor, com backend real e multi-tenant. A solução é simples: o varejo consegue operar o fluxo de ponta a ponta.
> Na prática: cadastra o produto, registra uma venda ou uma reposição, o estoque é atualizado e o resultado aparece no painel e nos relatórios — com exportação em CSV.
> Ele roda na web, usa Supabase quando conectado e tem fallback local quando não há conexão configurada. Os outros setores aparecem como vitrine de configuração; o que está completo hoje é o varejo.”

**Ponto-chave (fatos):** fluxo produto → venda/reposição → estoque atualizado → painel/relatório; CSV; Supabase + fallback local; outros setores = vitrine.

---

## Markson — Números (2:15–3:30)

**Objetivo:** dar números reais do estado do MVP (transparência, sem métrica de negócio inventada).

**Fala sugerida:**
> “Como este é um MVP, nossos números são do estado real do produto — não de tração comercial.
> Hoje temos **1** fluxo operacional completo: varejo.
> Temos **2** perfis de acesso: administrador e operador.
> Na demonstração, são **2** organizações separadas (Loja Central e Loja Norte) para provar o funcionamento multi-tenant.
> O painel acompanha indicadores de **7 e 30 dias** (vendas em 30 dias, gráfico dos últimos 7 dias, alertas de estoque e vendas registradas).
> A autenticação por e-mail cobre **4** etapas: cadastro com confirmação, reenvio do link, recuperação e redefinição de senha.
> E, com transparência: **0** clientes pagantes e **0** pilotos reais até o momento.”

**Ponto-chave (fatos):** todos os números acima vêm do estado/funcionalidades do MVP; não há números de receita, usuários pagos ou piloto.

---

## Rafael — Diferenciais e convite (3:30–5:00)

**Objetivo:** mostrar o que diferencia com segurança e fechar com chamada clara.

**Fala sugerida:**
> “Nossos diferenciais são de base: multi-tenant real, onde cada organização enxerga só os próprios dados e cada e-mail pertence a uma única organização.
> Tem controle por papel: o operador acessa Painel, Estoque e Relatórios, pode vender e repor; mas não acessa Configurações, Pessoas ou Módulos, nem cria, edita ou exclui produtos. E essa barreira não é só de tela — ela vale no backend, com RLS no Supabase.
> Também somos claros sobre o limite: não existe NF-e, prontuário, integrações, PDV dedicado, pedidos ou canais de venda.
> O convite é simples: colocar o Gestlux em **1 primeiro piloto real de varejo**, cadastrar produtos reais e acompanhar a operação por **1 a 2 semanas** para validar o fluxo no dia a dia.”

**Ponto-chave (fatos):** isolamento multi-tenant + papéis + RLS; limites explícitos; próximo passo = 1 primeiro piloto real de varejo (1–2 semanas).

---

## Observações para manter o pitch honesto

- Não citar números de mercado, faturamento, economia, número de usuários reais ou crescimento (não existem no material do projeto).
- Não apresentar a “Demo Rápida” como dado real (é projeção ilustrativa).
- Não prometer NF-e, prontuário, integrações, PDV dedicado, pedidos/canais de venda.
- Se perguntarem sobre tração: responder com transparência que ainda não há cliente pagante nem piloto real; o produto está pronto para o primeiro piloto.

## Informações sobre o projeto

- Indicadores, estoque, vendas, relatórios e CSV usam dados reais quando conectado.
- Demo Rápida gera uma projeção ilustrativa a partir das respostas.
- Autenticação por e-mail: cadastro com confirmação, reenvio do link, recuperação e redefinição de senha (`recuperar-senha.html` e `redefinir-senha.html`). Requer SMTP customizado no Supabase (Resend ou Gmail) e a opção **Confirm email** ativa no painel. Convites de funcionário continuam por link copiado.
- Cada e-mail pode participar de apenas uma organização. Convite para e-mail já cadastrado mostra um aviso neutro antes do login (sem revelar se a conta existe); depois da autenticação, o sistema informa se a conta já está na organização do convite ou em outra.
- Perfil com foto, estatísticas de vendas e exclusão de conta (própria ou por admin).
- Não há cliente pagante nem piloto real ainda: use “pronto para o primeiro piloto”.
- NF-e, prontuário e integrações marcadas como “em breve” não estão implementados. PDV dedicado, pedidos e canais de venda também não estão implementados.
