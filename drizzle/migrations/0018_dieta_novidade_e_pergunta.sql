-- 0018_dieta_novidade_e_pergunta.sql
-- Novidade da Dieta para o aluno + pergunta "facilitou ou dificultou?" na 2ª entrada.
--
-- ORDEM: clique em Publish no Lovable primeiro e rode este SQL depois — o recado aponta para o vídeo e
-- para telas novas. Pode rodar mais de uma vez: nada é duplicado e nada é apagado.

-- 1) O aviso pode pedir a pergunta de acompanhamento (o app só pergunta nos avisos marcados).
ALTER TABLE public.app_announcements
  ADD COLUMN IF NOT EXISTS ask_feedback boolean NOT NULL DEFAULT false;

-- 2) Respostas dos alunos: uma por aluno e aviso.
CREATE TABLE IF NOT EXISTS public.announcement_feedback (
  announcement_id uuid NOT NULL REFERENCES public.app_announcements(id) ON DELETE CASCADE,
  user_id         uuid NOT NULL,
  answer          text NOT NULL,
  comment         text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (announcement_id, user_id),
  CONSTRAINT announcement_feedback_answer CHECK (answer IN ('easier', 'same', 'harder')),
  CONSTRAINT announcement_feedback_comment_len CHECK (comment IS NULL OR char_length(comment) <= 500)
);
CREATE INDEX IF NOT EXISTS announcement_feedback_user_idx ON public.announcement_feedback (user_id);

GRANT SELECT, INSERT ON public.announcement_feedback TO authenticated;
GRANT ALL ON public.announcement_feedback TO service_role;
ALTER TABLE public.announcement_feedback ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users read own announcement feedback" ON public.announcement_feedback;
CREATE POLICY "Users read own announcement feedback" ON public.announcement_feedback FOR SELECT TO authenticated
  USING (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Users insert own announcement feedback" ON public.announcement_feedback;
CREATE POLICY "Users insert own announcement feedback" ON public.announcement_feedback FOR INSERT TO authenticated
  WITH CHECK (user_id = (select auth.uid()));
DROP POLICY IF EXISTS "Admins read all announcement feedback" ON public.announcement_feedback;
CREATE POLICY "Admins read all announcement feedback" ON public.announcement_feedback FOR SELECT TO authenticated
  USING (public.has_role((select auth.uid()), 'admin'));

-- 3) O recado da novidade (publicado, com a pergunta ligada). Para pausar: Admin > Novidades > desligar "Publicado".
INSERT INTO public.app_announcements (slug, title, audience, is_active, ask_feedback, slides)
VALUES (
  'dieta-opcoes-e-trocas',
  'Dieta mais fácil de entender',
  'student',
  true,
  true,
  $json$[
    {
      "icon": "sparkles",
      "title": "Sua dieta ficou mais fácil de seguir",
      "body": "Sem som: acompanhe pelas legendas.",
      "media": {
        "type": "video",
        "src": "/tutorial/novidade-dieta.mp4",
        "poster": "/tutorial/novidade-dieta.jpg",
        "alt": "Vídeo sem som, com legendas, mostrando na tela Dieta o seletor de opções, a gordura que aparece só em algumas opções e a troca de frutas."
      }
    },
    {
      "icon": "utensils",
      "title": "Escolha a opção da refeição",
      "body": "Em cada refeição, toque em Opção 1, Opção 2… no topo do card. Cada opção é uma refeição completa: coma tudo o que está na lista dela.\n\nOs macros do dia acompanham a opção escolhida. A sua escolha vale só para hoje.",
      "cta": { "label": "Ver minha dieta", "route": "/routine" }
    },
    {
      "icon": "zap",
      "title": "Troque um alimento sem sair da tela",
      "body": "Toque em “trocar” ao lado do alimento para ver as equivalências já calculadas. Frutas trocam por outras frutas, com a quantidade certa.\n\nAs gramas aparecem arredondadas (de 5 em 5) para facilitar a medida. O que o seu coach escreveu, como “2 unidades”, continua igual."
    },
    {
      "icon": "book-open",
      "title": "Cada opção mostra só o que é dela",
      "body": "Se uma opção não leva um grupo (por exemplo, gordura), ele não aparece nela. Ao escolher a opção que o inclui, ele aparece, e os macros do dia já contam com ele.\n\nFicou com dúvida? Chame o seu coach."
    }
  ]$json$::jsonb
)
ON CONFLICT (slug) DO NOTHING;
