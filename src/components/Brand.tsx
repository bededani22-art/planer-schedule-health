/** Plaነer medallion, header and footer: shared look across the Plaነer toolkit. */

export function Medallion({ size = 34 }: { size?: number }) {
  const angles = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label="Plaነer medallion">
      <circle cx="50" cy="50" r="48" fill="var(--panel)" stroke="var(--ink)" strokeWidth="2" />
      {angles.map((a, i) => (
        <polygon key={a} points="50,6 58,22 50,32 42,22" fill={i % 2 ? "var(--mustard)" : "var(--maroon)"} transform={`rotate(${a} 50 50)`} />
      ))}
      <circle cx="50" cy="50" r="26" fill="var(--panel)" stroke="var(--ink)" strokeWidth="1.5" />
      {angles.map((a) => (
        <line key={a} x1="50" y1="26" x2="50" y2="34" stroke="var(--ink)" strokeWidth="1.2" transform={`rotate(${a} 50 50)`} />
      ))}
      <circle cx="50" cy="50" r="6" fill="var(--mustard)" stroke="var(--ink)" strokeWidth="1.5" />
      <circle cx="50" cy="50" r="2.4" fill="var(--maroon)" />
    </svg>
  );
}

export function Header() {
  return (
    <header className="header">
      <div className="header-inner">
        <div>
          <p className="mono-label maroon" style={{ margin: 0 }}>Planning Engineer Toolkit</p>
          <h1>Schedule Health Check</h1>
        </div>
        <div className="brand">
          <Medallion />
          <div>
            <p className="brand-name">Plaነer</p>
            <p className="mono-label brand-sub">B-ዕድ</p>
          </div>
        </div>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <p className="tag">all tools are organized by Plaነer</p>
        <p className="mono-label copy">© 2026 · All rights reserved by B-ዕድ</p>
      </div>
    </footer>
  );
}

export function Zigzag() {
  return (
    <svg className="zigzag" viewBox="0 0 280 10" preserveAspectRatio="none" aria-hidden="true">
      <polyline
        points={Array.from({ length: 29 }, (_, i) => `${i * 10},${i % 2 ? 9 : 1}`).join(" ")}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    </svg>
  );
}
