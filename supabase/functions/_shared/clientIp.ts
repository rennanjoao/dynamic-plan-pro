// IP do cliente para limite de tentativas (check_rate_limit) nas funções públicas.
//
// `x-forwarded-for` pode ser enviado pelo próprio cliente (o primeiro valor da
// lista é falsificável), então quem quisesse burlar o limite bastava trocar o
// cabeçalho a cada chamada. `cf-connecting-ip` é escrito pela borda (Cloudflare)
// e sobrescreve o que o cliente mandar, então vem primeiro. Se a borda não
// mandar esse cabeçalho, mantém o comportamento anterior (x-forwarded-for).
export function clientIp(req: Request): string {
  const edge = req.headers.get("cf-connecting-ip")?.trim();
  if (edge) return edge;
  return (req.headers.get("x-forwarded-for") ?? "unknown").split(",")[0].trim() || "unknown";
}
