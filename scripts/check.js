/* ===========================
   GESTLUX - VERIFICAÇÕES DE CI
   node scripts/check.js
   =========================== */
'use strict';

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const raiz = path.resolve(__dirname, '..');
let erros = [];

function falhar(mensagem) {
  erros.push(mensagem);
}

function arquivos(dir, filtro) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && filtro.test(e.name))
    .map((e) => path.join(dir, e.name));
}

// 1. Sintaxe dos JS
for (const arquivo of arquivos(path.join(raiz, 'js'), /\.js$/)) {
  try {
    execFileSync(process.execPath, ['--check', arquivo], { stdio: 'pipe' });
  } catch (e) {
    falhar('Sintaxe inválida em ' + path.relative(raiz, arquivo) + ': ' + e.stderr.toString());
  }
}

// 2. Nenhuma chave secreta no front
// O prefixo real da chave secreta é "sb_secret_".
// "service_role" só é tratado como vazamento em config.js/HTML;
// nos demais JS pode aparecer em comentários que explicam o bloqueio.
const vazamentoChave = /sb_secret_/i;
for (const arquivo of [
  path.join(raiz, 'js', 'config.js'),
  ...arquivos(path.join(raiz, 'js'), /\.js$/),
  ...arquivos(raiz, /\.html$/)
]) {
  const conteudo = fs.readFileSync(arquivo, 'utf8');
  const relativo = path.relative(raiz, arquivo);
  if (vazamentoChave.test(conteudo)) {
    falhar('Chave secreta sb_secret_ encontrada em ' + relativo);
  }
  if (relativo.replace(/\\/g, '/') === 'js/config.js' || /\.html$/.test(relativo)) {
    if (/service_role/i.test(conteudo)) {
      falhar('Referência a service_role em ' + relativo);
    }
  }
}

// 3. Arquivos essenciais
for (const nome of [
  'index.html',
  'login.html',
  'cadastro.html',
  'recuperar-senha.html',
  'redefinir-senha.html',
  'onboarding.html',
  'dashboard.html',
  'css/style.css',
  'favicon.svg',
  'js/config.js',
  'js/backend.js',
  'js/onboarding.js',
  'supabase/schema.sql',
  'supabase/seed.sql'
]) {
  if (!fs.existsSync(path.join(raiz, nome))) falhar('Arquivo essencial ausente: ' + nome);
}

