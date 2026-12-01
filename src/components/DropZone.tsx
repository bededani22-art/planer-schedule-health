import { useRef, useState } from "react";

export interface LoadedFile {
  name: string;
  bytes: ArrayBuffer;
}

interface Props {
  label: string;
  title: string;
  hint: string;
  required?: boolean;
  file: LoadedFile | null;
  error?: string | null;
  onFile: (f: LoadedFile | null) => void;
}

export function DropZone({ label, title, hint, required, file, error, onFile }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const read = async (f: File | undefined) => {
    if (!f) return;
    onFile({ name: f.name, bytes: await f.arrayBuffer() });
  };

  return (
    <div
      className={`drop ${required ? "required" : ""} ${over ? "over" : ""} ${file ? "loaded" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        read(e.dataTransfer.files[0]);
      }}
    >
      <span className={`tag mono-label ${required ? "" : "optional"}`}>{label}</span>
      {file ? (
        <>
          <p className="file">{file.name}</p>
          <p className="hint">{(file.bytes.byteLength / 1024).toFixed(0)} KB loaded</p>
        </>
      ) : (
        <>
          <p className="title">{title}</p>
          <p className="hint">{hint}</p>
        </>
      )}
      {error && <p className="error">{error}</p>}
      <div className="actions">
        <button className="btn" onClick={() => input.current?.click()}>
          {file ? "Replace" : "Choose file"}
        </button>
        {file && (
          <button className="btn ghost" onClick={() => onFile(null)}>
            Remove
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept=".xer"
        hidden
        onChange={(e) => {
          read(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}
