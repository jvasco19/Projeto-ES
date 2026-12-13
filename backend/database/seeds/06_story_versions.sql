INSERT INTO story_versions (story_id, version_number, role, goal, benefit, change, changed_by, created_at)
SELECT s.id, 1, s.role, s.goal, s.benefit, 'Versão inicial', s.created_by, s.created_at
FROM user_stories s
JOIN features f ON f.id = s.feature_id
WHERE f.title <> 'Exportação de relatórios para Excel' AND s.state = 'confirmed';

INSERT INTO story_versions (story_id, version_number, role, goal, benefit, criteria, change, changed_by, created_at)
SELECT s.id, v.version_number, s.role, s.goal, s.benefit, v.criteria, v.change, s.created_by, now() - v.days_ago * interval '1 day'
FROM (VALUES
  (1, ARRAY['Dado um relatório com filtros, quando exporto, então o ficheiro .xlsx contém apenas as linhas filtradas.'],
      'Versão inicial', 48),
  (2, ARRAY['Dado um relatório com filtros, quando exporto, então o ficheiro .xlsx contém apenas as linhas filtradas.',
            'Dado um relatório com mais de 50 000 linhas, quando exporto, então recebo o ficheiro por email.'],
      'Adicionou o critério "Dado um relatório com mais de 50 000 linhas, quando exporto, então recebo o ficheiro por email."', 20),
  (3, ARRAY['Dado um relatório com filtros, quando exporto, então o ficheiro .xlsx contém apenas as linhas filtradas.',
            'Dado um relatório com mais de 50 000 linhas, quando exporto, então recebo o ficheiro por email.',
            'Dado que não tenho permissão de exportação, quando abro o relatório, então o botão de exportar não aparece.'],
      'Adicionou o critério "Dado que não tenho permissão de exportação, quando abro o relatório, então o botão de exportar não aparece."', 6)
) AS v(version_number, criteria, change, days_ago)
JOIN features f      ON f.title = 'Exportação de relatórios para Excel'
JOIN user_stories s  ON s.feature_id = f.id;
