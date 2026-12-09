// src/lib/studentRounding.ts
//
// Gramas redondas para o ALUNO: ele lê 110, 115, 120 — nunca 123 ou 114.
// Só muda o que aparece na tela; macros e o plano do coach continuam exatos.
// (Arquivo sem dependências para poder ser usado em qualquer lugar, inclusive na lista de compras.)

/**
 * Peso que o aluno lê: múltiplos de 5 g. Abaixo de 10 g fica em número inteiro
 * (3 g virar 5 g seria +67% — fermento, sal, canela…).
 */
export function roundGramsForStudent(v: number): number {
  if (!Number.isFinite(v) || v <= 0) return 0;
  return v < 10 ? Math.round(v) : Math.round(v / 5) * 5;
}
