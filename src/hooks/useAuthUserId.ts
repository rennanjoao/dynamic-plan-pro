import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { deviceUser } from "@/lib/offlineCache";

/**
 * Encapsula o padrão repetido nas páginas do aluno:
 *   quem está no aparelho → setUserId → (opcional) redirect para /auth
 *
 * Suporta Modo Espelho: com ?previewAs=<student_id> na URL, o coach segue
 * autenticado como ele mesmo — só o id-alvo das queries muda.
 */
export function useAuthUserId(options?: { redirectTo?: string }): string {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const previewAs = searchParams.get("previewAs");
  const [userId, setUserId] = useState("");
  const redirectTo = options?.redirectTo;

  useEffect(() => {
    deviceUser().then(({ id: sessionUid }) => {
      if (!sessionUid) {
        if (redirectTo) navigate(redirectTo);
        return;
      }
      setUserId(previewAs || sessionUid);
    });
  }, [navigate, redirectTo, previewAs]);

  return userId;
}
