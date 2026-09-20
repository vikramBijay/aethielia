export default function Footer() {
  return (
    <footer style={{ fontFamily: "var(--font-space-mono), monospace" }}>
      <div>
        <div><b>AETHELIA</b> — v0.2</div>
        <div style={{ marginTop: "4px", opacity: 0.7 }}>drawn in blue ink · built in code</div>
      </div>
      <div className="right">
        <div className="badge">
          <span className="badge-mark">A</span>
          <span>ORIGINAL WORKS · 2026</span>
        </div>
      </div>
    </footer>
  );
}
