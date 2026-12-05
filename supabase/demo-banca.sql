-- =====================================================
-- GESTLUX - DADOS DA APRESENTACAO (BANCA)
--
-- PRE-REQUISITOS (Supabase > Authentication > Users):
--   1) demo@gestlux.com.br      (admin)     - Loja Central
--   2) operador@gestlux.com.br  (operador)  - Loja Norte
--   Crie os dois com "Auto Confirm User" marcado.
--
-- Depois rode este arquivo no SQL Editor (como postgres).
--
-- ATENCAO: este script APAGA e recria apenas os produtos e as
-- movimentacoes das organizacoes "Loja Central (exemplo)" e
-- "Loja Norte (exemplo)". Nao remove usuarios, nem outras orgs.
-- Pode rodar de novo a qualquer momento para restaurar a demo.
-- =====================================================

do $$
declare
  v_demo_user uuid;
  v_op_user uuid;
  v_org_central uuid;
  v_org_norte uuid;
begin
  select id into v_demo_user
  from auth.users
  where email = 'demo@gestlux.com.br'
  limit 1;

  select id into v_op_user
  from auth.users
  where email = 'operador@gestlux.com.br'
  limit 1;

  if v_demo_user is null or v_op_user is null then
    raise exception 'Crie demo@gestlux.com.br e operador@gestlux.com.br em Authentication > Users (Auto Confirm) antes de rodar este script.';
  end if;

  -- ---------------------------------------------------
  -- Loja Central (admin demo)
  -- ---------------------------------------------------
  select organizacao_id into v_org_central
  from public.perfis
  where id = v_demo_user;

  if v_org_central is null then
    insert into public.organizacoes (nome, segmento, notificacoes, modulos)
    values ('Loja Central (exemplo)', 'varejo', true, array['7', '8'])
    returning id into v_org_central;
  end if;

  update public.organizacoes
  set nome = 'Loja Central (exemplo)',
      segmento = 'varejo',
      modulos = array['7', '8']
  where id = v_org_central;

  insert into public.perfis (id, organizacao_id, nome, email, papel)
  values (v_demo_user, v_org_central, 'Usuário Demo', 'demo@gestlux.com.br', 'admin')
  on conflict (id) do update
    set organizacao_id = excluded.organizacao_id,
        nome = excluded.nome,
        email = excluded.email,
        papel = 'admin';

  -- ---------------------------------------------------
  -- Loja Norte (operador demo)
  -- ---------------------------------------------------
  select id into v_org_norte
  from public.organizacoes
  where nome = 'Loja Norte (exemplo)'
  limit 1;

  if v_org_norte is null then
    insert into public.organizacoes (nome, segmento, notificacoes, modulos)
    values ('Loja Norte (exemplo)', 'varejo', true, array['7', '8'])
    returning id into v_org_norte;
  end if;

  update public.organizacoes
  set nome = 'Loja Norte (exemplo)',
      segmento = 'varejo',
      modulos = array['7', '8']
  where id = v_org_norte;

  insert into public.perfis (id, organizacao_id, nome, email, papel)
  values (v_op_user, v_org_norte, 'Operador Loja Norte', 'operador@gestlux.com.br', 'operador')
  on conflict (id) do update
    set organizacao_id = excluded.organizacao_id,
        nome = excluded.nome,
        email = excluded.email,
        papel = 'operador';

  -- ---------------------------------------------------
  -- Reset somente dos dados de estoque/vendas da demo
  -- ---------------------------------------------------
  delete from public.movimentacoes
  where organizacao_id in (v_org_central, v_org_norte);

  delete from public.produtos
  where organizacao_id in (v_org_central, v_org_norte);

  -- ---------------------------------------------------
  -- Loja Central: 15 produtos, 340 unidades em estoque
  -- ---------------------------------------------------
  insert into public.produtos
    (organizacao_id, nome, sku, preco, quantidade, minimo, tipo_produto)
  values
    (v_org_central, 'Camiseta Básica', 'CAM-001', 79.90, 120, 20, 'vestuario'),
    (v_org_central, 'Calça Jeans', 'CAL-014', 189.90, 45, 15, 'vestuario'),
    (v_org_central, 'Tênis Esportivo', 'TEN-032', 299.90, 11, 10, 'vestuario'),
    (v_org_central, 'Boné Aba Reta', 'BON-008', 59.90, 55, 20, 'outros'),
    (v_org_central, 'Mochila Urbana', 'MOC-021', 249.90, 8, 10, 'outros'),
    (v_org_central, 'Meias Kit 3', 'MEI-003', 29.90, 20, 10, 'vestuario'),
    (v_org_central, 'Blusa Moletom', 'BLU-010', 149.90, 15, 10, 'vestuario'),
    (v_org_central, 'Saia Midi', 'SAI-011', 119.90, 10, 8, 'vestuario'),
    (v_org_central, 'Cinto de Couro', 'CIN-012', 89.90, 7, 6, 'outros'),
    (v_org_central, 'Óculos de Sol', 'OCU-013', 199.90, 12, 8, 'outros'),
    (v_org_central, 'Relógio Casual', 'REL-014', 349.90, 5, 5, 'outros'),
    (v_org_central, 'Jaqueta Jeans', 'JAQ-015', 259.90, 10, 8, 'vestuario'),
    (v_org_central, 'Short Sarja', 'SHO-016', 99.90, 10, 8, 'vestuario'),
    (v_org_central, 'Carteira Couro', 'CAR-017', 69.90, 4, 6, 'outros'),
    (v_org_central, 'Sandália', 'SAN-018', 139.90, 8, 6, 'vestuario');

  -- Vendas dos últimos 30 dias (3 vendedores + vendas de hoje)
  insert into public.movimentacoes
    (organizacao_id, produto_id, produto_nome, tipo, quantidade, valor, vendedor_nome, criado_em)
  select
    v_org_central,
    p.id,
    p.nome,
    'venda',
    x.qtd,
    p.preco * x.qtd,
    x.vendedor,
    now() - (x.dias || ' days')::interval - (x.horas || ' hours')::interval
  from (values
    (0,  2, 2, 'Ana Martins',   'TEN-032'),
    (0,  3, 3, 'Bruno Costa',   'CAL-014'),
    (0,  4, 4, 'Carla Dias',    'CAM-001'),
    (0,  5, 5, 'Ana Martins',   'BON-008'),
    (0,  4, 6, 'Bruno Costa',   'MEI-003'),
    (1,  1, 2, 'Ana Martins',   'MOC-021'),
    (1,  2, 4, 'Bruno Costa',   'BLU-010'),
    (2,  5, 3, 'Carla Dias',    'MEI-003'),
    (2,  1, 5, 'Ana Martins',   'SAN-018'),
    (3,  1, 2, 'Bruno Costa',   'JAQ-015'),
    (3,  2, 4, 'Carla Dias',    'SAI-011'),
    (4,  3, 3, 'Ana Martins',   'SHO-016'),
    (4,  1, 5, 'Bruno Costa',   'REL-014'),
    (5,  2, 2, 'Carla Dias',    'OCU-013'),
    (5,  4, 4, 'Ana Martins',   'BON-008'),
    (6,  1, 3, 'Bruno Costa',   'SAN-018'),
    (6,  2, 5, 'Carla Dias',    'CIN-012'),
    (7,  2, 2, 'Ana Martins',   'CAM-001'),
    (8,  1, 4, 'Bruno Costa',   'CAL-014'),
    (9,  3, 3, 'Carla Dias',    'MEI-003'),
    (10, 1, 5, 'Ana Martins',   'MOC-021'),
    (11, 2, 2, 'Bruno Costa',   'TEN-032'),
    (12, 1, 4, 'Carla Dias',    'BON-008'),
    (13, 1, 3, 'Ana Martins',   'BLU-010'),
    (14, 2, 5, 'Bruno Costa',   'SHO-016'),
    (15, 1, 2, 'Carla Dias',    'SAI-011'),
    (16, 1, 4, 'Ana Martins',   'OCU-013'),
    (17, 2, 3, 'Bruno Costa',   'CIN-012'),
    (18, 1, 5, 'Carla Dias',    'JAQ-015'),
    (19, 1, 2, 'Ana Martins',   'SAN-018'),
    (20, 2, 4, 'Bruno Costa',   'CAM-001'),
    (21, 1, 3, 'Carla Dias',    'REL-014'),
    (22, 1, 5, 'Ana Martins',   'CAR-017')
  ) as x(dias, qtd, horas, vendedor, sku)
  join public.produtos p
    on p.organizacao_id = v_org_central and p.sku = x.sku;

  -- ---------------------------------------------------
  -- Loja Norte: catálogo e vendas diferentes (bike shop)
  -- ---------------------------------------------------
  insert into public.produtos
    (organizacao_id, nome, sku, preco, quantidade, minimo, tipo_produto)
  values
    (v_org_norte, 'Bicicleta Aro 29', 'BIC-001', 3499.90, 6, 2, 'outros'),
    (v_org_norte, 'Capacete MTB', 'CAP-002', 249.90, 14, 5, 'outros'),
    (v_org_norte, 'Luva Ciclista', 'LUV-003', 89.90, 40, 10, 'outros'),
    (v_org_norte, 'Selim Comfort', 'SEL-004', 129.90, 3, 5, 'outros'),
    (v_org_norte, 'Pedal Alumínio', 'PED-005', 79.90, 25, 8, 'outros'),
    (v_org_norte, 'Bomba de Ar', 'BOM-006', 99.90, 9, 10, 'outros');

  insert into public.movimentacoes
    (organizacao_id, produto_id, produto_nome, tipo, quantidade, valor, vendedor_nome, criado_em)
  select
    v_org_norte,
    p.id,
    p.nome,
    'venda',
    x.qtd,
    p.preco * x.qtd,
    x.vendedor,
    now() - (x.dias || ' days')::interval - (x.horas || ' hours')::interval
  from (values
    (0,  1, 2, 'Rafael Souza', 'BIC-001'),
    (0,  2, 4, 'Bianca Lima',  'CAP-002'),
    (1,  2, 3, 'Rafael Souza', 'LUV-003'),
    (2,  1, 2, 'Bianca Lima',  'SEL-004'),
    (3,  3, 4, 'Rafael Souza', 'PED-005'),
    (4,  2, 3, 'Bianca Lima',  'BOM-006'),
    (5,  1, 2, 'Rafael Souza', 'CAP-002'),
    (6,  2, 4, 'Bianca Lima',  'LUV-003'),
    (7,  1, 3, 'Rafael Souza', 'BIC-001'),
    (8,  2, 2, 'Bianca Lima',  'PED-005'),
    (9,  1, 4, 'Rafael Souza', 'SEL-004'),
    (10, 2, 3, 'Bianca Lima',  'BOM-006'),
    (11, 3, 2, 'Rafael Souza', 'LUV-003'),
    (12, 1, 4, 'Bianca Lima',  'CAP-002'),
    (14, 1, 3, 'Rafael Souza', 'PED-005')
  ) as x(dias, qtd, horas, vendedor, sku)
  join public.produtos p
    on p.organizacao_id = v_org_norte and p.sku = x.sku;

  raise notice 'Demo da banca pronta: Loja Central (admin) e Loja Norte (operador).';
end $$;

-- Conferencia rapida (opcional):
-- select o.nome, p.email, p.papel,
--        count(distinct pr.id) as produtos,
--        count(m.id) as vendas
-- from public.organizacoes o
-- join public.perfis p on p.organizacao_id = o.id
-- left join public.produtos pr on pr.organizacao_id = o.id
-- left join public.movimentacoes m on m.organizacao_id = o.id and m.tipo = 'venda'
-- where o.nome in ('Loja Central (exemplo)', 'Loja Norte (exemplo)')
-- group by 1, 2, 3
-- order by 1;
