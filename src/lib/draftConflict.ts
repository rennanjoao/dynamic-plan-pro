/**
 * Proteção do rascunho quando o mesmo protocolo está aberto em dois lugares.
 * A versão (`revision`) só muda ao publicar; o rascunho é reconhecido pelo
 * horário da última gravação (`protocol_drafts.updated_at`).
 */
export interface DraftVersion {
  revision: number | null;
  draftStamp: string | null;
}

/** True quando o servidor tem algo que este aparelho ainda não viu. */
export function changedElsewhere(known: DraftVersion, server: DraftVersion): boolean {
  if (server.revision != null && known.revision != null && server.revision !== known.revision) return true;
  // Rascunho apagado lá (server null) não conta: não há o que sobrescrever.
  return server.draftStamp != null && server.draftStamp !== known.draftStamp;
}

/* eslint-disable @typescript-eslint/no-explicit-any */
export async function readDraftVersion(client: any, protocolId: string): Promise<DraftVersion> {
  const [protocol, draft] = await Promise.all([
    client.from("protocols").select("revision").eq("id", protocolId).maybeSingle(),
    client.from("protocol_drafts").select("updated_at").eq("protocol_id", protocolId).maybeSingle(),
  ]);
  if (protocol.error) throw protocol.error;
  if (draft.error) throw draft.error;
  return {
    revision: protocol.data?.revision ?? null,
    draftStamp: draft.data?.updated_at ?? null,
  };
}
