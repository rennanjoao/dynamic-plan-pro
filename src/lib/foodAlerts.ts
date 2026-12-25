/**
 * Aviso de ATENÇÃO para o coach montar a dieta: cruza o que a aluna escreveu em
 * "alergias / intolerâncias" com o nome do alimento. É uma ajuda por palavras
 * (não é diagnóstico nem bloqueia nada); quem decide é o coach.
 */
import { normFood } from "@/lib/foodSearch";

interface Group {
  label: string;
  cites: RegExp;
  foods: RegExp;
  safe?: RegExp;
}

const GROUPS: Group[] = [
  {
    label: "lactose/leite",
    cites: /\b(lactose|laticinios?|leite|aplv|caseina)\b/,
    foods: /\b(leite|queijo|iogurte|requeijao|whey|manteiga|nata|coalhada|ricota|mucarela|mussarela|parmesao|cottage|kefir|caseina)\b/,
    safe: /\b(leite (de )?(coco|amendoas?|soja|aveia|arroz|castanhas?)|leite vegetal|vegano|vegetal)\b/,
  },
  {
    label: "glúten",
    cites: /\b(gluten|trigo|celiac[ao])\b/,
    foods: /\b(trigo|pao|paes|macarrao|massa|biscoito|bolacha|torrada|bolo|cevada|centeio|aveia|granola|pizza|lasanha|seitan|nhoque)\b/,
    safe: /\b(sem gluten|pao de queijo|tapioca|farinha de (arroz|mandioca|milho|coco)|macarrao de arroz)\b/,
  },
  { label: "ovo", cites: /\bovos?\b/, foods: /\b(ovos?|omelete|maionese|gemas?|claras?|albumina)\b/ },
  { label: "amendoim", cites: /\bamendoim\b/, foods: /\b(amendoim|pacoca)\b/ },
  {
    label: "castanhas/nozes",
    cites: /\b(castanhas?|nozes|noz|oleaginosas?|amendoas?|avelas?|pistaches?)\b/,
    foods: /\b(castanhas?|nozes|noz|amendoas?|avelas?|pistaches?|macadamias?)\b/,
  },
  {
    label: "frutos do mar",
    cites: /\b(frutos do mar|camarao|crustaceos?|mariscos?)\b/,
    foods: /\b(camarao|lagosta|caranguejo|siri|lula|polvo|mariscos?|ostras?|mexilhao)\b/,
  },
  { label: "peixe", cites: /\b(peixes?|pescados?)\b/, foods: /\b(peixes?|tilapia|salmao|atum|sardinha|merluza|bacalhau|pescada|cacao|truta)\b/ },
  { label: "soja", cites: /\bsoja\b/, foods: /\b(soja|tofu|shoyu|misso)\b/, safe: /\boleo de soja\b/ },
];

/** "não tenho alergia", "nenhuma" — a frase nega, não cita. */
const DENIAL = /\b(nao (tenho|possuo|sou|ha|apresento)|nenhum[a]?|sem (alergias?|intolerancias?|restric\w+))\b/;
const LEAD = /(?:nao gosto de|nao como|evito|alergia (?:a|ao|de)|alergic[ao] (?:a|ao)|intolerancia (?:a|ao)|intolerante (?:a|ao))\s+(.+)/;
const NOT_A_FOOD = new Set(["nada", "tudo", "sim", "nao", "quase nada", "alguns alimentos", "alimento", "alimentos"]);
/** Problema com o leite em si (não só com a lactose): produto "sem lactose" também conta. */
const MILK_PROTEIN = /\b(aplv|proteina do leite|caseina|alergi\w* (a|ao|de)? ?leite)\b/;

export function buildFoodAlerts(allergies: string | null | undefined): (food: string) => string | null {
  const clauses = String(allergies ?? "")
    .split(/[.,;\n/()+!?]|\bmas\b/i)
    .map(normFood)
    .filter((c) => c && !DENIAL.test(c));

  const groups = GROUPS.filter((g) => clauses.some((c) => g.cites.test(c)));
  const milkProtein = clauses.some((c) => MILK_PROTEIN.test(c));

  // Alimentos citados pelo nome ("não gosto de batata doce", "abacaxi").
  const named = new Set<string>();
  for (const c of clauses) {
    const tail = c.match(LEAD)?.[1] ?? (c.split(" ").length <= 3 ? c : null);
    if (!tail) continue;
    for (const part of tail.split(/ (?:e|ou|nem) /)) {
      const phrase = part.replace(/^(?:o|a|os|as|de) /, "").trim();
      if (phrase.length < 4 || NOT_A_FOOD.has(phrase) || phrase.split(" ").length > 3) continue;
      if (GROUPS.some((g) => g.cites.test(phrase))) continue;
      named.add(phrase);
    }
  }

  if (!groups.length && !named.size) return () => null;

  return (food: string) => {
    const name = normFood(food);
    if (!name) return null;
    for (const g of groups) {
      if (!g.foods.test(name) || g.safe?.test(name)) continue;
      if (g.label === "lactose/leite" && !milkProtein && /\b(sem|zero) lactose\b/.test(name)) continue;
      return g.label;
    }
    const padded = ` ${name} `;
    for (const phrase of named) {
      if (padded.includes(` ${phrase} `) || padded.includes(` ${phrase}s `)) return phrase;
    }
    return null;
  };
}