// 4. Referências locais nos HTML existem
const referencia = /(?:src|href)="([^"]+)"/g;
for (const arquivo of arquivos(raiz, /\.html$/)) {
  const conteudo = fs.readFileSync(arquivo, 'utf8');
  let m;
  while ((m = referencia.exec(conteudo)) !== null) {
    const alvo = m[1];
    if (/^(https?:|data:|mailto:|#)/i.test(alvo)) continue;
    const limpo = alvo.split('#')[0];
    if (!limpo) continue;
    if (!fs.existsSync(path.join(raiz, limpo))) {
      falhar('Referência quebrada em ' + path.relative(raiz, arquivo) + ': ' + alvo);
    }
  }
}

// 5. Chaves do CSS balanceadas
const css = fs.readFileSync(path.join(raiz, 'css', 'style.css'), 'utf8');
const abre = (css.match(/\{/g) || []).length;
const fecha = (css.match(/\}/g) || []).length;
if (abre !== fecha) {
  falhar('CSS desbalanceado: ' + abre + ' chaves abertas, ' + fecha + ' fechadas');
}

// 6. Supabase: seed precisa ser repetível e recuperável
const seed = fs.readFileSync(path.join(raiz, 'supabase', 'seed.sql'), 'utf8');
if (!/repet[ií]vel e recuper[aá]vel/i.test(seed)) {
  falhar('seed.sql não está marcado como repetível/recuperável (risco de não restaurar a demo)');
}

// 7. Onboarding: redirect do cadastro e RPC no banco
const auth = fs.readFileSync(path.join(raiz, 'js', 'auth.js'), 'utf8');
if (!/onboarding\.html/.test(auth)) {
  falhar('auth.js não redireciona o cadastro para onboarding.html');
}
const schema = fs.readFileSync(path.join(raiz, 'supabase', 'schema.sql'), 'utf8');
if (!/salvar_onboarding/.test(schema)) {
  falhar('schema.sql não define a RPC salvar_onboarding');
}

// 8. Fase 3: convite por link, papéis e vendas por pessoa
const backend = fs.readFileSync(path.join(raiz, 'js', 'backend.js'), 'utf8');
const dashboard = fs.readFileSync(path.join(raiz, 'js', 'dashboard.js'), 'utf8');
const cadastroHtml = fs.readFileSync(path.join(raiz, 'cadastro.html'), 'utf8');

for (const trecho of [
  'create table if not exists public.convites',
  'public.criar_convite',
  'public.detalhes_convite',
  'public.aceitar_convite',
  'public.atualizar_papel',
  'public.cancelar_convite',
  'public.registrar_venda_com_pessoa',
  'vendedor_id uuid',
  'vendedor_nome text',
  'alter table public.convites enable row level security'
]) {
  if (!schema.includes(trecho)) falhar('schema.sql não contém: ' + trecho);
}

for (const trecho of [
  'detalhesConvite',
  'criarConvite',
  'listarConvites',
  'cancelarConvite',
  'atualizarPapel',
  'registrarVenda_com_pessoa',
  'registrar_venda_com_pessoa'
]) {
  if (trecho === 'registrarVenda_com_pessoa') {
    if (!/registrarVenda\(produtoId, quantidade, vendedor\)/.test(backend)) {
      falhar('backend.js não registrada venda com vendedor');
    }
  } else if (!backend.includes(trecho)) {
    falhar('backend.js não expõe: ' + trecho);
  }
}

if (!/conviteToken/.test(auth) || !/detalhesConvite/.test(auth)) {
  falhar('auth.js não trata o link de convite');
}
if (!/convite-aviso/.test(cadastroHtml) || !/grupo-segmento/.test(cadastroHtml)) {
  falhar('cadastro.html não prepara o aviso/ocultação de segmento do convite');
}
if (!/Vendas por pessoa/.test(dashboard) || !/filtro-vendedor/.test(dashboard) || !/Turnos e ponto/.test(dashboard)) {
  falhar('dashboard.js não implementa relatório por pessoa ou bloco "em breve"');
}
if (/gen_random_bytes/.test(schema)) {
  falhar('schema.sql usa gen_random_bytes (pgcrypto pode não estar no search_path)');
}
if (!/Gerentes podem convidar apenas operadores/.test(schema) || !/\['operador'\]/.test(dashboard)) {
  falhar('gerente ainda pode convidar gerentes/admin');
}

// 9. Cadastro de produto: step de 5 centavos, modal, tipo/validade/NFe e filtros
const dashboardHtml = fs.readFileSync(path.join(raiz, 'dashboard.html'), 'utf8');
for (const trecho of ['tipo_produto', 'data_validade', 'nota_fiscal']) {
  if (!schema.includes(trecho)) falhar('schema.sql não contém coluna de produto: ' + trecho);
  if (!backend.includes(trecho)) falhar('backend.js não persiste coluna de produto: ' + trecho);
}
if (!/step="0\.05"/.test(dashboardHtml) || /step="0\.01"/.test(dashboardHtml) || /step="0\.01"/.test(dashboard)) {
  falhar('step de preço não foi ajustado para 0,05');
}
if (!/novo-produto-form/.test(dashboardHtml) || !/btn-novo-produto/.test(dashboard)) {
  falhar('cadastro de produto não foi movido para janela (modal)');
}
for (const trecho of ['filtro-tipo-produto', 'filtro-tipo-mov', 'validade-vencida']) {
  if (!dashboard.includes(trecho)) falhar('dashboard.js não contém: ' + trecho);
}
if (!/validade-vencida/.test(css)) {
  falhar('CSS não estiliza validade vencida');
}

// 10. Recepção: fornecedor leve, lote, validade por lote e código de barras
for (const trecho of ['codigo_barras', 'fornecedor_padrao']) {
  if (!schema.includes(trecho)) falhar('schema.sql não contém coluna de recepção: ' + trecho);
  if (!backend.includes(trecho)) falhar('backend.js não persiste coluna de recepção: ' + trecho);
}
for (const trecho of ['fornecedor text', 'lote text']) {
  if (!schema.includes(trecho)) falhar('schema.sql não contém coluna de recepção: ' + trecho);
}
for (const trecho of ['fornecedor: fornecedor', 'lote: lote', 'data_validade: validade']) {
  if (!backend.includes(trecho)) falhar('backend.js não persiste dado de recepção: ' + trecho);
}
if (!/listarFornecedores/.test(backend) || !/carregarFornecedores/.test(dashboard)) {
  falhar('sugestão de fornecedores não foi implementada');
}
if (!/entradaInicial/.test(backend)) {
  falhar('cadastro com estoque inicial não gera movimentação de entrada');
}
for (const trecho of [
  'novo-codigo', 'novo-fornecedor', 'modal-codigo', 'modal-fornecedor',
  'entrada-fornecedor', 'entrada-lote', 'entrada-validade', 'lista-fornecedores'
]) {
  if (!dashboardHtml.includes(trecho)) falhar('dashboard.html não contém campo de recepção: ' + trecho);
}
for (const trecho of ['origemMovimentacao', 'Origem', 'historico-detalhes']) {
  if (!dashboard.includes(trecho)) falhar('dashboard.js não trata origem/rastreabilidade: ' + trecho);
}
if (!/Fornecedor habitual/.test(dashboardHtml) || !/Validade do lote/.test(dashboardHtml)) {
  falhar('rótulos de fornecedor/validade do lote ausentes');
}

// 11. RBAC: papéis limitam páginas, ações e acesso ao banco.
for (const trecho of [
  'public.papel_atual',
  'public.registrar_entrada',
  '"organizacao atualizacao admin"',
  '"produtos leitura"',
  '"produtos gestao"',
  '"movimentacoes leitura"',
  '"movimentacoes gestao"',
  '"convites leitura"',
  "public.papel_atual() = 'admin'",
  "public.papel_atual() in ('admin', 'gerente')"
]) {
  if (!schema.includes(trecho)) falhar('schema.sql não aplica RBAC: ' + trecho);
}
if (/create policy "produtos da organizacao" on public\.produtos\s+for all/.test(schema)) {
  falhar('RLS de produtos continua permissiva para qualquer membro');
}
if (/create policy "movimentacoes da organizacao" on public\.movimentacoes\s+for all/.test(schema)) {
  falhar('RLS de movimentações continua permissiva para qualquer membro');
}
if (/create policy "organizacao atualizacao" on public\.organizacoes/.test(schema)) {
  falhar('qualquer membro ainda pode alterar a organização');
}

for (const trecho of [
  'async function exigirPapel',
  "cliente.rpc('registrar_entrada'",
  "'admin', 'gerente'",
  "'admin'",
  "papel: (perfil.data && perfil.data.papel) || 'operador'"
]) {
  if (!backend.includes(trecho)) falhar('backend.js não aplica RBAC: ' + trecho);
}
for (const trecho of [
  'function podeAcessar',
  'function podeGerenciarProdutos',
  'semPermissaoHTML',
  'Sem permissão',
  "'home', 'inventory', 'reports', 'users'",
  "'home', 'inventory', 'reports'"
]) {
  if (!dashboard.includes(trecho)) falhar('dashboard.js não aplica RBAC: ' + trecho);
}
if (!/li\.hidden = !porPapel \|\| !porModulo/.test(dashboard)) {
  falhar('navegação não esconde itens por papel');
}
if (!/if \(!podeAcessar\(nome\)\)/.test(dashboard)) {
  falhar('navegação direta por hash não foi bloqueada');
}
if (!dashboardHtml.includes('perfil-gatilho') || !dashboard.includes('atualizarPerfilUI')) {
  falhar('perfil do usuário não aparece ao lado da logo');
}

// 12. Perfil, avatar, exclusão de conta e autenticação por e-mail
const loginHtml = fs.readFileSync(path.join(raiz, 'login.html'), 'utf8');
const recuperarHtml = fs.readFileSync(path.join(raiz, 'recuperar-senha.html'), 'utf8');
const redefinirHtml = fs.readFileSync(path.join(raiz, 'redefinir-senha.html'), 'utf8');
for (const trecho of [
  'avatar_url',
  'atualizar_meu_perfil',
  'estatisticas_perfil',
  'excluir_minha_conta',
  'excluir_usuario',
  'storage.buckets',
  'avatares',
  'demo@gestlux.com.br'
]) {
  if (!schema.includes(trecho)) falhar('schema.sql não contém perfil/exclusão: ' + trecho);
}
for (const trecho of [
  'atualizarMeuPerfil',
  'enviarAvatar',
  'estatisticasPerfil',
  'alterarSenha',
  'excluirMinhaConta',
  'excluirUsuario',
  "storage.from('avatares')"
]) {
  if (!backend.includes(trecho)) falhar('backend.js não implementa perfil/exclusão: ' + trecho);
}
for (const trecho of [
  'modal-perfil',
  'perfil-gatilho',
  'perfil-excluir-form',
  'data-excluir-usuario',
  'carregarEstatisticasPerfil'
]) {
  if (!dashboard.includes(trecho)) falhar('dashboard.js não implementa perfil/exclusão: ' + trecho);
}
if (!dashboardHtml.includes('modal-perfil') || !dashboardHtml.includes('perfil-avatar')) {
  falhar('dashboard.html não contém a janela de perfil');
}
if (!/perfil-stats/.test(css) || !/perfil-gatilho/.test(css)) {
  falhar('CSS não estiliza o perfil');
}
if (!/recuperar-senha\.html/.test(loginHtml)) {
  falhar('login.html não oferece recuperação de senha');
}
for (const trecho of ['login-alerta', 'login-reenviar']) {
  if (!loginHtml.includes(trecho)) falhar('login.html não prepara confirmação/reenvio: ' + trecho);
}
for (const trecho of ['cadastro-pendente', 'pendente-reenviar', 'pendente-email']) {
  if (!cadastroHtml.includes(trecho)) falhar('cadastro.html não prepara confirmação pendente: ' + trecho);
}
for (const trecho of ['recuperar-form', 'recuperar-enviado', 'recuperar-email-confirmado']) {
  if (!recuperarHtml.includes(trecho)) falhar('recuperar-senha.html não contém: ' + trecho);
}
for (const trecho of ['redefinir-form', 'redefinir-alerta', 'redefinir-sucesso', 'confirmar-senha']) {
  if (!redefinirHtml.includes(trecho)) falhar('redefinir-senha.html não contém: ' + trecho);
}
for (const trecho of [
  'reenviarConfirmacao',
  'solicitarRedefinicao',
  'redefinirSenha',
  'emailRedirectTo',
  'login.html?confirmado=1'
]) {
  if (!backend.includes(trecho)) falhar('backend.js não implementa autenticação por e-mail: ' + trecho);
}
for (const trecho of ["params.get('confirmado')", "params.get('recuperado')", 'iniciarRecuperacao', 'iniciarRedefinicao']) {
  if (!auth.includes(trecho)) falhar('auth.js não trata fluxo de e-mail: ' + trecho);
}
if (!/auth-alerta|auth-pendente/.test(css)) {
  falhar('CSS não estiliza alertas/estado pendente da autenticação');
}
if (!/minlength="8"/.test(cadastroHtml) || !/minlength="8"/.test(redefinirHtml)) {
  falhar('senha mínima deveria ser 8 caracteres no cadastro e na redefinição');
}

// 13. Convite para e-mail já cadastrado: aviso neutro antes do login e
// conflito de organização somente depois da autenticação.
for (const trecho of ['user_already_exists', 'user_already_confirmed', 'garantirPerfil(tokenConvite']) {
  if (!backend.includes(trecho)) falhar('backend.js não trata convite de conta existente: ' + trecho);
}
for (const trecho of ['conviteDaUrl', 'urlLoginComConvite', 'mostrarErroConvite', 'convite-login-link']) {
  if (!auth.includes(trecho)) falhar('auth.js não trata convite para conta existente: ' + trecho);
}
for (const trecho of ['convite-login', 'pendente-login']) {
  if (!cadastroHtml.includes(trecho)) falhar('cadastro.html não orienta quem já tem conta: ' + trecho);
}
if (!loginHtml.includes('login-convite-aviso')) {
  falhar('login.html não exibe o aviso de convite');
}
for (const trecho of ['já pertence a outra organização', 'coalesce(aceito_em, now())']) {
  if (!schema.includes(trecho)) falhar('schema.sql não reconcilia convite de conta existente: ' + trecho);
}
if (!/Cada e-mail pode participar de apenas uma organização/.test(dashboard)) {
  falhar('dashboard.js não explica a regra de uma organização por e-mail');
}

if (erros.length) {
  console.error('Falhas de verificação:');
  for (const e of erros) console.error(' - ' + e);
  process.exit(1);
}

console.log('check.js: todas as verificações passaram.');
