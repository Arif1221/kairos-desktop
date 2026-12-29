import qrcode from "qrcode-generator";

/** The code with round dots and soft corner eyes. Its spare information (level Q) covers for the picture in the middle. */
export function Code({ text }: { text: string }) {
  const q = qrcode(0, "Q");
  q.addData(text);
  q.make();
  const n = q.getModuleCount();
  const eyes = [[0, 0], [n - 7, 0], [0, n - 7]];
  const inEye = (x: number, y: number) => eyes.some(([a, b]) => x >= a && x < a + 7 && y >= b && y < b + 7);
  let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!inEye(x, y) && q.isDark(y, x)) d += `M${x - 0.02} ${y + 0.5}a.52.52 0 1 1 1.04 0a.52.52 0 1 1-1.04 0`;
  return (
    <div className="qr-card">
      <svg viewBox={`0 0 ${n} ${n}`} role="img" aria-label="Code to scan with a phone" fill="#111114">
        <path d={d} />
        {eyes.map(([x, y]) => <g key={`${x} ${y}`}><rect x={x + 0.5} y={y + 0.5} width="6" height="6" rx="1.8" fill="none" stroke="#111114" /><rect x={x + 2} y={y + 2} width="3" height="3" rx="1" /></g>)}
      </svg>
      <img src="/icon.webp" alt="" />
    </div>
  );
}
