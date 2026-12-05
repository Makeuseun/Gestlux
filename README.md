# Gestlux — MVP operacional

Sistema de gestão multi-setor com **backend real no Supabase** e fallback local. Varejo é a operação completa; os outros setores são vitrine de configuração.

**Posicionamento:** MVP operacional, com backend real e multi-tenant, pronto para o primeiro piloto.

## Rodar localmente

```powershell
python -m http.server 8123
```

Acesse `http://127.0.0.1:8123/`. Sem Supabase, o sistema usa `localStorage` e aceita qualquer e-mail/senha.

Contas de demonstração no Supabase (ambas com a senha `Demo@12345`):

| E-mail | Papel | Organização |
|---|---|---|
| `demo@gestlux.com.br` | admin | Loja Central (exemplo) |
| `operador@gestlux.com.br` | operador | Loja Norte (exemplo) |

O login de operador serve para mostrar isolamento multi-tenant (catálogo e métricas diferentes) e restrição de papel: acessa painel, estoque e relatórios, mas não Configurações, Pessoas ou Módulos, e não cria/edita/exclui produtos — apenas vende e repõe.

## Supabase

1. Rode `supabase/schema.sql` no SQL Editor.
2. Crie os usuários demo no Auth (veja abaixo).
3. Rode `supabase/seed.sql` **depois** dos usuários.
4. Preencha `js/config.js` com a Project URL e a chave `sb_publishable_...`.

### Dados da apresentação

`supabase/demo-banca.sql` prepara as duas organizações da demo (Loja Central com admin e Loja Norte com operador), incluindo produtos e vendas dos últimos 30 dias. Antes de rodá-lo:

1. Em **Authentication → Users**, crie `demo@gestlux.com.br` e `operador@gestlux.com.br` com **Auto Confirm User** marcado.
2. Rode `supabase/demo-banca.sql` no SQL Editor.

O script é repetível: apaga e recria apenas produtos e movimentações das duas organizações demo, sem tocar em usuários, perfis ou outras organizações. Rode-o antes do primeiro login do operador — se o perfil ainda não existir, o app cria uma organização nova como admin e quebra a demo.

Nunca use `service_role` ou `sb_secret_...` no front. O badge “Supabase conectado” confirma a conexão.

### E-mail e autenticação

1. Em **Authentication → Settings → SMTP Settings**, configure um SMTP próprio (Resend ou Gmail). Sem SMTP customizado, o Supabase só entrega para membros da organização e com limite baixo.
2. Em **Authentication → URL Configuration**, defina a **Site URL** de produção e inclua `https://SEU-DOMINIO/**`, `http://localhost:8123/**` e `http://127.0.0.1:8123/**` em **Redirect URLs**.
3. Em **Authentication → Providers → Email**, ative **Confirm email**.
4. Opcional: ajuste os templates em português usando `{{ .ConfirmationURL }}`.

O código já envia `emailRedirectTo` para `login.html?confirmado=1` e `redirectTo` para `redefinir-senha.html`. A senha mínima é de 8 caracteres.

Ambos os SQLs são idempotentes: pode rodar de novo sem duplicar. Atualizou o `schema.sql`? Rode-o novamente no SQL Editor.

CI leve: cada push roda `node scripts/check.js` no GitHub (sintaxe, referências e segredos). Rode localmente também antes de publicar.

## Observações

- Indicadores, estoque, vendas, relatórios e CSV usam dados reais quando conectado.
- Demo Rápida gera uma projeção ilustrativa a partir das respostas.
- Autenticação por e-mail: cadastro com confirmação, reenvio do link, recuperação e redefinição de senha (`recuperar-senha.html` e `redefinir-senha.html`). Requer SMTP customizado no Supabase (Resend ou Gmail) e a opção **Confirm email** ativa no painel. Convites de funcionário continuam por link copiado.
- Cada e-mail pode participar de apenas uma organização. Convite para e-mail já cadastrado mostra um aviso neutro antes do login (sem revelar se a conta existe); depois da autenticação, o sistema informa se a conta já está na organização do convite ou em outra.
- Perfil com foto, estatísticas de vendas e exclusão de conta (própria ou por admin).
- Não há cliente pagante nem piloto real ainda: use “pronto para o primeiro piloto”.
- NF-e, prontuário e integrações marcadas como “em breve” não estão implementados. PDV dedicado, pedidos e canais de venda também não estão implementados.
