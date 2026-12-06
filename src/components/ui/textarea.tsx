import * as React from "react";

import { cn } from "@/lib/utils";

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(({ className, ...props }, ref) => {
  return (
    <textarea
      className={cn(
        "flex min-h-[80px] w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm",
        className,
      )}
      ref={ref}
      // Corretor ortográfico do navegador (português pelo lang da página) e, no celular,
      // correção automática e maiúscula no começo da frase. Dá para desligar por campo.
      spellCheck
      autoCorrect="on"
      autoCapitalize="sentences"
      {...props}
    />
  );
});
Textarea.displayName = "Textarea";

export { Textarea };
