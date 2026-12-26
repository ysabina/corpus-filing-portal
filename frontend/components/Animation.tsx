"use client";

// Small looping SVG scenes that make each concept visual and memorable.
const T = "var(--accent)", T2 = "var(--accent-2)", INK = "var(--ink)", AMB = "var(--amber)", RED = "var(--bad)", GRN = "var(--good)";

function Label({ x, y, children, anchor = "middle", size = 9, color = INK }: { x: number; y: number; children: React.ReactNode; anchor?: "start" | "middle" | "end"; size?: number; color?: string }) {
  return <text x={x} y={y} fontSize={size} textAnchor={anchor} fill={color} fontFamily="Inter, system-ui">{children}</text>;
}

const scenes: Record<string, () => React.ReactElement> = {
  discount: () => (
    <g>
      {[0, 1, 2, 3, 4].map((t) => {
        const h = 80 / Math.pow(1.25, t);
        return (
          <g key={t}>
            <rect x={22 + t * 44} y={110 - h} width={26} height={h} rx={3} fill={t === 0 ? T : T2} className={t ? "anim-grow" : ""} style={{ animationDelay: `${t * 0.2}s` }} />
            <Label x={35 + t * 44} y={124}>{t === 0 ? "today" : `year ${t}`}</Label>
          </g>
        );
      })}
      <Label x={120} y={16} size={10}>The same $100, viewed from today</Label>
      <path d="M200 40 C 150 20, 90 20, 40 32" stroke={AMB} strokeWidth={2} fill="none" markerEnd="url(#arr)" className="anim-draw" />
    </g>
  ),
  margin: () => (
    <g>
      <rect x={40} y={20} width={60} height={100} rx={4} fill={T2} />
      <rect x={40} y={60} width={60} height={60} rx={4} fill={AMB} className="anim-fade-seq" />
      <Label x={70} y={14}>Revenue</Label><Label x={70} y={95} color="#fff">Cost</Label><Label x={70} y={42}>Gross profit</Label>
      <rect x={140} y={20} width={60} height={100} rx={4} fill={T2} />
      <rect x={140} y={92} width={60} height={28} rx={4} fill={AMB} className="anim-fade-seq" style={{ animationDelay: ".5s" }} />
      <Label x={170} y={14}>Pricing power</Label><Label x={170} y={60}>wide margin</Label>
    </g>
  ),
  "cash-bridge": () => (
    <g>
      {[["Net income", 50, 50, T2], ["+ D&A", 30, 20, T2], ["- WC", 20, -12, AMB], ["CFO", 68, 0, T], ["- Capex", 28, -28, AMB], ["FCF", 40, 0, GRN]].map(([l, h, d, c], i) => {
        const y = i === 3 ? 110 - 68 : i === 5 ? 110 - 40 : 110 - (i === 0 ? 50 : i === 1 ? 80 : i === 2 ? 80 : 68);
        return (
          <g key={i}>
            <rect x={10 + i * 38} y={y} width={28} height={Math.abs(Number(d)) || Number(h)} rx={2} fill={String(c)} className="anim-rise" style={{ animationDelay: `${i * 0.25}s` }} />
            <Label x={24 + i * 38} y={124} size={8}>{String(l)}</Label>
          </g>
        );
      })}
    </g>
  ),
  cycle: () => (
    <g>
      <circle cx={120} cy={70} r={46} fill="none" stroke={T2} strokeWidth={10} />
      <path id="loop" d="M120 24 A46 46 0 1 1 119.9 24" fill="none" />
      {[["Cash", 120, 14], ["Inventory", 190, 74], ["Receivable", 120, 132], ["Sale", 50, 74]].map(([l, x, y]) => <Label key={String(l)} x={Number(x)} y={Number(y)}>{String(l)}</Label>)}
      <circle r={7} fill={AMB} className="anim-orbit" style={{ offsetPath: "path('M120 24 A46 46 0 1 1 119.9 24')" }} />
      <Label x={120} y={74} size={10}>days away</Label>
    </g>
  ),
  dupont: () => (
    <g>
      {[[60, 70, 30, "Margin"], [120, 70, 24, "Turnover"], [176, 70, 30, "Leverage"]].map(([x, y, r, l], i) => (
        <g key={i}>
          <g className={i % 2 ? "anim-spin-rev" : "anim-spin"}>
            <circle cx={Number(x)} cy={Number(y)} r={Number(r)} fill="none" stroke={i === 2 ? AMB : T} strokeWidth={8} strokeDasharray="6 4" />
          </g>
          <Label x={Number(x)} y={Number(y) + 3}>{String(l)}</Label>
        </g>
      ))}
      <Label x={120} y={128} size={10}>ROE = margin x turnover x leverage</Label>
    </g>
  ),
  accrual: () => (
    <g>
      <g className="anim-tilt">
        <line x1={50} y1={40} x2={190} y2={40} stroke={INK} strokeWidth={3} />
        <rect x={30} y={44} width={40} height={24} rx={3} fill={AMB} /><Label x={50} y={60} color="#fff">Profit</Label>
        <rect x={170} y={44} width={40} height={24} rx={3} fill={T} /><Label x={190} y={60} color="#fff">Cash</Label>
      </g>
      <polygon points="120,40 108,110 132,110" fill={T2} />
      <Label x={120} y={128} size={10}>the gap is accruals</Label>
    </g>
  ),
  leverage: () => (
    <g>
      <rect x={30} y={30} width={50} height={80} rx={3} fill={T2} /><Label x={55} y={74}>Assets</Label>
      <rect x={110} y={30} width={50} height={50} rx={3} fill={AMB} className="anim-fade-seq" /><Label x={135} y={58}>Debt</Label>
      <rect x={110} y={82} width={50} height={28} rx={3} fill={T} /><Label x={135} y={100} color="#fff">Equity</Label>
      <path d="M170 96 L 205 96" stroke={INK} strokeWidth={2} /><Label x={208} y={92} anchor="start" size={8}>small base,</Label><Label x={208} y={102} anchor="start" size={8}>big swings</Label>
    </g>
  ),
  wacc: () => (
    <g>
      <circle cx={80} cy={70} r={44} fill={T} />
      <path d="M80 70 L80 26 A44 44 0 0 1 120 88 Z" fill={AMB} className="anim-fade-seq" />
      <Label x={70} y={78} color="#fff">equity</Label><Label x={100} y={52}>debt</Label>
      <path d="M135 70 L165 70" stroke={INK} strokeWidth={2} />
      <rect x={168} y={52} width={56} height={36} rx={18} fill={T2} /><Label x={196} y={74} size={10}>WACC</Label>
    </g>
  ),
  dcf: () => (
    <g>
      {[0, 1, 2, 3, 4].map((t) => <rect key={t} x={14 + t * 30} y={110 - 30 - t * 4} width={20} height={30 + t * 4} rx={2} fill={T2} className="anim-shrink" style={{ animationDelay: `${t * 0.15}s` }} />)}
      <rect x={170} y={20} width={50} height={90} rx={3} fill={T} className="anim-shrink" style={{ animationDelay: ".8s" }} />
      <Label x={80} y={124}>explicit years</Label><Label x={195} y={124}>terminal</Label>
      <Label x={120} y={14} size={10}>discount everything to today</Label>
    </g>
  ),
  capacity: () => (
    <g>
      <rect x={20} y={20} width={8} height={100} fill={RED} /><Label x={24} y={14}>leverage cap</Label>
      <rect x={212} y={40} width={8} height={80} fill={RED} /><Label x={216} y={34}>coverage cap</Label>
      <rect x={40} y={70} width={60} height={50} rx={3} fill={T} className="anim-rise" />
      <line x1={30} y1={50} x2={210} y2={50} stroke={AMB} strokeWidth={2} strokeDasharray="5 4" /><Label x={120} y={46}>binding limit</Label>
      <Label x={70} y={100} color="#fff">debt</Label>
    </g>
  ),
  forecast: () => (
    <g>
      <polyline points="20,100 50,90 80,84 110,72" fill="none" stroke={INK} strokeWidth={2.5} />
      <path d="M110 72 L220 30 L220 90 Z" fill={T2} opacity={0.5} />
      <polyline points="110,72 150,62 185,52 220,44" fill="none" stroke={T} strokeWidth={2.5} strokeDasharray="5 4" className="anim-draw" />
      <line x1={110} y1={20} x2={110} y2={115} stroke={AMB} strokeWidth={2} /><Label x={110} y={128}>cutoff: no peeking</Label>
    </g>
  ),
  lbo: () => (
    <g>
      {[0, 1, 2, 3, 4].map((t) => (
        <g key={t}>
          <rect x={20 + t * 42} y={110 - 80} width={28} height={80 - t * 14} rx={2} fill={AMB} className="anim-fade-seq" style={{ animationDelay: `${t * 0.2}s` }} />
          <rect x={20 + t * 42} y={110 - t * 14} width={28} height={t * 14} rx={2} fill={T} />
          <Label x={34 + t * 42} y={124}>Y{t}</Label>
        </g>
      ))}
      <Label x={120} y={16} size={10}>debt (amber) repaid, equity (teal) grows</Label>
    </g>
  ),
  waterfall: () => (
    <g>
      <rect x={20} y={14} width={200} height={18} rx={3} fill={T} /><Label x={120} y={27} color="#fff">Revenue</Label>
      <rect x={20} y={46} width={200} height={18} rx={3} fill={T2} /><Label x={120} y={59}>Operating costs, then CFADS</Label>
      <rect x={20} y={78} width={130} height={18} rx={3} fill={AMB} /><Label x={85} y={91}>Debt service</Label>
      <rect x={156} y={78} width={64} height={18} rx={3} fill={GRN} /><Label x={188} y={91} color="#fff">Equity</Label>
      {[60, 120, 180].map((x, i) => <circle key={x} cx={x} cy={36} r={3} fill={T} className="anim-drop" style={{ animationDelay: `${i * 0.5}s` }} />)}
      <Label x={120} y={118}>cash falls through in strict order</Label>
    </g>
  ),
  tree: () => (
    <g>
      {[["M30 70 L110 38", 0], ["M30 70 L110 102", 0.1], ["M110 38 L200 18", 0.6], ["M110 38 L200 70", 0.7], ["M110 102 L200 70", 0.8], ["M110 102 L200 122", 0.9]].map(([d, del]) => (
        <path key={String(d)} d={String(d)} stroke={T} strokeWidth={2} fill="none" className="anim-branch" style={{ animationDelay: `${del}s` }} />
      ))}
      {[[30, 70, T], [110, 38, T], [110, 102, T], [200, 18, GRN], [200, 70, AMB], [200, 122, RED]].map(([x, y, c], i) => (
        <circle key={i} cx={Number(x)} cy={Number(y)} r={7} fill={String(c)} className="anim-pop" style={{ animationDelay: `${i * 0.2}s` }} />
      ))}
      <Label x={30} y={92}>today</Label><Label x={200} y={10} size={8}>exercise</Label><Label x={200} y={138} size={8}>walk away</Label>
    </g>
  ),
};

export default function Animation({ name }: { name: string }) {
  const Scene = scenes[name] ?? scenes.discount;
  return (
    <svg viewBox="0 0 240 140" className="h-40 w-full" role="img" aria-label={`${name} animation`}>
      <defs>
        <marker id="arr" markerWidth="8" markerHeight="8" refX="6" refY="4" orient="auto"><path d="M0,0 L8,4 L0,8 Z" fill={AMB} /></marker>
      </defs>
      <Scene />
    </svg>
  );
}
