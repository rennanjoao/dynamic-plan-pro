INSERT INTO public.app_announcements (slug, title, audience, is_active, slides)
VALUES (
  'treino-rir-e-cadencia',
  'Novidades no seu treino',
  'student',
  true,
  $json$[
    {
      "icon": "dumbbell",
      "title": "Novidades no seu treino",
      "body": "Agora o treino mostra o esforço de cada exercício (RIR) e como executar a cadência.\n\nVeja no vídeo rápido, com voz.",
      "cta": { "label": "Assistir ao vídeo", "route": "/student-area?tutorial=novidadeTreino" }
    },
    {
      "icon": "flame",
      "title": "RIR: o esforço de cada exercício",
      "body": "RIR é quantas repetições bem feitas ainda sobrariam no fim da série.\n\nVerde (RIR 2): sobram duas, foque na técnica.\nLaranja (RIR 1): só mais uma repetição limpa.\nVermelho (RIR 0): falha muscular, só na última série."
    },
    {
      "icon": "target",
      "title": "Cadência: toque no número",
      "body": "Toque no número da cadência para ver como executar. Exemplo: 2010 é descer em 2 segundos e subir em 1, sem pausas.\n\nO ⓘ abre a explicação completa, com o passo a passo.",
      "cta": { "label": "Ver meu treino", "route": "/workout-plan" }
    }
  ]$json$::jsonb
)
ON CONFLICT (slug) DO NOTHING;