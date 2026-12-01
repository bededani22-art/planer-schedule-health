/**
 * Primavera P6 .xer reader.
 *
 * An XER file is tab-separated text:
 *   ERMHDR  <version> <export date> ...
 *   %T      TABLE_NAME
 *   %F      field1  field2 ...
 *   %R      value1  value2 ...
 *   %E      end of file
 */

export type XerRow = Record<string, string>;

export interface XerFile {
  header: string[];
  tables: Record<string, XerRow[]>;
}

/** Encodings offered in the UI. "auto" tries UTF-8, then Windows-1252. */
export const ENCODINGS = [
  { value: "auto", label: "Auto" },
  { value: "utf-8", label: "UTF-8" },
  { value: "windows-1252", label: "Western (1252)" },
  { value: "gbk", label: "Chinese (GBK)" },
  { value: "windows-1256", label: "Arabic (1256)" },
] as const;

export function decodeXer(bytes: ArrayBuffer | Uint8Array, encoding = "auto"): string {
  if (encoding !== "auto") return new TextDecoder(encoding).decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export function parseXer(text: string): XerFile {
  const tables: Record<string, XerRow[]> = {};
  let header: string[] = [];
  let name: string | null = null;
  let fields: string[] = [];

  for (const line of text.split(/\r?\n/)) {
    if (!line) continue;
    const parts = line.split("\t");
    const tag = parts[0];
    if (tag === "ERMHDR") {
      header = parts.slice(1);
    } else if (tag === "%T") {
      name = (parts[1] ?? "").trim() || null;
      if (name) tables[name] = [];
      fields = [];
    } else if (tag === "%F") {
      fields = parts.slice(1).map((f) => f.trim());
    } else if (tag === "%R" && name) {
      const row: XerRow = {};
      fields.forEach((f, i) => (row[f] = parts[i + 1] ?? ""));
      tables[name].push(row);
    } else if (tag === "%E") {
      break;
    }
  }
  if (!tables.PROJECT) {
    throw new Error("No PROJECT table found. Is this a Primavera P6 XER export?");
  }
  return { header, tables };
}

export const table = (xer: XerFile, name: string): XerRow[] => xer.tables[name] ?? [];
