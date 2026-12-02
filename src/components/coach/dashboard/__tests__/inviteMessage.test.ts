import { describe, expect, it } from "vitest";
import { buildCoachInviteLink, buildInviteLink, buildInviteMessage, normalizeWhatsapp } from "@/lib/inviteMessage";

const INSTALL = ["Android (Chrome)", "Instalar app", "iPhone (Safari)", "Adicionar à Tela de Início"];

describe("links de convite", () => {
  it("aluno/parceria: abre o cadastro com o código", () => {
    expect(buildInviteLink("https://app.eliteprimehub.com.br/", "ELT-7K4P92")).toBe("https://app.eliteprimehub.com.br/anamnesis?codigo=ELT-7K4P92");
  });
  it("coach: abre o cadastro de coach com o token", () => {
    expect(buildCoachInviteLink("https://x.com", "abc")).toBe("https://x.com/register?invite=abc");
  });
});

describe("mensagem de aluno", () => {
  const m = buildInviteMessage({ kind: "student", studentName: "Maria Silva", coachName: "Rennan", link: "L", code: "ELT-1" });
  it("primeiro nome, coach, link e código", () => {
    expect(m).toMatch(/^Oi, Maria! Seu acesso ao acompanhamento com Rennan está pronto\./);
    expect(m).toContain("1️⃣ Abra: L (o código ELT-1 já vem preenchido)");
  });
  it("orienta a anamnese: detalhes, continuar depois e fotos depois", () => {
    expect(m).toContain("Capriche nos detalhes");
    expect(m).toContain("Pode parar e continuar depois");
    expect(m).toContain("mande as fotos depois pelo app");
  });
  it("ensina a instalar no Android e no iPhone", () => {
    for (const t of INSTALL) expect(m).toContain(t);
  });
  it("sem nome não inventa e sem kind é aluno", () => {
    expect(buildInviteMessage({ link: "L", code: "C" })).toMatch(/^Oi! Seu acesso ao acompanhamento está pronto/);
  });
});

describe("outros tipos", () => {
  it("indicação cita a parceira (primeiro nome)", () => {
    const m = buildInviteMessage({ kind: "referral", partnerName: "Júlia Costa", link: "L", code: "C" });
    expect(m).toContain("💛 Você veio por indicação da Júlia.");
    expect(m).toContain("Capriche nos detalhes");
  });
  it("parceria explica o card Parcerias e mantém anamnese + instalação", () => {
    const m = buildInviteMessage({ kind: "partner", studentName: "Bia", coachName: "Rennan", link: "L", code: "C" });
    expect(m).toMatch(/^Oi, Bia! Seu convite de parceria com Rennan está pronto\./);
    expect(m).toContain("*Parcerias*");
    expect(m).toContain("Pode parar e continuar depois");
    for (const t of INSTALL) expect(m).toContain(t);
  });
  it("coach: login, validade, primeiro passo e instalação; sem anamnese", () => {
    const m = buildInviteMessage({ kind: "coach", studentName: "Paulo", link: "L", email: "p@x.com", expiresInDays: 1 });
    expect(m).toContain("o login é o e-mail p@x.com");
    expect(m).toContain("vale por 1 dia e só pode ser usado uma vez");
    expect(m).toContain('toque em "Convidar"');
    expect(m).not.toContain("Anamnese");
    for (const t of INSTALL) expect(m).toContain(t);
  });
});

describe("WhatsApp", () => {
  it("adiciona 55 a número brasileiro; vazio continua vazio", () => {
    expect(normalizeWhatsapp("(11) 91234-5678")).toBe("5511912345678");
    expect(normalizeWhatsapp("+55 11 91234-5678")).toBe("5511912345678");
    expect(normalizeWhatsapp("")).toBe("");
  });
});
