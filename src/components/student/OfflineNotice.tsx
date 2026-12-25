import { WifiOff } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Faixa de aviso: o que está na tela é a cópia guardada no aparelho. */
export function OfflineBanner({ since, onRetry }: { since: string; onRetry: () => void }) {
  const when = new Date(since).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  return (
    <div role="status" data-testid="offline-banner" className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs">
      <WifiOff className="w-4 h-4 shrink-0 text-amber-500" />
      <span className="flex-1">Sem conexão: mostrando o seu plano salvo neste aparelho em {when}.</span>
      <button type="button" onClick={onRetry} className="font-semibold text-primary underline underline-offset-2 py-1">Atualizar</button>
    </div>
  );
}

/** Falhou e não há cópia: diz que é a conexão, não que o plano não existe. */
export function LoadFailed({ onRetry, onBack }: { onRetry: () => void; onBack: () => void }) {
  return (
    <div className="min-h-screen bg-background flex flex-col items-center justify-center gap-3 p-6 text-center" data-testid="load-failed">
      <WifiOff className="w-8 h-8 text-muted-foreground" />
      <h1 className="text-base font-bold text-foreground">Não foi possível carregar</h1>
      <p className="max-w-sm text-sm text-muted-foreground">Confira a sua internet e tente de novo. O seu plano continua salvo.</p>
      <div className="flex gap-2">
        <Button variant="outline" onClick={onBack}>Voltar</Button>
        <Button onClick={onRetry}>Tentar de novo</Button>
      </div>
    </div>
  );
}
