/* ===========================
   GESTLUX - AUTENTICAÇÃO
   Supabase (remoto) com fallback local
   =========================== */
(function () {
  'use strict';

  const B = window.GESTLUX_BACKEND || null;
  let conviteToken = '';
  let conviteDados = null;
  let conviteInvalido = false;

  function toast(mensagem, tipo) {
    if (window.mostrarToast) window.mostrarToast(mensagem, tipo);
  }

  function paramsDaUrl() {
    const params = new URLSearchParams(window.location.search);
    const hash = window.location.hash.replace(/^#/, '');
    if (hash) {
      const doHash = new URLSearchParams(hash);
      ['error', 'error_description'].forEach(function (chave) {
        if (doHash.get(chave) && !params.get(chave)) params.set(chave, doHash.get(chave));
      });
    }
    return params;
  }

  function mensagemAuth(erro) {
    const msg = String((erro && erro.message) || '');
    const code = String((erro && erro.code) || '');

    if (/email not confirmed/i.test(msg) || /email_not_confirmed/i.test(code)) {
      return 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.';
    }
    if (/invalid login credentials/i.test(msg) || /invalid_credentials/i.test(code)) {
      return 'E-mail ou senha incorretos.';
    }
    if (/user already registered/i.test(msg) || /user_already_exists/i.test(code)) {
      return 'Este e-mail já está cadastrado. Entre ou recupere sua senha.';
    }
    if (/já pertence a outra organização|pertence a uma organização/i.test(msg)) {
      return 'Sua conta já está vinculada a outra organização. Como cada e-mail pode participar de apenas uma organização, este convite não pode ser aceito. Use outro e-mail ou solicite a exclusão da conta atual.';
    }
    if (/use o e-mail do convite/i.test(msg)) {
      return 'Você está conectado com outro e-mail. Saia e entre com o e-mail deste convite.';
    }
    if (/user already confirmed|already confirmed/i.test(msg) || /user_already_confirmed/i.test(code)) {
      return 'Se este e-mail tiver um cadastro pendente, enviaremos um novo link. Caso contrário, use Entrar ou recupere o acesso.';
    }
    if (/over_email_send_rate_limit/i.test(msg) || /email rate limit/i.test(msg) || /after \d+ seconds/i.test(msg)) {
      return 'Aguarde alguns minutos antes de pedir outro e-mail.';
    }
    if (/email address not authorized/i.test(msg) || /email_address_not_authorized/i.test(code)) {
      return 'O envio de e-mail ainda não está configurado no projeto. Avise o administrador.';
    }
    if (/token has expired|otp_expired|invalid.*token/i.test(msg)) {
      return 'Este link expirou ou já foi usado. Solicite um novo.';
    }
    return msg || 'Não foi possível concluir a operação. Tente novamente.';
  }

  function emailNaoConfirmado(erro) {
    const msg = String((erro && erro.message) || '');
    const code = String((erro && erro.code) || '');
    return /email not confirmed/i.test(msg) || /email_not_confirmed/i.test(code);
  }

  function conviteDaUrl() {
    return new URLSearchParams(window.location.search).get('convite') || '';
  }

  function urlLoginComConvite(token) {
    return 'login.html' + (token ? '?convite=' + encodeURIComponent(token) : '');
  }

  function mostrarAlertaComLink(id, mensagem, textoLink, hrefLink) {
    const alerta = document.getElementById(id);
    if (!alerta) return;
    alerta.textContent = mensagem + ' ';
    const link = document.createElement('a');
    link.href = hrefLink;
    link.textContent = textoLink;
    alerta.appendChild(link);
    alerta.classList.remove('hidden');
    alerta.classList.remove('auth-alerta-sucesso');
    alerta.classList.add('auth-alerta-erro');
  }

  function mostrarErroConvite(mensagem) {
    if (/vinculada a outra organização|conectado com outro e-mail|convite/i.test(mensagem)) {
      mostrarAlertaComLink('login-alerta', mensagem, 'Ir para o meu painel', 'dashboard.html');
      return true;
    }
    const alerta = document.getElementById('login-alerta');
    if (alerta) {
      alerta.textContent = mensagem;
      alerta.classList.remove('hidden');
      alerta.classList.add('auth-alerta-erro');
    }
    return false;
  }

  function mostrarAlerta(id, mensagem, tipo) {
    const alerta = document.getElementById(id);
    if (!alerta) return;
    alerta.textContent = mensagem;
    alerta.classList.remove('hidden');
    alerta.classList.toggle('auth-alerta-erro', tipo !== 'sucesso');
    alerta.classList.toggle('auth-alerta-sucesso', tipo === 'sucesso');
  }

  function esconderAlerta(id) {
    const alerta = document.getElementById(id);
    if (alerta) alerta.classList.add('hidden');
  }

  function iniciarCooldown(botao, textoOriginal, segundos) {
    if (!botao) return;
    if (botao._cooldownTimer) clearInterval(botao._cooldownTimer);
    let restante = segundos;
    botao.disabled = true;
    botao.textContent = 'Reenviar em ' + restante + 's';
    botao._cooldownTimer = setInterval(function () {
      restante -= 1;
      if (restante <= 0) {
        clearInterval(botao._cooldownTimer);
        botao._cooldownTimer = null;
        botao.disabled = false;
        botao.textContent = textoOriginal;
        return;
      }
      botao.textContent = 'Reenviar em ' + restante + 's';
    }, 1000);
  }

  async function preparar() {
    if (B) {
      try { await B.iniciar(); } catch (e) { /* fallback local já é o padrão */ }
    }
    atualizarAviso();
  }

  function atualizarAviso() {
    const el = document.getElementById('modo-aviso');
    if (!el || !B) return;

    const params = new URLSearchParams(window.location.search);
    if (params.get('excluido')) {
      el.textContent = 'Sua conta foi excluída. Você pode criar uma nova conta quando quiser.';
      return;
    }

    if (document.getElementById('recuperar-form')) {
      el.textContent = B.remoto
        ? 'Enviaremos um link para o e-mail cadastrado. Verifique também a caixa de spam.'
        : 'A recuperação de senha exige o Supabase conectado.';
      return;
    }

    if (document.getElementById('redefinir-form')) {
      el.textContent = B.remoto
        ? 'Escolha uma senha com pelo menos 8 caracteres.'
        : 'A redefinição de senha exige o Supabase conectado.';
      return;
    }

    if (document.getElementById('login-form')) {
      el.textContent = B.remoto
        ? 'Supabase conectado. Demo: demo@gestlux.com.br / Demo@12345'
        : 'Modo local: qualquer e-mail e senha são aceitos. Dados neste navegador.';
    } else {
      el.textContent = conviteToken
        ? (B.remoto
          ? 'Supabase conectado: seu perfil será vinculado à organização do convite.'
          : 'Modo local: seu perfil será vinculado ao convite neste navegador.')
        : (B.remoto
          ? 'Supabase conectado: organização e perfil serão criados no banco.'
          : 'Modo local: os dados ficam salvos apenas neste navegador.');
    }
  }

  function avisosDaUrl() {
    const params = paramsDaUrl();
    if (params.get('confirmado')) {
      toast('E-mail confirmado! Entre com sua senha.', 'sucesso');
    }
    if (params.get('recuperado')) {
      toast('Senha redefinida! Entre com a nova senha.', 'sucesso');
    }
    const erro = params.get('error_description') || params.get('error');
    if (erro) {
      toast(mensagemAuth({ message: erro }), 'erro');
    }
  }

  async function aplicarConvite() {
    if (!document.getElementById('cadastro-form') || !B) return;
    const params = new URLSearchParams(window.location.search);
    conviteToken = params.get('convite') || '';
    if (!conviteToken) return;

    const aviso = document.getElementById('convite-aviso');
    try {
      conviteDados = await B.detalhesConvite(conviteToken);
    } catch (e) {
      conviteDados = null;
    }

    if (aviso) aviso.classList.remove('hidden');
    if (!conviteDados) {
      conviteInvalido = true;
      if (aviso) aviso.textContent = 'Este link de convite é inválido ou já foi usado. Peça um novo link ao administrador.';
      toast('Convite inválido ou já utilizado.', 'erro');
      return;
    }

    if (aviso) {
      aviso.textContent = 'Você foi convidado para ' + (conviteDados.organizacao || 'uma organização') +
        ' com o papel de ' + (conviteDados.papel === 'admin' ? 'administrador' : conviteDados.papel === 'gerente' ? 'gerente' : 'operador') +
        '. Use o e-mail do convite.';
    }

    const loginLink = document.getElementById('convite-login-link');
    if (loginLink) loginLink.href = urlLoginComConvite(conviteToken);
    const loginAviso = document.getElementById('convite-login');
    if (loginAviso) loginAviso.classList.remove('hidden');

    const email = document.getElementById('email');
    if (email) {
      email.value = conviteDados.email || '';
      email.readOnly = true;
    }
    const nome = document.getElementById('nome');
    if (nome && conviteDados.nome) nome.value = conviteDados.nome;

    const grupo = document.getElementById('grupo-segmento');
    if (grupo) grupo.classList.add('hidden');
    const segmento = document.getElementById('segmento');
    if (segmento) segmento.required = false;

    const btn = document.querySelector('#cadastro-form button[type="submit"]');
    if (btn) btn.textContent = 'Entrar na organização';
  }

  async function prepararConviteLogin() {
    if (!document.getElementById('login-form') || !B) return;
    const token = conviteDaUrl();
    if (!token) return;

    const aviso = document.getElementById('login-convite-aviso');
    try {
      const dados = await B.detalhesConvite(token);
      if (!dados) {
        if (aviso) {
          aviso.textContent = 'Este convite é inválido ou já foi utilizado.';
          aviso.classList.remove('hidden');
        }
        return;
      }
      if (aviso) {
        aviso.textContent = 'Entre com ' + dados.email + ' para aceitar o convite de ' +
          (dados.organizacao || 'uma organização') + '.';
        aviso.classList.remove('hidden');
      }
    } catch (e) {
      // Links inválidos não impedem o login normal.
    }
  }

  async function preencherPerfil() {
    const nomeEl = document.getElementById('user-name');
    if (!nomeEl || !B) return;

    let usuario = null;
    try { usuario = await B.usuario(); } catch (e) { usuario = null; }

    const nome = (usuario && usuario.nome) || 'Usuário Demo';
    nomeEl.textContent = nome;

    const avatar = document.getElementById('user-avatar');
    if (avatar) {
      if (usuario && usuario.avatar_url) {
        avatar.src = usuario.avatar_url;
      } else {
        const primeiroNome = encodeURIComponent(nome.trim().split(/\s+/)[0] || 'Usuario');
        avatar.src = 'https://ui-avatars.com/api/?name=' + primeiroNome + '&background=2563eb&color=fff';
      }
      avatar.alt = 'Avatar de ' + nome;
    }

    const badge = document.getElementById('modo-badge');
    if (badge) {
      badge.textContent = B.remoto ? 'Supabase conectado' : 'Modo local';
      badge.classList.toggle('modo-remoto', B.remoto);
    }
  }

  function iniciarLogin() {
    const form = document.getElementById('login-form');
    if (!form || !B) return;

    const alerta = document.getElementById('login-alerta');
    const reenviar = document.getElementById('login-reenviar');

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      esconderAlerta('login-alerta');
      if (reenviar) {
        reenviar.classList.add('hidden');
        reenviar.disabled = false;
        reenviar.textContent = 'Reenviar confirmação';
      }

      const btn = form.querySelector('button[type="submit"]');
      const textoOriginal = btn.textContent;
      btn.textContent = 'Autenticando...';
      btn.disabled = true;

      try {
        const email = document.getElementById('email').value.trim();
        const senha = document.getElementById('password').value;
        await B.login(email, senha, conviteDaUrl() || null);
        window.location.href = 'dashboard.html';
      } catch (erro) {
        const mensagem = mensagemAuth(erro);
        toast(mensagem, 'erro');
        if (!mostrarErroConvite(mensagem) && alerta) {
          alerta.textContent = mensagem;
          alerta.classList.remove('hidden');
        }
        if (reenviar && emailNaoConfirmado(erro)) {
          reenviar.dataset.email = document.getElementById('email').value.trim();
          reenviar.classList.remove('hidden');
        }
        btn.textContent = textoOriginal;
        btn.disabled = false;
      }
    });

    if (reenviar) {
      reenviar.addEventListener('click', async function () {
        const email = reenviar.dataset.email || document.getElementById('email').value.trim();
        if (!email) {
          toast('Informe o e-mail da conta.', 'erro');
          return;
        }
        const textoOriginal = 'Reenviar confirmação';
        reenviar.disabled = true;
        reenviar.textContent = 'Enviando...';
        try {
          await B.reenviarConfirmacao(email);
          toast('E-mail de confirmação reenviado. Confira a caixa de entrada e o spam.', 'sucesso');
          iniciarCooldown(reenviar, textoOriginal, 60);
        } catch (erro) {
          toast(mensagemAuth(erro), 'erro');
          reenviar.disabled = false;
          reenviar.textContent = textoOriginal;
        }
      });
    }
  }

  function iniciarCadastro() {
    const form = document.getElementById('cadastro-form');
    if (!form || !B) return;

    let emailPendente = '';

    function mostrarPendente(email) {
      const pendente = document.getElementById('cadastro-pendente');
      const titulo = document.getElementById('cadastro-titulo');
      const subtitulo = document.getElementById('cadastro-subtitulo');
      if (!pendente) {
        toast('Se este endereço ainda não tiver conta, enviaremos um link de confirmação.', 'sucesso');
        window.location.href = urlLoginComConvite(conviteToken);
        return;
      }

      emailPendente = email;
      const emailEl = document.getElementById('pendente-email');
      if (emailEl) emailEl.textContent = email;
      if (titulo) titulo.textContent = 'Verifique seu e-mail';
      if (subtitulo) subtitulo.textContent = 'Se este endereço ainda não tiver conta, enviaremos um link de confirmação.';
      const loginPendente = document.getElementById('pendente-login');
      if (loginPendente) loginPendente.href = urlLoginComConvite(conviteToken);
      form.classList.add('hidden');
      const convite = document.getElementById('convite-aviso');
      if (convite) convite.classList.add('hidden');
      const conviteLogin = document.getElementById('convite-login');
      if (conviteLogin) conviteLogin.classList.add('hidden');
      pendente.classList.remove('hidden');
    }

    const reenviar = document.getElementById('pendente-reenviar');
    if (reenviar) {
      reenviar.addEventListener('click', async function () {
        if (!emailPendente) {
          toast('Informe o e-mail da conta.', 'erro');
          return;
        }
        const textoOriginal = 'Reenviar e-mail';
        reenviar.disabled = true;
        reenviar.textContent = 'Enviando...';
        try {
          await B.reenviarConfirmacao(emailPendente);
          toast('Se houver um cadastro pendente para este e-mail, enviamos um novo link. Confira a caixa de entrada e o spam.', 'sucesso');
          iniciarCooldown(reenviar, textoOriginal, 60);
        } catch (erro) {
          toast(mensagemAuth(erro), 'erro');
          reenviar.disabled = false;
          reenviar.textContent = textoOriginal;
        }
      });
    }

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (conviteInvalido) {
        toast('Convite inválido. Peça um novo link ao administrador.', 'erro');
        return;
      }
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      const btn = form.querySelector('button[type="submit"]');
      const textoOriginal = btn.textContent;
      btn.textContent = 'Criando conta...';
      btn.disabled = true;

      try {
        const dados = {
          nome: document.getElementById('nome').value.trim(),
          email: document.getElementById('email').value.trim(),
          senha: document.getElementById('senha').value,
          segmento: document.getElementById('segmento').value
        };
        const resultado = await B.cadastro(
          dados.nome,
          dados.email,
          dados.senha,
          conviteDados ? conviteDados.segmento : dados.segmento,
          conviteToken || null
        );
        if (resultado && resultado.pendenteConfirmacao) {
          mostrarPendente(resultado.email || dados.email);
          return;
        }
        window.location.href = conviteDados ? 'dashboard.html' : 'onboarding.html';
      } catch (erro) {
        toast(mensagemAuth(erro), 'erro');
        btn.textContent = textoOriginal;
        btn.disabled = false;
      }
    });

    ['link-termos', 'link-privacidade'].forEach(function (id) {
      const link = document.getElementById(id);
      if (link) {
        link.addEventListener('click', function (e) {
          e.preventDefault();
          toast('Documentos jurídicos em preparação: validação prevista no roadmap.', 'erro');
        });
      }
    });
  }

  function iniciarRecuperacao() {
    const form = document.getElementById('recuperar-form');
    if (!form || !B) return;

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      const email = document.getElementById('recuperar-email').value.trim();
      const btn = form.querySelector('button[type="submit"]');
      const textoOriginal = btn.textContent;
      btn.textContent = 'Enviando...';
      btn.disabled = true;

      try {
        await B.solicitarRedefinicao(email);
        const enviado = document.getElementById('recuperar-enviado');
        const emailEl = document.getElementById('recuperar-email-confirmado');
        if (emailEl) emailEl.textContent = email;
        form.classList.add('hidden');
        if (enviado) enviado.classList.remove('hidden');
        const titulo = document.getElementById('recuperar-titulo');
        const subtitulo = document.getElementById('recuperar-subtitulo');
        if (titulo) titulo.textContent = 'Verifique seu e-mail';
        if (subtitulo) subtitulo.textContent = 'Se este e-mail estiver cadastrado, você receberá um link para criar uma nova senha.';
      } catch (erro) {
        toast(mensagemAuth(erro), 'erro');
        btn.textContent = textoOriginal;
        btn.disabled = false;
      }
    });
  }

  async function iniciarRedefinicao() {
    const form = document.getElementById('redefinir-form');
    if (!form || !B) return;

    if (!B.remoto) {
      mostrarAlerta('redefinir-alerta', 'A redefinição de senha exige o Supabase conectado.', 'erro');
      form.classList.add('hidden');
      return;
    }

    let usuario = null;
    try { usuario = await B.usuario(); } catch (e) { usuario = null; }

    if (!usuario) {
      const alerta = document.getElementById('redefinir-alerta');
      if (alerta) {
        alerta.innerHTML = 'Este link de redefinição é inválido ou expirou. ' +
          '<a href="recuperar-senha.html">Pedir um novo link</a>.';
        alerta.classList.remove('hidden');
      }
      form.classList.add('hidden');
      return;
    }

    const emailEl = document.getElementById('redefinir-email');
    if (emailEl) emailEl.textContent = usuario.email || '';

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      const nova = document.getElementById('nova-senha').value;
      const confirmar = document.getElementById('confirmar-senha').value;
      if (nova !== confirmar) {
        toast('As senhas não conferem.', 'erro');
        return;
      }
      if (nova.length < 8) {
        toast('A nova senha deve ter pelo menos 8 caracteres.', 'erro');
        return;
      }

      const btn = form.querySelector('button[type="submit"]');
      const textoOriginal = btn.textContent;
      btn.textContent = 'Salvando...';
      btn.disabled = true;

      try {
        await B.redefinirSenha(nova);
        const sucesso = document.getElementById('redefinir-sucesso');
        form.classList.add('hidden');
        if (sucesso) sucesso.classList.remove('hidden');
        toast('Senha redefinida com sucesso.', 'sucesso');
        try { await B.logout(); } catch (e) { /* segue para o login de qualquer forma */ }
        setTimeout(function () {
          window.location.href = 'login.html?recuperado=1';
        }, 1400);
      } catch (erro) {
        toast(mensagemAuth(erro), 'erro');
        btn.textContent = textoOriginal;
        btn.disabled = false;
      }
    });
  }

  function iniciarLogout() {
    const btn = document.getElementById('logout-btn');
    if (!btn || !B) return;

    btn.addEventListener('click', async function () {
      try { await B.logout(); } catch (e) { /* segue para o login de qualquer forma */ }
      window.location.href = 'login.html';
    });
  }

  async function init() {
    await preparar();
    avisosDaUrl();
    await aplicarConvite();
    await prepararConviteLogin();
    atualizarAviso();
    iniciarLogin();
    iniciarCadastro();
    iniciarRecuperacao();
    await iniciarRedefinicao();
    iniciarLogout();
    await preencherPerfil();

    if (document.getElementById('login-form') && B && B.remoto && typeof B.garantirPerfil === 'function') {
      try {
        const sessao = await B.garantirPerfil(conviteDaUrl() || null);
        if (sessao) {
          window.location.href = 'dashboard.html';
          return;
        }
      } catch (e) {
        const mensagem = mensagemAuth(e);
        toast(mensagem, 'erro');
        mostrarErroConvite(mensagem);
      }
    }

    if (document.querySelector('.dashboard-layout') && B && B.remoto) {
      let usuario = null;
      try { usuario = await B.usuario(); } catch (e) { usuario = null; }
      if (!usuario) window.location.href = 'login.html';
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
