-- 07_metrics.sql: funcionalidades entregues no Atlas CRM, para o lead time e o cycle time

-- Pedidos que deram origem a funcionalidades já concluídas
INSERT INTO feature_requests (product_id, author_id, title, description, category, status, is_public, created_at, updated_at)
SELECT p.id, u.id, r.title, r.description, r.category::request_category, 'delivered', false,
       r.created_at::timestamptz, r.delivered_at::timestamptz
FROM (VALUES
  ('carlos.mendes@exemplo.pt', 'Encontrar clientes e negócios numa só pesquisa',
   'Pesquisar em toda a aplicação sem ter de escolher primeiro o módulo.',
   'usability', '2026-10-01', '2026-11-20'),
  ('sofia.martins@exemplo.pt', 'Ver tudo o que aconteceu com um cliente',
   'Uma cronologia com os contactos, negócios e emails de cada cliente.',
   'usability', '2026-10-06', '2026-11-24')
) AS r(email, title, description, category, created_at, delivered_at)
JOIN products p ON p.link_token = 'atl-7Q2KX9'
JOIN users u    ON u.email = r.email;

INSERT INTO request_status_changes (request_id, from_status, to_status, changed_by, changed_at)
SELECT fr.id, c.from_status::request_status, c.to_status::request_status, u.id, c.changed_at::timestamptz
FROM (VALUES
  ('Encontrar clientes e negócios numa só pesquisa', NULL,        'submitted', 'carlos.mendes@exemplo.pt', '2026-10-01'),
  ('Encontrar clientes e negócios numa só pesquisa', 'submitted', 'in_review', 'ines.carvalho@exemplo.pt', '2026-10-03'),
  ('Encontrar clientes e negócios numa só pesquisa', 'in_review', 'approved',  'ines.carvalho@exemplo.pt', '2026-10-08'),
  ('Encontrar clientes e negócios numa só pesquisa', 'approved',  'planned',   'ines.carvalho@exemplo.pt', '2026-10-20'),
  ('Encontrar clientes e negócios numa só pesquisa', 'planned',   'delivered', 'ines.carvalho@exemplo.pt', '2026-11-20'),
  ('Ver tudo o que aconteceu com um cliente',        NULL,        'submitted', 'sofia.martins@exemplo.pt', '2026-10-06'),
  ('Ver tudo o que aconteceu com um cliente',        'submitted', 'in_review', 'ines.carvalho@exemplo.pt', '2026-10-07'),
  ('Ver tudo o que aconteceu com um cliente',        'in_review', 'approved',  'ines.carvalho@exemplo.pt', '2026-10-14'),
  ('Ver tudo o que aconteceu com um cliente',        'approved',  'planned',   'ines.carvalho@exemplo.pt', '2026-10-22'),
  ('Ver tudo o que aconteceu com um cliente',        'planned',   'delivered', 'ines.carvalho@exemplo.pt', '2026-11-24')
) AS c(title, from_status, to_status, email, changed_at)
JOIN feature_requests fr ON fr.title = c.title
JOIN users u             ON u.email = c.email;

UPDATE features f
SET request_id = fr.id
FROM (VALUES
  ('Pesquisa global',                   'Encontrar clientes e negócios numa só pesquisa'),
  ('Histórico de atividade do cliente', 'Ver tudo o que aconteceu com um cliente')
) AS a(feature_title, request_title)
JOIN feature_requests fr ON fr.title = a.request_title
WHERE f.product_id = fr.product_id AND f.title = a.feature_title;

-- Histórico de estados das funcionalidades concluídas
INSERT INTO feature_status_changes (feature_id, from_status, to_status, changed_by, changed_at)
SELECT f.id, c.from_status::feature_status, c.to_status::feature_status, u.id, c.changed_at::timestamptz
FROM (VALUES
  ('Pesquisa global',                   NULL,          'todo',        'tiago.ferreira@exemplo.pt', '2026-10-20'),
  ('Pesquisa global',                   'todo',        'in_progress', 'rui.matos@exemplo.pt',      '2026-11-02'),
  ('Pesquisa global',                   'in_progress', 'in_review',   'rui.matos@exemplo.pt',      '2026-11-17'),
  ('Pesquisa global',                   'in_review',   'done',        'rui.matos@exemplo.pt',      '2026-11-20'),
  ('Histórico de atividade do cliente', NULL,          'todo',        'tiago.ferreira@exemplo.pt', '2026-10-22'),
  ('Histórico de atividade do cliente', 'todo',        'in_progress', 'miguel.santos@exemplo.pt',  '2026-11-09'),
  ('Histórico de atividade do cliente', 'in_progress', 'in_review',   'miguel.santos@exemplo.pt',  '2026-11-19'),
  ('Histórico de atividade do cliente', 'in_review',   'done',        'miguel.santos@exemplo.pt',  '2026-11-24')
) AS c(feature_title, from_status, to_status, email, changed_at)
JOIN products p ON p.link_token = 'atl-7Q2KX9'
JOIN features f ON f.product_id = p.id AND f.title = c.feature_title
JOIN users u    ON u.email = c.email;
