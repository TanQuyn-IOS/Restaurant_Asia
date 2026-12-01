// Tiện ích gắn / tách dấu bàn gọi món trong `ghi_chu_mon`
// Định dạng lưu trữ nội bộ khớp Web: "[BAN:D-302]" hoặc "[BAN:D-302] Ít hành"

const TABLE_ORIGIN_RE = /^\[BAN:([A-Za-z0-9_-]+)\]\s*/;
const MAX_NOTE_LENGTH = 255;

export interface ParsedTableOriginNote {
  originTableId: string | null;
  cleanNote: string | null;
}

export function parseTableOriginNote(note: string | null | undefined): ParsedTableOriginNote {
  if (!note) return { originTableId: null, cleanNote: null };
  const trimmed = note.trim();
  if (!trimmed) return { originTableId: null, cleanNote: null };

  const match = trimmed.match(TABLE_ORIGIN_RE);
  if (!match) {
    return { originTableId: null, cleanNote: trimmed };
  }

  const originTableId = match[1];
  const rest = trimmed.slice(match[0].length).trim();
  return {
    originTableId,
    cleanNote: rest.length > 0 ? rest : null,
  };
}

export function stripTableOriginTag(note: string | null | undefined): string | null {
  return parseTableOriginNote(note).cleanNote;
}

export function attachTableOriginTag(
  note: string | null | undefined,
  maBan: string,
  preserveExisting = false,
): string {
  const parsed = parseTableOriginNote(note);
  const targetOrigin = preserveExisting && parsed.originTableId ? parsed.originTableId : maBan;
  const prefix = `[BAN:${targetOrigin}]`;
  const combined = parsed.cleanNote ? `${prefix} ${parsed.cleanNote}` : prefix;
  return combined.slice(0, MAX_NOTE_LENGTH);
}
