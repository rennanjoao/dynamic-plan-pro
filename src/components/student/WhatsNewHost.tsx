// src/components/student/WhatsNewHost.tsx
// Orquestra o aviso automático de novidades na área do aluno.
//
// - Busca os avisos pendentes (função get_pending_announcements, que já aplica
//   RLS, público, expiração e "já viu").
// - Abre UMA apresentação com os slides de todos os avisos pendentes.
// - Marca como visto ao EXIBIR (mesmo critério do StudentOnboardingCard): nunca
//   repete, mesmo que o aluno feche o app sem tocar em nada. O conteúdo continua
//   disponível em "Novidades" (histórico).
// - Avisos marcados com `ask_feedback` ganham, na 2ª entrada seguinte do aluno, a pergunta
//   "facilitou ou dificultou a sua compreensão?" (regra em lib/announcementFollowUp). Ela nunca
//   aparece junto do aviso: se os dois caírem na mesma entrada, espera o aviso ser fechado.
//
// `enabled` deve ser false no Modo Espelho do coach (?previewAs=...): o coach
// não pode consumir o aviso nem a pergunta em nome do aluno.

import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AnnouncementFollowUpDialog } from "@/components/student/AnnouncementFollowUpDialog";
import { WhatsNewDialog } from "@/components/student/WhatsNewDialog";
import {
  fetchPendingAnnouncements, getStudentUserId, markAnnouncementsSeen, submitAnnouncementFeedback,
} from "@/hooks/useWhatsNew";
import {
  enterApp, recordActive, recordAnswered, recordAsked, rememberSeenAnnouncements,
  type FeedbackAnswer, type FollowUpItem,
} from "@/lib/announcementFollowUp";
import { flattenAnnouncements, normalizeSlides, type WhatsNewSlide } from "@/lib/whatsNew";

export function WhatsNewHost({ enabled }: { enabled: boolean }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [slides, setSlides] = useState<WhatsNewSlide[]>([]);
  const [followUp, setFollowUp] = useState<FollowUpItem | null>(null);
  const started = useRef(false);
  const uidRef = useRef<string | null>(null);
  /** Pergunta que já está na hora, esperando o aviso de novidade ser fechado. */
  const held = useRef<FollowUpItem | null>(null);
  /** Já há uma tela (aviso ou pergunta) aberta. */
  const busy = useRef(false);
  useEffect(() => {
    busy.current = open || followUp !== null;
  }, [open, followUp]);

  const showFollowUp = useCallback((item: FollowUpItem) => {
    if (uidRef.current) recordAsked(uidRef.current, item.id);
    setFollowUp(item);
  }, []);

  useEffect(() => {
    if (!enabled || started.current) return;
    started.current = true;
    (async () => {
      const uid = await getStudentUserId();
      uidRef.current = uid;
      // A entrada é contada ANTES de registrar os avisos novos (eles começam na entrada 1).
      const due = uid ? enterApp(uid, Date.now()).due : null;
      let announced = false;
      try {
        const pending = await fetchPendingAnnouncements();
        if (pending.length > 0) {
          const { slides: flat, ids } = flattenAnnouncements(pending);
          // Marca já na exibição (inclui avisos sem slide válido, pra não voltarem vazios).
          void markAnnouncementsSeen(ids);
          // Só pergunta depois de avisos que o aluno realmente viu.
          if (uid) {
            rememberSeenAnnouncements(
              uid,
              pending.filter((a) => normalizeSlides(a.slides).length > 0),
              Date.now(),
            );
          }
          if (flat.length > 0) {
            setSlides(flat);
            setOpen(true);
            announced = true;
          }
        }
      } catch (e) {
        // Recurso opcional: nunca pode atrapalhar o dashboard do aluno.
        console.warn("[whatsNew] não foi possível carregar novidades:", e);
      }
      if (due) {
        if (announced) held.current = due;
        else showFollowUp(due);
      }
    })();
  }, [enabled, showFollowUp]);

  // App aberto de novo depois de um tempo longe (a aba ficou em segundo plano): nova entrada.
  useEffect(() => {
    if (!enabled) return;
    const onVisibility = () => {
      const uid = uidRef.current;
      if (!uid) return;
      if (document.visibilityState !== "visible") {
        recordActive(uid, Date.now());
        return;
      }
      if (busy.current) return;
      const { due } = enterApp(uid, Date.now());
      if (due) showFollowUp(due);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [enabled, showFollowUp]);

  const onAnnouncementOpenChange = (next: boolean) => {
    setOpen(next);
    if (!next && held.current) {
      const due = held.current;
      held.current = null;
      showFollowUp(due);
    }
  };

  const answer = async (a: FeedbackAnswer, comment: string | null) => {
    if (!followUp) return;
    await submitAnnouncementFeedback(followUp.id, a, comment);
    if (uidRef.current) recordAnswered(uidRef.current, followUp.id);
  };

  return (
    <>
      <WhatsNewDialog
        open={open}
        onOpenChange={onAnnouncementOpenChange}
        slides={slides}
        onNavigate={(route) => {
          setOpen(false);
          navigate(route);
        }}
      />
      {followUp && (
        <AnnouncementFollowUpDialog open title={followUp.title} onSubmit={answer} onClose={() => setFollowUp(null)} />
      )}
    </>
  );
}

export default WhatsNewHost;
