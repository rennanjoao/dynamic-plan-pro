/**
 * O banco devolve no máximo 1000 linhas por consulta. Em históricos longos
 * isso cortava dados em silêncio; aqui a busca segue em páginas até acabar
 * (ou até `maxRows`).
 *
 * Ordene a consulta do MAIS NOVO para o mais antigo: se o teto for atingido,
 * o que fica de fora é o passado, nunca o recente.
 */
export async function fetchAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: unknown }>,
  { pageSize = 1000, maxRows = 10_000 }: { pageSize?: number; maxRows?: number } = {},
): Promise<T[]> {
  const rows: T[] = [];
  while (rows.length < maxRows) {
    const from = rows.length;
    const { data, error } = await page(from, Math.min(from + pageSize, maxRows) - 1);
    if (error) throw error;
    if (!data?.length) break;
    rows.push(...data);
  }
  return rows;
}
