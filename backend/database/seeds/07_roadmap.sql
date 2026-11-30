-- Roadmap do Lumen Docs para os clientes
-- As datas são relativas ao dia de hoje para haver sempre uma release em cada prazo
INSERT INTO releases (product_id, name, objective, start_date, end_date, status)
SELECT p.id, r.name, r.objective,
       (CURRENT_DATE + make_interval(months => r.start_months))::date,
       (CURRENT_DATE + make_interval(months => r.end_months))::date,
       r.status::release_status
FROM (VALUES
  ('v1.4', 'Documentos longos e Google Drive',       -4, -2, 'done'),
  ('v1.5', 'Exportação e partilha de documentos',    -1,  1, 'in_progress'),
  ('v1.6', 'Recuperar versões anteriores',             2,  4, 'planned'),
  ('v2.0', 'Documentos com validade legal',            6,  9, 'planned')
) AS r(name, objective, start_months, end_months, status)
JOIN products p ON p.link_token = 'lmn-2WQ7RB';

INSERT INTO features (product_id, release_id, title, status, start_date, end_date)
SELECT p.id, rel.id, f.title, f.status::feature_status, rel.start_date, rel.end_date
FROM (VALUES
  ('Índice automático',                                   'v1.4', 'done'),
  ('Integração com Google Drive',                         'v1.4', 'done'),
  ('Exportar documentos para PDF com índice automático', 'v1.5', 'in_progress'),
  ('Comentários na margem do documento',                 'v1.5', 'done'),
  ('Histórico de versões do documento',                   'v1.6', 'todo'),
  ('Assinatura digital de documentos',                    'v2.0', 'todo'),
  ('Modelos de documentos',                               NULL,   'todo')
) AS f(title, release, status)
JOIN products p ON p.link_token = 'lmn-2WQ7RB'
LEFT JOIN releases rel ON rel.product_id = p.id AND rel.name = f.release;
