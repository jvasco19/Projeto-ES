INSERT INTO feature_dependencies (feature_id, depends_on_id)
SELECT f.id, d.id
FROM (VALUES
  ('Exportação de relatórios para Excel', 'API de exportação de dados'),
  ('Painel de previsão de vendas',        'Exportação de relatórios para Excel'),
  ('Faturação recorrente',                'Exportação de relatórios para Excel'),
  ('Aplicação móvel offline',             'Faturação recorrente')
) AS a(feature_title, depends_on_title)
JOIN products p ON p.link_token = 'atl-7Q2KX9'
JOIN features f ON f.product_id = p.id AND f.title = a.feature_title
JOIN features d ON d.product_id = p.id AND d.title = a.depends_on_title;
