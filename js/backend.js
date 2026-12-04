/* ===========================
   GESTLUX - CAMADA DE DADOS
   Supabase (remoto) com fallback local
   =========================== */
(function () {
  'use strict';

  const CFG = window.GESTLUX_CONFIG || {};
  const CHAVE_DB = 'gestlux_local_db';
  let cliente = null;
  let modo = 'local';
  let dbLocal = null;
  let iniciado = false;

  function uid() {
    return 'local-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  function agora(diasAtras) {
    return new Date(Date.now() - (diasAtras || 0) * 86400000).toISOString();
  }

  function urlDoApp(caminho) {
    return new URL(caminho, window.location.href).toString();
  }

  function bancoInicial() {
    const produtos = [
      { id: uid(), nome: 'Camiseta Básica', sku: 'CAM-001', preco: 79.90, quantidade: 120, minimo: 20 },
      { id: uid(), nome: 'Calça Jeans', sku: 'CAL-014', preco: 189.90, quantidade: 45, minimo: 15 },
      { id: uid(), nome: 'Tênis Esportivo', sku: 'TEN-032', preco: 299.90, quantidade: 9, minimo: 10 },
      { id: uid(), nome: 'Boné Aba Reta', sku: 'BON-008', preco: 59.90, quantidade: 60, minimo: 20 },
      { id: uid(), nome: 'Mochila Urbana', sku: 'MOC-021', preco: 249.90, quantidade: 8, minimo: 10 },
      { id: uid(), nome: 'Meias Kit 3', sku: 'MEI-003', preco: 29.90, quantidade: 200, minimo: 50 }
    ];

    const vendas = [
      ['CAM-001', 3, 0], ['CAL-014', 2, 1], ['TEN-032', 1, 1],
      ['BON-008', 4, 2], ['MOC-021', 1, 3], ['MEI-003', 6, 4],
      ['CAM-001', 2, 5], ['CAL-014', 1, 6]
    ];

    const movimentacoes = vendas.map(function (v) {
      const produto = produtos.find(function (p) { return p.sku === v[0]; });
      return {
        id: uid(),
        produto_id: produto.id,
        produto_nome: produto.nome,
        tipo: 'venda',
        quantidade: v[1],
        valor: produto.preco * v[1],
        vendedor_id: 'local-user',
        vendedor_nome: 'Usuário Demo',
        criado_em: agora(v[2])
      };
    });

    return {
      organizacao: { id: 'local-org', nome: 'Loja Central (exemplo)', segmento: 'varejo', notificacoes: true, respostas: {}, modulos: ['7', '8'] },
      usuarios: [{ id: 'local-user', nome: 'Usuário Demo', email: 'demo@gestlux.com.br', papel: 'admin', avatar_url: null }],
      convites: [],
      produtos: produtos,
      movimentacoes: movimentacoes
    };
  }

  function db() {
    if (dbLocal) return dbLocal;
    try {
      dbLocal = JSON.parse(localStorage.getItem(CHAVE_DB) || 'null') || bancoInicial();
    } catch (e) {
      dbLocal = bancoInicial();
    }
    salvarDb();
    return dbLocal;
  }

  function salvarDb() {
    localStorage.setItem(CHAVE_DB, JSON.stringify(dbLocal));
  }

  function usuarioLocal() {
    let salvo = null;
    try {
      salvo = JSON.parse(localStorage.getItem('gestlux_user') || 'null');
    } catch (e) {
      salvo = null;
    }
    return {
      id: (salvo && salvo.id) || 'local-user',
      nome: (salvo && salvo.nome) || 'Usuário Demo',
      email: (salvo && salvo.email) || 'demo@gestlux.com.br',
      papel: (salvo && salvo.papel) || 'admin',
      avatar_url: (salvo && salvo.avatar_url) || null,
      criado_em: (salvo && salvo.criado_em) || null,
      organizacao_id: db().organizacao.id,
      organizacao: db().organizacao
    };
  }

  async function papelAtual() {
    const user = await usuario();
    return (user && user.papel) || 'operador';
  }

  async function exigirPapel(permitidos, mensagem) {
    const papel = await papelAtual();
    if (permitidos.indexOf(papel) === -1) {
      throw new Error(mensagem || 'Seu papel não tem permissão para esta operação.');
    }
    return papel;
  }

  // Cria o perfil/organização depois do cadastro.
  // O convite e os dados do cadastro ficam no metadata do usuário.
  async function garantirPerfil(tokenConvite) {
    if (modo !== 'remoto') return null;

    const resultado = await cliente.auth.getUser();
    const user = resultado.data && resultado.data.user;
    if (!user) return null;

    const perfil = await cliente.from('perfis')
      .select('id')
      .eq('id', user.id)
      .maybeSingle();
    if (perfil.error) throw perfil.error;

    const meta = user.user_metadata || {};
    const nome = String(meta.nome || (user.email || '').split('@')[0] || 'Usuário');
    const segmento = String(meta.segmento || 'varejo');
    const convite = tokenConvite || meta.convite;

    // Convite explícito (link) tem prioridade. A RPC valida se a conta
    // ainda não tem organização, se já está na mesma ou se pertence a outra.
    if (tokenConvite) {
      const aceite = await cliente.rpc('aceitar_convite', {
        p_token: tokenConvite,
        p_nome_usuario: nome,
        p_email_usuario: user.email
      });
      if (aceite.error) throw aceite.error;
      return user;
    }

    if (perfil.data) return user;

    if (convite) {
      const aceite = await cliente.rpc('aceitar_convite', {
        p_token: convite,
        p_nome_usuario: nome,
        p_email_usuario: user.email
      });
      if (aceite.error) throw aceite.error;
    } else {
      const criacao = await cliente.rpc('criar_organizacao', {
        p_nome: nome,
        p_segmento: segmento,
        p_nome_usuario: nome,
        p_email_usuario: user.email
      });
      if (criacao.error) throw criacao.error;
    }

    return user;
  }

  async function iniciar() {
    if (iniciado) return;
    iniciado = true;

    // 2026: publishable key é o nome novo; anon key legada continua válida.
    // Nunca aceitar service_role/sb_secret no navegador.
    const chavePublica = CFG.supabasePublishableKey || CFG.supabaseAnonKey;
    const chaveSegura = chavePublica && !/service_role|sb_secret/i.test(chavePublica);

    if (CFG.supabaseUrl && chaveSegura && window.supabase && window.supabase.createClient) {
      try {
        cliente = window.supabase.createClient(CFG.supabaseUrl, chavePublica);
        const resultado = await cliente.auth.getSession();
        if (!resultado.error) {
          modo = 'remoto';
          return;
        }
      } catch (e) {
        cliente = null;
      }
    }
    cliente = null;
    modo = 'local';
    db();
  }

  async function login(email, senha, tokenConvite) {
    if (modo === 'remoto') {
      const { data, error } = await cliente.auth.signInWithPassword({ email: email, password: senha });
      if (error) throw error;
      await garantirPerfil(tokenConvite || null);
      return await usuario() || { nome: email.split('@')[0], email: email };
    }

    localStorage.setItem('gestlux_token', 'demo-token-' + Date.now());
    localStorage.setItem('gestlux_user', JSON.stringify({ nome: email.split('@')[0] || 'Usuário Demo', email: email }));
    return usuarioLocal();
  }

  async function cadastro(nome, email, senha, segmento, tokenConvite) {
    if (modo === 'remoto') {
      const { data, error } = await cliente.auth.signUp({
        email: email,
        password: senha,
        options: {
          emailRedirectTo: urlDoApp('login.html?confirmado=1'),
          data: {
            nome: nome,
            segmento: segmento || 'varejo',
            convite: tokenConvite || null
          }
        }
      });
      if (error) {
        // Com "Confirm email" desligado, o Supabase informa a existência da
        // conta. A tela usa a mesma mensagem neutra do fluxo de confirmação.
        if (error.code === 'user_already_exists' || /user already registered/i.test(error.message || '')) {
          return { pendenteConfirmacao: true, email: email };
        }
        throw error;
      }
      if (!data.session) {
        return { pendenteConfirmacao: true, email: email };
      }

      if (tokenConvite) {
        const convite = await cliente.rpc('aceitar_convite', {
          p_token: tokenConvite,
          p_nome_usuario: nome,
          p_email_usuario: email
        });
        if (convite.error) throw convite.error;
      } else {
        const criacao = await cliente.rpc('criar_organizacao', {
          p_nome: nome,
          p_segmento: segmento,
          p_nome_usuario: nome,
          p_email_usuario: email
        });
        if (criacao.error) throw criacao.error;
      }
      return await usuario() || { nome: nome, email: email };
    }

    const convite = tokenConvite ? localConviteValido(tokenConvite) : null;
    const papel = convite ? convite.papel : 'admin';
    const novoId = uid();
    localStorage.setItem('gestlux_token', 'demo-token-' + Date.now());
    localStorage.setItem('gestlux_user', JSON.stringify({
      id: novoId, nome: nome, email: email, segmento: segmento || 'varejo', papel: papel
    }));
    const atual = db();
    if (!convite) atual.organizacao.segmento = segmento;
    atual.usuarios.push({ id: novoId, nome: nome, email: email, papel: papel });
    if (convite) convite.status = 'aceito';
    salvarDb();
    return usuarioLocal();
  }

  async function reenviarConfirmacao(email) {
    if (modo !== 'remoto') {
      throw new Error('O reenvio de confirmação exige o Supabase conectado.');
    }
    const destino = String(email || '').trim();
    if (!destino) throw new Error('Informe o e-mail da conta.');

    const { error } = await cliente.auth.resend({
      type: 'signup',
      email: destino,
      options: { emailRedirectTo: urlDoApp('login.html?confirmado=1') }
    });
    if (error) {
      // Não confirmar se a conta existe: o aviso permanece neutro.
      if (error.code === 'user_already_confirmed' || /already confirmed/i.test(error.message || '')) {
        return;
      }
      throw error;
    }
  }

  async function solicitarRedefinicao(email) {
    if (modo !== 'remoto') {
      throw new Error('A recuperação de senha exige o Supabase conectado. No modo local, qualquer senha é aceita.');
    }
    const destino = String(email || '').trim();
    if (!destino) throw new Error('Informe seu e-mail.');

    const { error } = await cliente.auth.resetPasswordForEmail(destino, {
      redirectTo: urlDoApp('redefinir-senha.html')
    });
    if (error) throw error;
  }

  async function redefinirSenha(novaSenha) {
    const nova = String(novaSenha || '');
    if (nova.length < 8) throw new Error('A nova senha deve ter pelo menos 8 caracteres.');
    if (modo !== 'remoto') {
      throw new Error('A redefinição de senha exige o Supabase conectado.');
    }

    const { error } = await cliente.auth.updateUser({ password: nova });
    if (error) throw error;
  }

  function validarAvatar(arquivo) {
    if (!arquivo) throw new Error('Selecione uma imagem.');
    const tipos = ['image/jpeg', 'image/png', 'image/webp'];
    if (tipos.indexOf(arquivo.type) === -1) {
      throw new Error('Use uma imagem JPG, PNG ou WebP.');
    }
    if (arquivo.size > 1024 * 1024) {
      throw new Error('A foto deve ter no máximo 1 MB.');
    }
    return arquivo;
  }

  function lerArquivoComoDataUrl(arquivo) {
    return new Promise(function (resolve, reject) {
      const leitor = new FileReader();
      leitor.onload = function () { resolve(String(leitor.result || '')); };
      leitor.onerror = function () { reject(new Error('Não foi possível ler a imagem.')); };
      leitor.readAsDataURL(arquivo);
    });
  }

  async function enviarAvatar(arquivo) {
    const imagem = validarAvatar(arquivo);
    const eu = await usuario();
    if (!eu) throw new Error('Usuário não encontrado.');

    if (modo === 'remoto') {
      const caminho = eu.id + '/avatar';
      const { error } = await cliente.storage.from('avatares').upload(caminho, imagem, {
        upsert: true,
        contentType: imagem.type,
        cacheControl: '3600'
      });
      if (error) throw error;
      const publico = cliente.storage.from('avatares').getPublicUrl(caminho);
      return publico.data.publicUrl + '?v=' + Date.now();
    }

    // No modo local, a foto fica como data URL no localStorage.
    return await lerArquivoComoDataUrl(imagem);
  }

  async function atualizarMeuPerfil(nome, avatarUrl) {
    const nomeLimpo = String(nome || '').trim();
    if (nomeLimpo.length < 2) throw new Error('Informe um nome com pelo menos 2 caracteres.');
    if (nomeLimpo.length > 80) throw new Error('O nome deve ter no máximo 80 caracteres.');
    const avatar = avatarUrl === undefined ? null : avatarUrl;

    if (modo === 'remoto') {
      const { error } = await cliente.rpc('atualizar_meu_perfil', {
        p_nome: nomeLimpo,
        p_avatar_url: avatar
      });
      if (error) throw error;
      return;
    }

    const eu = await usuario();
    if (!eu) throw new Error('Usuário não encontrado.');
    const atual = db();
    const pessoa = (atual.usuarios || []).find(function (u) { return u.id === eu.id; });
    if (pessoa) {
      pessoa.nome = nomeLimpo;
      if (avatar !== null) pessoa.avatar_url = avatar;
      salvarDb();
    }
    const salvo = {
      id: eu.id,
      nome: nomeLimpo,
      email: eu.email,
      papel: eu.papel,
      avatar_url: avatar !== null ? avatar : eu.avatar_url,
      criado_em: eu.criado_em
    };
    localStorage.setItem('gestlux_user', JSON.stringify(salvo));
  }

  async function estatisticasPerfil() {
    if (modo === 'remoto') {
      const { data, error } = await cliente.rpc('estatisticas_perfil');
      if (error) throw error;
      const d = data || {};
      return {
        vendas: Number(d.vendas) || 0,
        itens: Number(d.itens) || 0,
        total: Number(d.total) || 0,
        ultima_venda: d.ultima_venda || null
      };
    }

    const eu = await usuario();
    const vendas = (db().movimentacoes || []).filter(function (m) {
      return m.tipo === 'venda' && eu && m.vendedor_id === eu.id;
    });
    return {
      vendas: vendas.length,
      itens: vendas.reduce(function (soma, m) { return soma + (Number(m.quantidade) || 0); }, 0),
      total: vendas.reduce(function (soma, m) { return soma + (Number(m.valor) || 0); }, 0),
      ultima_venda: vendas.length
        ? vendas.map(function (m) { return m.criado_em; }).sort().pop()
        : null
    };
  }

  async function alterarSenha(senhaAtual, novaSenha) {
    const nova = String(novaSenha || '');
    if (nova.length < 8) throw new Error('A nova senha deve ter pelo menos 8 caracteres.');
    if (modo !== 'remoto') {
      throw new Error('A troca de senha exige o Supabase conectado. No modo local, qualquer senha é aceita.');
    }

    const eu = await usuario();
    if (!eu) throw new Error('Usuário não encontrado.');
    const login = await cliente.auth.signInWithPassword({
      email: eu.email,
      password: String(senhaAtual || '')
    });
    if (login.error) throw new Error('Senha atual incorreta.');

    const { error } = await cliente.auth.updateUser({ password: nova });
    if (error) throw error;
  }

  async function excluirMinhaConta(senha) {
    const eu = await usuario();
    if (!eu) throw new Error('Usuário não encontrado.');
    if (String(eu.email || '').toLowerCase() === 'demo@gestlux.com.br') {
      throw new Error('A conta de demonstração não pode ser excluída.');
    }

    if (modo === 'remoto') {
      const login = await cliente.auth.signInWithPassword({
        email: eu.email,
        password: String(senha || '')
      });
      if (login.error) throw new Error('Senha incorreta.');
      const { error } = await cliente.rpc('excluir_minha_conta');
      if (error) throw error;
      try {
        await cliente.auth.signOut();
      } catch (e) {
        // A conta já foi removida; uma falha ao encerrar a sessão local
        // não deve desfazer a exclusão.
      }
      return;
    }

    const atual = db();
    const restantes = (atual.usuarios || []).filter(function (u) { return u.id !== eu.id; });
    const aindaTemAdmin = restantes.some(function (u) { return u.papel === 'admin'; });
    if (restantes.length && eu.papel === 'admin' && !aindaTemAdmin) {
      throw new Error('Promova outro administrador antes de excluir sua conta.');
    }

    atual.usuarios = restantes;
    if (!atual.usuarios.length) {
      dbLocal = null;
      localStorage.removeItem(CHAVE_DB);
      localStorage.removeItem('gestlux_config');
    } else {
      salvarDb();
    }
    ['gestlux_token', 'gestlux_user'].forEach(function (chave) {
      localStorage.removeItem(chave);
      sessionStorage.removeItem(chave);
    });
  }

  async function excluirUsuario(usuarioId) {
    await exigirPapel(['admin'], 'Somente administradores podem excluir pessoas.');
    const eu = await usuario();
    if (eu && eu.id === usuarioId) {
      throw new Error('Use a opção de excluir a própria conta no perfil.');
    }

    if (modo === 'remoto') {
      const { error } = await cliente.rpc('excluir_usuario', { p_usuario_id: usuarioId });
      if (error) throw error;
      return;
    }

    const atual = db();
    const alvo = (atual.usuarios || []).find(function (u) { return u.id === usuarioId; });
    if (!alvo) throw new Error('Pessoa não encontrada.');
    if (String(alvo.email || '').toLowerCase() === 'demo@gestlux.com.br') {
      throw new Error('A conta de demonstração não pode ser excluída.');
    }
    if (alvo.papel === 'admin') {
      const admins = atual.usuarios.filter(function (u) { return u.papel === 'admin'; });
      if (admins.length <= 1) {
        throw new Error('A organização precisa de pelo menos um administrador.');
      }
    }
    atual.usuarios = atual.usuarios.filter(function (u) { return u.id !== usuarioId; });
    salvarDb();
  }

  function localConviteValido(token) {
    const atual = db();
    if (!atual.convites) atual.convites = [];
    return atual.convites.find(function (c) {
      return c.token === token && c.status === 'pendente';
    }) || null;
  }

  // Preferências do onboarding (respostas + módulos ativos).
  async function salvarOnboarding(respostas, modulos) {
    await exigirPapel(['admin'], 'Somente administradores podem alterar configurações.');
    const dadosRespostas = respostas && typeof respostas === 'object' ? respostas : {};
    const listaModulos = Array.isArray(modulos) ? modulos.map(String) : [];

    if (modo === 'remoto') {
      const { error } = await cliente.rpc('salvar_onboarding', {
        p_respostas: dadosRespostas,
        p_modulos: listaModulos
      });
      if (error) throw error;
      return;
    }

    const atual = db();
    atual.organizacao.respostas = dadosRespostas;
    atual.organizacao.modulos = listaModulos;
    salvarDb();
  }

  async function logout() {
    if (modo === 'remoto') {
      await cliente.auth.signOut();
      return;
    }
    ['gestlux_token', 'gestlux_user'].forEach(function (chave) {
      localStorage.removeItem(chave);
      sessionStorage.removeItem(chave);
    });
  }

  async function usuario() {
    if (modo === 'remoto') {
      const resultado = await cliente.auth.getUser();
      const user = resultado.data && resultado.data.user;
      if (!user) return null;

      let perfil = await cliente
        .from('perfis')
        .select('nome, email, papel, organizacao_id, avatar_url, criado_em')
        .eq('id', user.id)
        .maybeSingle();

      // Compatibilidade durante a migração: se a coluna avatar_url ainda
      // não existir, busca o perfil básico para não bloquear o acesso.
      if (perfil.error) {
        perfil = await cliente
          .from('perfis')
          .select('nome, email, papel, organizacao_id')
          .eq('id', user.id)
          .maybeSingle();
      }

      let org = null;
      if (perfil.data && perfil.data.organizacao_id) {
        const orgResult = await cliente
          .from('organizacoes')
          .select('nome, segmento, notificacoes, respostas, modulos')
          .eq('id', perfil.data.organizacao_id)
          .maybeSingle();
        org = orgResult.data;
      }

      return {
        id: user.id,
        nome: (perfil.data && perfil.data.nome) || user.email.split('@')[0],
        email: user.email,
        papel: (perfil.data && perfil.data.papel) || 'operador',
        avatar_url: (perfil.data && perfil.data.avatar_url) || null,
        criado_em: (perfil.data && perfil.data.criado_em) || user.created_at || null,
        organizacao_id: perfil.data && perfil.data.organizacao_id,
        organizacao: org || { nome: 'Minha organização', segmento: 'varejo', notificacoes: true, respostas: {}, modulos: ['7', '8'] }
      };
    }
    return usuarioLocal();
  }

  async function carregarDados() {
    if (modo === 'remoto') {
      const [produtos, movimentacoes] = await Promise.all([
        cliente.from('produtos').select('*').order('nome'),
        cliente.from('movimentacoes').select('*').order('criado_em', { ascending: false }).limit(50)
      ]);
      if (produtos.error) throw produtos.error;
      if (movimentacoes.error) throw movimentacoes.error;
      return { produtos: produtos.data || [], movimentacoes: movimentacoes.data || [] };
    }
    const atual = db();
    return {
      produtos: atual.produtos.slice(),
      movimentacoes: atual.movimentacoes.slice().sort(function (a, b) {
        return new Date(b.criado_em) - new Date(a.criado_em);
      })
    };
  }

  // Produto criado com estoque inicial é uma entrada real de mercadoria.
  // Se a quantidade for zero, não há movimentação para registrar.
  function entradaInicial(dados) {
    const quantidade = Math.round(Number(dados.quantidade) || 0);
    if (quantidade <= 0) return null;
    const nota = String(dados.nota_fiscal || '').trim().slice(0, 180);
    return {
      tipo: 'entrada',
      quantidade: quantidade,
      valor: 0,
      fornecedor: String(dados.fornecedor_padrao || '').trim().slice(0, 120) || null,
      data_validade: dados.data_validade || null,
      observacao: nota ? 'NF: ' + nota : null
    };
  }

  async function adicionarProduto(dados) {
    await exigirPapel(['admin', 'gerente'], 'Somente administradores e gerentes podem cadastrar produtos.');
    if (modo === 'remoto') {
      const user = await usuario();
      const { data, error } = await cliente.from('produtos').insert([{
        organizacao_id: user.organizacao_id,
        nome: dados.nome,
        sku: dados.sku || null,
        preco: Number(dados.preco) || 0,
        quantidade: Number(dados.quantidade) || 0,
        minimo: Number(dados.minimo) || 0,
        tipo_produto: dados.tipo_produto || null,
        data_validade: dados.data_validade || null,
        nota_fiscal: dados.nota_fiscal || null,
        codigo_barras: dados.codigo_barras || null,
        fornecedor_padrao: dados.fornecedor_padrao || null
      }]).select().single();
      if (error) throw traduzirErroProduto(error);

      const entrada = entradaInicial(dados);
      if (entrada) {
        const movimentacao = await cliente.from('movimentacoes').insert([Object.assign({
          organizacao_id: user.organizacao_id,
          produto_id: data.id,
          produto_nome: data.nome
        }, entrada)]);
        if (movimentacao.error) throw movimentacao.error;
      }
      return data;
    }
    const produto = {
      id: uid(),
      nome: dados.nome,
      sku: dados.sku || '',
      preco: Number(dados.preco) || 0,
      quantidade: Number(dados.quantidade) || 0,
      minimo: Number(dados.minimo) || 0,
      tipo_produto: dados.tipo_produto || null,
      data_validade: dados.data_validade || null,
      nota_fiscal: dados.nota_fiscal || null,
      codigo_barras: dados.codigo_barras || null,
      fornecedor_padrao: dados.fornecedor_padrao || null
    };
    db().produtos.push(produto);

    const entrada = entradaInicial(dados);
    if (entrada) {
      db().movimentacoes.push(Object.assign({
        id: uid(),
        produto_id: produto.id,
        produto_nome: produto.nome,
        criado_em: new Date().toISOString()
      }, entrada));
    }
    salvarDb();
    return produto;
  }

  // Atualiza o cadastro do produto. Se a quantidade mudar,
  // registra uma movimentação de ajuste (entrada ou saída).
  async function atualizarProduto(id, dados) {
    await exigirPapel(['admin', 'gerente'], 'Somente administradores e gerentes podem editar produtos.');
    const novaQuantidade = Math.round(Number(dados.quantidade));
    if (!isFinite(novaQuantidade) || novaQuantidade < 0) {
      throw new Error('Informe uma quantidade válida.');
    }

    if (modo === 'remoto') {
      const user = await usuario();
      const atual = await cliente.from('produtos')
        .select('quantidade')
        .eq('id', id)
        .eq('organizacao_id', user.organizacao_id)
        .maybeSingle();
      if (!atual.data) throw new Error('Produto não encontrado.');

      const { error } = await cliente.from('produtos').update({
        nome: dados.nome,
        sku: dados.sku || null,
        preco: Number(dados.preco) || 0,
        quantidade: novaQuantidade,
        minimo: Number(dados.minimo) || 0,
        tipo_produto: dados.tipo_produto || null,
        data_validade: dados.data_validade || null,
        nota_fiscal: dados.nota_fiscal || null,
        codigo_barras: dados.codigo_barras || null,
        fornecedor_padrao: dados.fornecedor_padrao || null
      }).eq('id', id);
      if (error) throw traduzirErroProduto(error);

      const delta = novaQuantidade - Math.round(Number(atual.data.quantidade));
      if (delta !== 0) {
        const mov = await cliente.from('movimentacoes').insert([{
          organizacao_id: user.organizacao_id,
          produto_id: id,
          produto_nome: dados.nome,
          tipo: delta > 0 ? 'entrada' : 'saida',
          quantidade: Math.abs(delta),
          valor: 0
        }]);
        if (mov.error) throw mov.error;
      }
      return;
    }

    const atual = db();
    const produto = atual.produtos.find(function (p) { return p.id === id; });
    if (!produto) throw new Error('Produto não encontrado.');

    const delta = novaQuantidade - Math.round(Number(produto.quantidade));
    produto.nome = dados.nome;
    produto.sku = dados.sku || '';
    produto.preco = Number(dados.preco) || 0;
    produto.quantidade = novaQuantidade;
    produto.minimo = Number(dados.minimo) || 0;
    produto.tipo_produto = dados.tipo_produto || null;
    produto.data_validade = dados.data_validade || null;
    produto.nota_fiscal = dados.nota_fiscal || null;
    produto.codigo_barras = dados.codigo_barras || null;
    produto.fornecedor_padrao = dados.fornecedor_padrao || null;

    if (delta !== 0) {
      atual.movimentacoes.push({
        id: uid(),
        produto_id: produto.id,
        produto_nome: produto.nome,
        tipo: delta > 0 ? 'entrada' : 'saida',
        quantidade: Math.abs(delta),
        valor: 0,
        criado_em: new Date().toISOString()
      });
    }
    salvarDb();
  }

  // A exclusão preserva o histórico: se o produto tem vendas/movimentações
  // registradas, só pode ser excluído com estoque zerado. As movimentações
  // ficam com produto_nome para continuar nos relatórios.
  async function excluirProduto(id) {
    await exigirPapel(['admin', 'gerente'], 'Somente administradores e gerentes podem excluir produtos.');
    const mensagemEstoque = 'Este produto tem histórico e ainda tem estoque. Zere o estoque para poder excluí-lo.';

    if (modo === 'remoto') {
      const user = await usuario();
      const atual = await cliente.from('produtos')
        .select('quantidade')
        .eq('id', id)
        .eq('organizacao_id', user.organizacao_id)
        .maybeSingle();
      if (!atual.data) throw new Error('Produto não encontrado.');

      if (Number(atual.data.quantidade) > 0) {
        const count = await cliente.from('movimentacoes')
          .select('id', { count: 'exact', head: true })
          .eq('produto_id', id);
        if (count.error) throw count.error;
        if ((count.count || 0) > 0) throw new Error(mensagemEstoque);
      }

      const { error } = await cliente.from('produtos').delete().eq('id', id);
      if (error) throw traduzirErroProduto(error);
      return;
    }

    const atual = db();
    const produto = atual.produtos.find(function (p) { return p.id === id; });
    if (!produto) throw new Error('Produto não encontrado.');

    const temHistorico = atual.movimentacoes.some(function (m) { return m.produto_id === id; });
    if (Number(produto.quantidade) > 0 && temHistorico) throw new Error(mensagemEstoque);

    atual.movimentacoes.forEach(function (m) {
      if (m.produto_id === id) m.produto_id = null;
    });
    atual.produtos = atual.produtos.filter(function (p) { return p.id !== id; });
    salvarDb();
  }

  function traduzirErroProduto(erro) {
    if (erro && erro.code === '23505') {
      return new Error('SKU já cadastrado nesta organização.');
    }
    return erro;
  }

  async function registrarVenda(produtoId, quantidade, vendedor) {
    const qtd = Number(quantidade);
    if (!qtd || qtd <= 0) throw new Error('Informe uma quantidade válida.');

    const pessoa = vendedor || await usuario();
    const vendedorId = pessoa && pessoa.id ? pessoa.id : null;
    const vendedorNome = pessoa && pessoa.nome ? pessoa.nome : null;

    if (modo === 'remoto') {
      const { error } = await cliente.rpc('registrar_venda_com_pessoa', {
        p_produto_id: produtoId,
        p_quantidade: qtd,
        p_vendedor_id: vendedorId,
        p_vendedor_nome: vendedorNome
      });
      if (error) throw error;
      return;
    }

    const atual = db();
    const produto = atual.produtos.find(function (p) { return p.id === produtoId; });
    if (!produto) throw new Error('Produto não encontrado.');
    if (produto.quantidade < qtd) throw new Error('Estoque insuficiente.');
    produto.quantidade -= qtd;
    atual.movimentacoes.push({
      id: uid(),
      produto_id: produtoId,
      produto_nome: produto.nome,
      tipo: 'venda',
      quantidade: qtd,
      valor: produto.preco * qtd,
      vendedor_id: vendedorId,
      vendedor_nome: vendedorNome,
      criado_em: new Date().toISOString()
    });
    salvarDb();
  }

  // Entrada manual de estoque: sempre gera uma movimentação do tipo "entrada".
  async function registrarEntrada(produtoId, quantidade, observacao, detalhes) {
    const qtd = Number(quantidade);
    if (!qtd || qtd <= 0) throw new Error('Informe uma quantidade válida.');
    const obs = String(observacao || '').trim().slice(0, 200);
    const extra = detalhes || {};
    const fornecedor = String(extra.fornecedor || '').trim().slice(0, 120) || null;
    const lote = String(extra.lote || '').trim().slice(0, 120) || null;
    const validade = extra.data_validade || null;

    if (modo === 'remoto') {
      const { error } = await cliente.rpc('registrar_entrada', {
        p_produto_id: produtoId,
        p_quantidade: qtd,
        p_observacao: obs,
        p_fornecedor: fornecedor,
        p_lote: lote,
        p_data_validade: validade || null
      });
      if (error) throw error;
      return;
    }

    const atual = db();
    const produto = atual.produtos.find(function (p) { return p.id === produtoId; });
    if (!produto) throw new Error('Produto não encontrado.');
    produto.quantidade = Number(produto.quantidade) + qtd;
    atual.movimentacoes.push({
      id: uid(),
      produto_id: produtoId,
      produto_nome: produto.nome,
      tipo: 'entrada',
      quantidade: qtd,
      valor: 0,
      observacao: obs,
      fornecedor: fornecedor,
      lote: lote,
      data_validade: validade,
      criado_em: new Date().toISOString()
    });
    salvarDb();
  }

  async function salvarConfig(dados) {
    await exigirPapel(['admin'], 'Somente administradores podem alterar configurações.');
    if (modo === 'remoto') {
      const user = await usuario();
      const { error } = await cliente.from('organizacoes').update({
        nome: dados.organizacao,
        segmento: dados.segmento,
        notificacoes: dados.notificacoes
      }).eq('id', user.organizacao_id);
      if (error) throw error;
      return;
    }
    db().organizacao = Object.assign({}, db().organizacao || {}, {
      id: 'local-org',
      nome: dados.organizacao,
      segmento: dados.segmento,
      notificacoes: dados.notificacoes
    });
    localStorage.setItem('gestlux_config', JSON.stringify(dados));
    salvarDb();
  }

  async function listarUsuarios() {
    await exigirPapel(['admin', 'gerente'], 'Somente administradores e gerentes podem ver pessoas.');
    if (modo === 'remoto') {
      const user = await usuario();
      let consulta = await cliente.from('perfis')
        .select('id, nome, email, papel, avatar_url, criado_em')
        .eq('organizacao_id', user.organizacao_id);
      if (consulta.error) {
        consulta = await cliente.from('perfis')
          .select('id, nome, email, papel, criado_em')
          .eq('organizacao_id', user.organizacao_id);
      }
      if (consulta.error) throw consulta.error;
      return consulta.data || [];
    }
    return db().usuarios.slice();
  }

  async function listarFornecedores() {
    let nomes = [];
    try {
      if (modo === 'remoto') {
        const user = await usuario();
        const [movimentacoes, produtos] = await Promise.all([
          cliente.from('movimentacoes').select('fornecedor').eq('organizacao_id', user.organizacao_id),
          cliente.from('produtos').select('fornecedor_padrao').eq('organizacao_id', user.organizacao_id)
        ]);
        if (movimentacoes.error) throw movimentacoes.error;
        if (produtos.error) throw produtos.error;
        nomes = (movimentacoes.data || []).map(function (m) { return m.fornecedor; })
          .concat((produtos.data || []).map(function (p) { return p.fornecedor_padrao; }));
      } else {
        const atual = db();
        nomes = (atual.movimentacoes || []).map(function (m) { return m.fornecedor; })
          .concat((atual.produtos || []).map(function (p) { return p.fornecedor_padrao; }));
      }
    } catch (e) {
      return [];
    }

    return nomes
      .filter(Boolean)
      .map(function (nome) { return String(nome).trim(); })
      .filter(Boolean)
      .filter(function (nome, indice, lista) { return lista.indexOf(nome) === indice; })
      .sort(function (a, b) { return a.localeCompare(b, 'pt-BR'); });
  }

  async function detalhesConvite(token) {
    if (!token) throw new Error('Link de convite inválido.');
    if (modo === 'remoto') {
      const { data, error } = await cliente.rpc('detalhes_convite', { p_token: token });
      if (error) throw error;
      return (data && data[0]) || null;
    }
    const convite = localConviteValido(token);
    if (!convite) return null;
    return {
      email: convite.email,
      nome: convite.nome,
      papel: convite.papel,
      organizacao: db().organizacao.nome,
      segmento: db().organizacao.segmento
    };
  }

  async function criarConvite(email, nome, papel) {
    const emailLimpo = String(email || '').trim().toLowerCase();
    if (!emailLimpo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailLimpo)) {
      throw new Error('Informe um e-mail válido.');
    }
    if (!['admin', 'gerente', 'operador'].includes(papel)) throw new Error('Papel inválido.');

    const papelChamador = await exigirPapel(
      ['admin', 'gerente'],
      'Somente administradores e gerentes podem convidar.'
    );
    if (papelChamador === 'gerente' && papel !== 'operador') {
      throw new Error('Gerentes podem convidar apenas operadores.');
    }

    if (modo === 'remoto') {
      const { data, error } = await cliente.rpc('criar_convite', {
        p_email: emailLimpo,
        p_nome: String(nome || '').trim(),
        p_papel: papel
      });
      if (error) throw traduzirErroConvite(error);
      return data;
    }

    const atual = db();
    if (!atual.convites) atual.convites = [];
    if (atual.convites.some(function (c) { return c.email === emailLimpo && c.status === 'pendente'; })) {
      throw new Error('Já existe um convite pendente para este e-mail.');
    }
    const token = encodeURIComponent(uid().replace(/[^a-z0-9]/gi, '') + Math.random().toString(36).slice(2, 18));
    atual.convites.push({
      id: uid(),
      email: emailLimpo,
      nome: String(nome || '').trim(),
      papel: papel,
      token: token,
      status: 'pendente',
      criado_em: new Date().toISOString()
    });
    salvarDb();
    return token;
  }

  async function listarConvites() {
    await exigirPapel(['admin', 'gerente'], 'Somente administradores e gerentes podem ver convites.');
    if (modo === 'remoto') {
      const { data, error } = await cliente.from('convites')
        .select('id, email, nome, papel, token, status, criado_em')
        .order('criado_em', { ascending: false });
      if (error) throw error;
      return data || [];
    }
    const atual = db();
    if (!atual.convites) atual.convites = [];
    return atual.convites.slice();
  }

  async function cancelarConvite(token) {
    if (!token) return;
    await exigirPapel(['admin', 'gerente'], 'Somente administradores e gerentes podem cancelar convites.');
    if (modo === 'remoto') {
      const { error } = await cliente.rpc('cancelar_convite', { p_token: token });
      if (error) throw error;
      return;
    }
    const atual = db();
    const convite = (atual.convites || []).find(function (c) { return c.token === token; });
    if (convite) convite.status = 'cancelado';
    salvarDb();
  }

  async function atualizarPapel(usuarioId, papel) {
    if (!['admin', 'gerente', 'operador'].includes(papel)) throw new Error('Papel inválido.');
    await exigirPapel(['admin'], 'Somente administradores podem alterar papéis.');
    const eu = await usuario();
    if (eu && usuarioId === eu.id) throw new Error('Você não pode alterar seu próprio papel.');

    if (modo === 'remoto') {
      const { error } = await cliente.rpc('atualizar_papel', {
        p_usuario_id: usuarioId,
        p_papel: papel
      });
      if (error) throw error;
      return;
    }
    const atual = db();
    const pessoa = (atual.usuarios || []).find(function (u) { return u.id === usuarioId; });
    if (!pessoa) throw new Error('Pessoa não encontrada.');
    pessoa.papel = papel;
    salvarDb();
  }

  function traduzirErroConvite(erro) {
    if (erro && erro.code === '23505') {
      return new Error('Já existe um convite pendente para este e-mail.');
    }
    return erro;
  }

  window.GESTLUX_BACKEND = {
    iniciar: iniciar,
    get modo() { return modo; },
    get remoto() { return modo === 'remoto'; },
    login: login,
    cadastro: cadastro,
    reenviarConfirmacao: reenviarConfirmacao,
    solicitarRedefinicao: solicitarRedefinicao,
    redefinirSenha: redefinirSenha,
    garantirPerfil: garantirPerfil,
    atualizarMeuPerfil: atualizarMeuPerfil,
    enviarAvatar: enviarAvatar,
    estatisticasPerfil: estatisticasPerfil,
    alterarSenha: alterarSenha,
    excluirMinhaConta: excluirMinhaConta,
    excluirUsuario: excluirUsuario,
    logout: logout,
    usuario: usuario,
    carregarDados: carregarDados,
    adicionarProduto: adicionarProduto,
    atualizarProduto: atualizarProduto,
    excluirProduto: excluirProduto,
    registrarVenda: registrarVenda,
    registrarEntrada: registrarEntrada,
    salvarOnboarding: salvarOnboarding,
    salvarConfig: salvarConfig,
    listarUsuarios: listarUsuarios,
    listarFornecedores: listarFornecedores,
    detalhesConvite: detalhesConvite,
    criarConvite: criarConvite,
    listarConvites: listarConvites,
    cancelarConvite: cancelarConvite,
    atualizarPapel: atualizarPapel
  };
})();
