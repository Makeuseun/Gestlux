# Contexto do Gestlux

Consulte [README.md](README.md) para setup do Supabase, credenciais de demonstração e status do produto. O Gestlux é um MVP multi-tenant: varejo é o fluxo operacional implementado; os demais setores e módulos são principalmente vitrine/demonstração. Não apresente métricas da demo como dados reais nem trate itens "em breve" como funcionalidades existentes.

## Arquitetura

- Aplicação estática, sem bundler ou gerenciador de pacotes. As páginas usam JavaScript clássico em IIFEs e compartilham APIs por `window`.
- [index.html](index.html) é a página pública e demo ilustrativa; [login.html](login.html), [cadastro.html](cadastro.html), [recuperar-senha.html](recuperar-senha.html) e [redefinir-senha.html](redefinir-senha.html) cuidam do acesso; [onboarding.html](onboarding.html) salva preferências; [dashboard.html](dashboard.html) hospeda as áreas operacionais.
- [js/backend.js](js/backend.js) é a camada de dados e autenticação: usa Supabase quando configurado e `localStorage` como fallback. Ao alterar operações de dados, preserve os dois modos e mantenha chamadas da interface através de `window.GESTLUX_BACKEND`.
- [js/auth.js](js/auth.js) integra as páginas de login/cadastro, confirmação por e-mail, recuperação/redefinição de senha, convites e sessão. [js/dashboard.js](js/dashboard.js) renderiza as áreas do painel. [js/data.js](js/data.js) define módulos, setores e dados de apresentação; [js/demo.js](js/demo.js) calcula a demo ilustrativa; [js/script.js](js/script.js) controla interações da página inicial.
- [css/style.css](css/style.css) concentra os estilos. O tema é controlado por [js/theme.js](js/theme.js).
- As páginas carregam scripts por tags `<script>`; mantenha a ordem existente. No dashboard, por exemplo, `data.js` e `config.js` vêm antes do cliente Supabase, `backend.js`, `auth.js` e `dashboard.js`.
- [supabase/schema.sql](supabase/schema.sql) define tabelas, RPCs, isolamento por organização e políticas RLS; [supabase/seed.sql](supabase/seed.sql) prepara dados de demonstração.

## Regras de mudança

- Autorização não é apenas visual: ao alterar permissões, confira a UI, as verificações de papel no backend e as políticas/RPCs no `schema.sql`. O banco/RLS é a barreira de segurança efetiva.
- Preserve o isolamento multi-tenant em consultas e mutações remotas. Alterações de esquema devem continuar seguras para reaplicação e considerar o seed.
- Cada e-mail pertence a apenas uma organização (`perfis.id` = usuário, com um único `organizacao_id`). Antes da autenticação, não revele se um e-mail já tem conta; conflitos de organização só podem ser informados depois do login.
- Nunca exponha `service_role` ou chaves `sb_secret_` no navegador. Apenas chaves públicas do Supabase podem ser usadas no frontend.
- Credenciais de SMTP (Gmail/Resend) e chaves de API de e-mail ficam somente no painel do Supabase ou em segredos de Edge Functions; nunca em `js/config.js`, HTML ou no repositório.
- Evite dependências novas ou mudanças de framework: não há build step. Dependências atuais de terceiros são carregadas por CDN nos HTMLs.
- `publicar.ps1` executa `git add -A`, commit e push (e pode acionar deploy). Não o execute sem pedido explícito do usuário.

## Verificação

- Rode `node scripts/check.js` após mudanças; é o verificador local usado também no CI.
- Para testar manualmente, rode `python -m http.server 8123` na raiz deste projeto e abra `http://127.0.0.1:8123/`. O fluxo local usa dados de demonstração no navegador.