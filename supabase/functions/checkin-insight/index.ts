import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { skipAiForPausedStudent } from "../_shared/studentPause.ts";
import { buildCorsHeaders } from "../_shared/cors.ts";
import { groqChat, groqErrorMessage } from "../_shared/groq.ts";
import { redactForAI } from "../_shared/aiPrivacy.ts";
import { POINT_FIELDS, sanitizePoints } from "../_shared/checkinPoints.ts";

serve(async (req) => {
  const corsHeaders = buildCorsHeaders(req.headers.get("origin"));
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const GROQ_API_KEY = Deno.env.get("GROQ_API_KEY_EVAL");
    if (!GROQ_API_KEY) throw new Error("GROQ_API_KEY_EVAL is not configured");

    const authHeader = req.headers.get("Authorization");
    const userClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader || "" } },
    });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) throw new Error("Não autenticado");

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const { checkInId } = await req.json();
    if (!checkInId) throw new Error("checkInId é obrigatório");

    const { data: current, error: curErr } = await adminClient
      .from("check_ins")
      .select("id, student_id, current_metrics, payload, submitted_at, updated_at")
      .eq("id", checkInId)
      .maybeSingle();
    if (curErr) throw curErr;
    if (!current) throw new Error("Check-in não encontrado");

    const [{ data: isAdmin }, { data: isCoachRole }] = await Promise.all([
      adminClient.rpc("has_role", { _user_id: user.id, _role: "admin" }),
      adminClient.rpc("has_role", { _user_id: user.id, _role: "coach" }),
    ]);
    let allowed = user.id === current.student_id || !!isAdmin;
    if (!allowed && isCoachRole) {
      const { data: link } = await adminClient
        .from("coach_students")
        .select("coach_id")
        .eq("student_id", current.student_id)
        .eq("coach_id", user.id)
        .maybeSingle();
      allowed = !!link;
    }
    if (!allowed) throw new Error("Acesso negado");

    // Aluno pausado pelo coach: a IA não analisa o check-in que ele mesmo enviou.
    if (await skipAiForPausedStudent(adminClient, current.student_id, user.id)) {
      return new Response(JSON.stringify({ ok: true, skipped: "aluno_pausado" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: existing } = await adminClient
      .from("checkin_ai_insights")
      .select("generated_at, summary")
      .eq("check_in_id", checkInId)
      .maybeSingle();
    const checkinChangedAt = current.updated_at ?? current.submitted_at;
    // Resumo antigo, sem os "pontos" do topo da tela, é refeito quando pedirem de novo.
    const temPontos = Array.isArray((existing?.summary as { pontos?: unknown } | null)?.pontos);
    if (existing && temPontos && new Date(existing.generated_at) >= new Date(checkinChangedAt)) {
      return new Response(JSON.stringify({ ok: true, skipped: "already_up_to_date" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const [{ data: previous }, { data: anam }, { data: workouts }] = await Promise.all([
      adminClient
        .from("check_ins")
        .select("current_metrics, payload, submitted_at")
        .eq("student_id", current.student_id)
        .neq("id", checkInId)
        .order("submitted_at", { ascending: false })
        .limit(3),
      adminClient
        .from("anamnesis")
        .select("baseline_metrics, payload, ai_summary")
        .eq("student_id", current.student_id)
        .maybeSingle(),
      adminClient
        .from("workout_progress")
        .select("completed, completed_at")
        .eq("user_id", current.student_id)
        .gte("completed_at", new Date(Date.now() - 14 * 24 * 60 * 60 * 1000).toISOString()),
    ]);

    const workoutAdherence = {
      completedLast14d: (workouts ?? []).filter((w) => w.completed).length,
      totalLast14d: (workouts ?? []).length,
    };

    const SYSTEM_PROMPT = `Você analisa a evolução de um aluno de fitness/nutrição para o coach dele.
Responda SOMENTE com um JSON válido, sem markdown, sem texto fora do JSON, exatamente neste formato:
{"changes": ["..."], "hypotheses": ["..."], "alerts": ["..."], "pontos": [{"area": "saude|treino|dieta|rotina", "campo": "...", "titulo": "...", "trecho": "..."}]}
- "changes": até 5 mudanças objetivas entre o check-in atual e os anteriores (peso, medidas, sono, humor, aderência etc.).
- "hypotheses": até 3 hipóteses técnicas plausíveis para essas mudanças.
- "alerts": até 3 pontos que merecem atenção do coach (fadiga, baixa aderência, piora clínica). Array vazio se não houver nada relevante.
- "pontos": até 6 dificuldades, queixas ou pedidos que o aluno ESCREVEU no check-in ATUAL, para o coach bater o olho e saber onde agir.
  "campo" é exatamente um destes: ${POINT_FIELDS.join(", ")}.
  "trecho" é uma cópia literal, curta, do que o aluno escreveu nesse campo (não reescreva, não corrija).
  "titulo" tem no máximo 8 palavras e é específico (ex.: "Dificuldade de seguir o jantar", "Desconforto lombar no stiff").
  Um assunto por ponto. Array vazio se não houver texto relevante.
Nunca invente dado que não esteja no contexto. Seja objetivo, técnico, em português.`;

    const userContent = JSON.stringify({
      checkInAtual: { metrics: current.current_metrics, payload: redactForAI(current.payload), data: current.submitted_at },
      checkInsAnteriores: (previous ?? []).map((c) => ({ ...c, payload: redactForAI(c.payload) })),
      anamneseResumo: anam?.ai_summary ?? null,
      anamneseBaseline: anam?.baseline_metrics ?? null,
      aderenciaTreino14d: workoutAdherence,
    });

    const aiRes = await groqChat({
      apiKey: GROQ_API_KEY,
      label: "checkin-insight",
      body: {
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userContent },
        ],
        stream: false,
        temperature: 0.3,
        reasoning_effort: "none",
      },
    }).then((r) => r.response);
    if (!aiRes.ok) {
      const t = await aiRes.text().catch(() => "");
      console.error("[checkin-insight] Groq", aiRes.status, t);
      throw new Error(groqErrorMessage(aiRes.status, t));
    }
    const aiJson = await aiRes.json();
    const raw = aiJson.choices?.[0]?.message?.content ?? "{}";
    let parsed: { changes?: string[]; hypotheses?: string[]; alerts?: string[]; pontos?: unknown };
    try {
      parsed = JSON.parse(raw.replace(/```json|```/g, "").trim());
    } catch {
      console.error("[checkin-insight] resposta não-JSON do modelo:", raw);
      parsed = { changes: [], hypotheses: [], alerts: [] };
    }

    const { error: upsertErr } = await adminClient
      .from("checkin_ai_insights")
      .upsert(
        {
          check_in_id: checkInId,
          summary: {
            changes: parsed.changes ?? [],
            hypotheses: parsed.hypotheses ?? [],
            alerts: parsed.alerts ?? [],
            // Sem "pontos" (resposta ilegível) o próximo pedido tenta de novo.
            ...(Array.isArray(parsed.pontos) ? { pontos: sanitizePoints(parsed.pontos, current.payload) } : {}),
          },
          generated_at: new Date().toISOString(),
        },
        { onConflict: "check_in_id" }
      );
    if (upsertErr) throw upsertErr;

    return new Response(JSON.stringify({ ok: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[checkin-insight]", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Erro desconhecido" }), {
      status: 500,
      headers: { ...buildCorsHeaders(req.headers.get("origin")), "Content-Type": "application/json" },
    });
  }
});
