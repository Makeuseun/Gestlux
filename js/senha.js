/* ===========================
   GESTLUX - RECUPERAÇÃO DE SENHA
   Envio do link e definição da nova senha
   =========================== */
(function () {
  'use strict';

  const B = window.GESTLUX_BACKEND || null;

  function toast(mensagem, tipo) {
    if (window.mostrarToast) window.mostrarToast(mensagem, tipo);
  }

  function aviso(texto) {
    const el = document.getElementById('modo-aviso');
    if (el) el.textContent = texto;
  }

  async function preparar() {
    if (B) {
      try { await B.iniciar(); } catch (e) { /* o formulário trata o erro */ }
    }
    if (!B || !B.remoto) {
      aviso('Recuperação por e-mail indisponível no modo local. Conecte o Supabase para usar este recurso.');
      return;
    }
    aviso(document.getElementById('recuperar-form')
      ? 'Supabase conectado. O link será enviado para o e-mail informado.'
      : 'Supabase conectado. Defina sua nova senha abaixo.');
  }

  function iniciarRecuperar() {
    const form = document.getElementById('recuperar-form');
    if (!form) return;

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      const btn = form.querySelector('button[type="submit"]');
      const textoOriginal = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Enviando...';

      try {
        await B.recuperarSenha(document.getElementById('email').value);
        form.reset();
        toast('Se o e-mail estiver cadastrado, o link de recuperação chegará em instantes.', 'sucesso');
        aviso('Confira também a caixa de spam. O link expira após algum tempo por segurança.');
      } catch (erro) {
        toast((erro && erro.message) || 'Não foi possível enviar o link. Tente novamente.', 'erro');
      } finally {
        btn.disabled = false;
        btn.textContent = textoOriginal;
      }
    });
  }

  function iniciarRedefinir() {
    const form = document.getElementById('redefinir-form');
    if (!form) return;

    form.addEventListener('submit', async function (e) {
      e.preventDefault();
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }

      const senha = document.getElementById('senha').value;
      const senha2 = document.getElementById('senha2').value;
      if (senha !== senha2) {
        toast('As senhas não conferem.', 'erro');
        return;
      }

      const btn = form.querySelector('button[type="submit"]');
      const textoOriginal = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Salvando...';

      try {
        await B.definirNovaSenha(senha);
        toast('Senha atualizada. Entre com a nova senha.', 'sucesso');
        setTimeout(function () {
          window.location.href = 'login.html';
        }, 1200);
      } catch (erro) {
        toast((erro && erro.message) || 'Não foi possível salvar a nova senha. Peça um novo link.', 'erro');
        btn.disabled = false;
        btn.textContent = textoOriginal;
      }
    });
  }

  async function iniciar() {
    await preparar();
    iniciarRecuperar();
    iniciarRedefinir();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', iniciar);
  } else {
    iniciar();
  }
})();
