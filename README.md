# Gestlux — MVP operacional

Sistema de gestão multi-setor com **backend real no Supabase** e fallback local. Varejo é a operação completa; os outros setores são vitrine de configuração.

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

## Supabase

1. Rode `supabase/schema.sql` no SQL Editor.
2. Crie os usuários demo no Auth (veja abaixo).
3. Rode `supabase/seed.sql` **depois** dos usuários.
4. Preencha `js/config.js` com a Project URL e a chave `sb_publishable_...`.

### Dados da apresentação

`supabase/demo-banca.sql` prepara as duas organizações da demo (Loja Central com admin e Loja Norte com operador), incluindo produtos e vendas dos últimos 30 dias. Antes de rodá-lo:

1. Em **Authentication → Users**, crie `demo@gestlux.com.br` e `operador@gestlux.com.br` com **Auto Confirm User** marcado.
2. Rode `supabase/demo-banca.sql` no SQL Editor.

### E-mail e autenticação

1. Em **Authentication → Settings → SMTP Settings**, configure um SMTP próprio (Resend ou Gmail).
2. Em **Authentication → URL Configuration**, defina a **Site URL** de produção e inclua `https://SEU-DOMINIO/**`, `http://localhost:8123/**` e `http://127.0.0.1:8123/**` em **Redirect URLs**.
3. Em **Authentication → Providers → Email**, ative **Confirm email**.
4. Opcional: ajuste os templates usando `{{ .ConfirmationURL }}`.
