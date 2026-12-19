import { useId, type ReactNode } from "react";

/* ------------------------------------------------------------------ */
/*  Guide scenes                                                       */
/*                                                                     */
/*  A small drawing of each page, so a guide opens on the thing it is  */
/*  about. They are SVG on one 320x200 grid so a scene is as sharp on  */
/*  a hero as on a card, and every colour is a theme token, so they    */
/*  follow light and dark with the rest of the app. Purely decorative: */
/*  the guide's words carry everything a scene shows.                  */
/*                                                                     */
/*  The palette is the brand kit's: void, ink and greys, with Signal   */
/*  amber as the only colour, kept for what needs attention and the    */
/*  satellite. Each scene floats above the planet's limb from panel 08 */
/*  under its own patch of stars, so never add a colour per guide.     */
/* ------------------------------------------------------------------ */

const color = (token: string, alpha = 1) => `rgb(var(--${token}) / ${alpha})`;

/** Ink is the scenes' emphasis. Signal is the one colour, and it means "look here". */
const INK = "ink";
const SIGNAL = "orbit-amber";

/* ── Drawing parts ────────────────────────────────────────────────── */

function Panel({ x, y, w, h, r = 8, fill = "surface-raised" }: { x: number; y: number; w: number; h: number; r?: number; fill?: string }) {
  return <rect x={x} y={y} width={w} height={h} rx={r} fill={color(fill, 0.8)} stroke={color("line", 0.12)} strokeWidth={0.75} />;
}

function Bar({ x, y, w, h = 4, tone = "ink-faint", alpha = 0.55 }: { x: number; y: number; w: number; h?: number; tone?: string; alpha?: number }) {
  return <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={color(tone, alpha)} />;
}

function Label({ x, y, children, size = 8, tone = "ink", weight = 400, anchor = "start" }: { x: number; y: number; children: ReactNode; size?: number; tone?: string; weight?: number; anchor?: "start" | "middle" | "end" }) {
  return (
    <text x={x} y={y} fontSize={size} fontWeight={weight} textAnchor={anchor} fill={color(tone)} style={{ letterSpacing: "-0.01em" }}>
      {children}
    </text>
  );
}

function Chip({ x, y, w, label, tone }: { x: number; y: number; w: number; label: string; tone: string }) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={13} rx={6.5} fill={color(tone, 0.14)} />
      <Label x={x + w / 2} y={y + 9.2} size={6.5} tone={tone} anchor="middle">{label}</Label>
    </g>
  );
}

function Person({ cx, cy, r = 9, halo, tone = "surface-highest" }: { cx: number; cy: number; r?: number; halo?: string; tone?: string }) {
  return (
    <g>
      {halo && <circle cx={cx} cy={cy} r={r + 2.5} fill="none" stroke={color(halo)} strokeWidth={1.25} />}
      <circle cx={cx} cy={cy} r={r} fill={color(tone)} />
      <circle cx={cx} cy={cy - r * 0.22} r={r * 0.34} fill={color("ink-muted", 0.8)} />
      <path d={`M ${cx - r * 0.58} ${cy + r * 0.62} a ${r * 0.58} ${r * 0.46} 0 0 1 ${r * 1.16} 0`} fill={color("ink-muted", 0.8)} />
    </g>
  );
}

function Tick({ cx, cy, tone = "ink", on = true }: { cx: number; cy: number; tone?: string; on?: boolean }) {
  return (
    <g>
      <circle cx={cx} cy={cy} r={5.5} fill={on ? color(tone, 0.18) : "none"} stroke={on ? "none" : color("line", 0.22)} strokeWidth={0.9} />
      {on && <path d={`M ${cx - 2.4} ${cy} l 1.7 1.8 l 3.2 -3.6`} fill="none" stroke={color(tone)} strokeWidth={1.25} strokeLinecap="round" strokeLinejoin="round" />}
    </g>
  );
}

/* ── Scenes ───────────────────────────────────────────────────────── */

function FirstDay({ a }: { a: string }) {
  const rows = ["Add your photo", "Write your bio", "Choose your theme", "Set your alerts"];
  return (
    <g>
      <Panel x={70} y={28} w={180} h={144} r={12} />
      <Label x={86} y={50} size={10} weight={500}>Your first day</Label>
      <circle cx={226} cy={46} r={10} fill="none" stroke={color("line", 0.12)} strokeWidth={3} />
      <circle cx={226} cy={46} r={10} fill="none" stroke={color(a)} strokeWidth={3} strokeLinecap="round" strokeDasharray="31 63" transform="rotate(-90 226 46)" />
      {rows.map((row, i) => (
        <g key={row}>
          <Tick cx={92} cy={76 + i * 25} on={i < 2} tone={a} />
          <Label x={106} y={79 + i * 25} size={8.5} tone={i < 2 ? "ink-dim" : "ink"}>{row}</Label>
        </g>
      ))}
    </g>
  );
}

function Dashboard({ a }: { a: string }) {
  const rows: [string, string][] = [["Overdue", SIGNAL], ["Today", "ink"], ["This week", "ink-dim"]];
  return (
    <g>
      <Panel x={24} y={26} w={166} h={148} r={12} />
      <Label x={38} y={46} size={9} weight={500}>Coming up</Label>
      {rows.map(([name, tone], i) => (
        <g key={name}>
          <circle cx={42} cy={67 + i * 36} r={2.5} fill={color(tone)} />
          <Label x={50} y={70 + i * 36} size={7.5} tone="ink-muted">{name}</Label>
          <Bar x={50} y={77 + i * 36} w={118 - i * 22} />
        </g>
      ))}
      <Panel x={200} y={26} w={96} h={92} r={12} />
      <circle cx={248} cy={66} r={22} fill={color(a, 0.16)} />
      <path d="M 248 44 a 22 22 0 0 1 0 44 a 30 30 0 0 0 0 -44" fill={color(a)} />
      <Label x={248} y={106} size={8} tone="ink-muted" anchor="middle">Healthy</Label>
      <Panel x={200} y={126} w={96} h={48} r={12} />
      <Label x={212} y={146} size={15} weight={300}>3</Label>
      <Label x={212} y={161} size={7} tone="ink-muted">need attention</Label>
    </g>
  );
}

function Projects() {
  const cards: [string, string, number, string][] = [
    ["Acme rebrand", "Healthy", 78, "ink"],
    ["Website build", "Watch", 52, "ink-muted"],
    ["Launch film", "At Risk", 30, SIGNAL],
  ];
  return (
    <g>
      {cards.map(([name, verdict, value, tone], i) => (
        <g key={name}>
          <Panel x={36} y={26 + i * 52} w={248} h={44} r={10} />
          <Label x={50} y={44 + i * 52} size={9} weight={500}>{name}</Label>
          <Chip x={224} y={33 + i * 52} w={48} label={verdict} tone={tone} />
          <Bar x={50} y={54 + i * 52} w={222} tone="line" alpha={0.1} />
          <Bar x={50} y={54 + i * 52} w={(222 * value) / 100} tone={tone} alpha={1} />
        </g>
      ))}
    </g>
  );
}

function Tasks() {
  const rows: [string, string, string, number][] = [
    ["Send logo options", "Done", "ink-muted", 34],
    ["Review homepage copy", "In Progress", "ink", 50],
    ["Write client brief", "To Do", "ink-dim", 34],
    ["Book the shoot", "Blocked", SIGNAL, 38],
  ];
  return (
    <g>
      <Panel x={28} y={22} w={264} h={156} r={12} />
      {rows.map(([name, state, tone, w], i) => (
        <g key={name}>
          <Tick cx={50} cy={40 + i * 36} on={i === 0} />
          <Label x={64} y={43 + i * 36} size={9} tone={i === 0 ? "ink-dim" : "ink"}>{name}</Label>
          <Person cx={210} cy={40 + i * 36} r={6} />
          <Chip x={278 - w} y={33.5 + i * 36} w={w} label={state} tone={tone} />
          {i < 3 && <rect x={42} y={57.5 + i * 36} width={236} height={0.75} fill={color("line", 0.07)} />}
        </g>
      ))}
    </g>
  );
}

function ProjectFiles({ a }: { a: string }) {
  const files = ["Brief.pdf", "Logo.ai", "Scope.docx"];
  return (
    <g>
      {files.map((name, i) => (
        <g key={name}>
          <Panel x={26 + i * 60} y={34} w={52} h={66} r={8} />
          <path d={`M ${42 + i * 60} 50 h 12 l 7 7 v 17 h -19 z`} fill={color(i === 0 ? a : "surface-highest", i === 0 ? 0.3 : 1)} />
          <Label x={52 + i * 60} y={91} size={6.5} tone="ink-muted" anchor="middle">{name}</Label>
        </g>
      ))}
      <Panel x={26} y={112} w={172} h={60} r={10} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <circle cx={40} cy={126 + i * 16} r={2.5} fill={color(a, 1 - i * 0.3)} />
          <Bar x={50} y={124 + i * 16} w={126 - i * 26} />
        </g>
      ))}
      <Panel x={208} y={34} w={86} h={138} r={10} />
      <Label x={220} y={54} size={8.5} weight={500}>Activity</Label>
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          <Person cx={228} cy={76 + i * 24} r={6} />
          <Bar x={240} y={71 + i * 24} w={42 - i * 5} />
          <Bar x={240} y={79 + i * 24} w={26} alpha={0.3} />
        </g>
      ))}
    </g>
  );
}

function Calendar({ a }: { a: string }) {
  const cell = 34;
  return (
    <g>
      <Panel x={24} y={22} w={272} h={156} r={12} />
      <Label x={38} y={42} size={10} weight={500}>November</Label>
      {Array.from({ length: 21 }, (_, i) => {
        const x = 40 + (i % 7) * cell + 2;
        const y = 54 + Math.floor(i / 7) * 40;
        const today = i === 9;
        return (
          <g key={i}>
            {today && <circle cx={x + 8} cy={y + 7} r={8} fill={color(a)} />}
            <Label x={x + 8} y={y + 10} size={7.5} tone={today ? "on-ink" : "ink-muted"} anchor="middle">{i + 3}</Label>
            {[4, 12, 16].includes(i) && <circle cx={x + 8} cy={y + 22} r={2} fill={color(i === 12 ? SIGNAL : a)} />}
          </g>
        );
      })}
      <rect x={144} y={112} width={132} height={22} rx={6} fill={color(a, 0.16)} />
      <rect x={144} y={112} width={3} height={22} rx={1.5} fill={color(a)} />
      <Label x={153} y={126} size={8} tone={a} weight={500}>Client review, 14:00</Label>
    </g>
  );
}

function Messages({ a }: { a: string }) {
  return (
    <g>
      <Panel x={24} y={22} w={84} h={156} r={12} />
      {[0, 1, 2, 3].map((i) => (
        <g key={i}>
          {i === 0 && <rect x={30} y={30} width={72} height={30} rx={8} fill={color("surface-hover")} />}
          <Person cx={44} cy={45 + i * 34} r={8} />
          <Bar x={58} y={40 + i * 34} w={36 - i * 3} />
          <Bar x={58} y={48 + i * 34} w={26} alpha={0.3} />
        </g>
      ))}
      <circle cx={96} cy={80} r={3} fill={color(SIGNAL)} />
      <Panel x={116} y={22} w={180} h={156} r={12} />
      <rect x={128} y={36} width={112} height={26} rx={10} fill={color("surface-control")} />
      <Label x={138} y={52} size={8}>Is the deck ready?</Label>
      <rect x={176} y={70} width={108} height={36} rx={10} fill={color(a, 0.22)} />
      <rect x={184} y={77} width={2} height={10} rx={1} fill={color(a)} />
      <Label x={190} y={85} size={6.5} tone="ink-muted">Is the deck ready?</Label>
      <Label x={184} y={99} size={8}>Sending it now</Label>
      <Label x={284} y={117} size={6.5} tone="ink-dim" anchor="end">Read</Label>
      <rect x={128} y={146} width={156} height={22} rx={11} fill={color("surface-control")} />
      <Label x={140} y={160} size={7.5} tone="ink-dim">Message</Label>
      <circle cx={272} cy={157} r={7} fill={color(a)} />
    </g>
  );
}

function Calls({ a }: { a: string }) {
  return (
    <g>
      <Panel x={28} y={20} w={264} h={160} r={14} fill="surface-sunken" />
      {[0, 1, 2, 3].map((i) => {
        const x = 40 + (i % 2) * 124;
        const y = 32 + Math.floor(i / 2) * 58;
        return (
          <g key={i}>
            <rect x={x} y={y} width={116} height={50} rx={9} fill={color("surface-control")} stroke={i === 0 ? color(a) : "none"} strokeWidth={1.25} />
            <Person cx={x + 58} cy={y + 25} r={12} />
          </g>
        );
      })}
      <rect x={106} y={150} width={108} height={22} rx={11} fill={color("surface-hover")} />
      {[0, 1, 2].map((i) => <circle key={i} cx={124 + i * 22} cy={161} r={7} fill={color("surface-highest")} />)}
      <circle cx={196} cy={161} r={7} fill={color("ink")} />
    </g>
  );
}

function Transcripts({ a }: { a: string }) {
  return (
    <g>
      <rect x={36} y={24} width={248} height={26} rx={13} fill={color("surface-control")} stroke={color(a, 0.5)} strokeWidth={0.9} />
      <circle cx={52} cy={36} r={4} fill="none" stroke={color("ink-muted")} strokeWidth={1.2} />
      <path d="M 55 39 l 3 3" stroke={color("ink-muted")} strokeWidth={1.2} strokeLinecap="round" />
      <Label x={64} y={40} size={8.5} tone="ink-muted">what did we agree about the logo?</Label>
      <Panel x={36} y={60} w={248} h={116} r={12} />
      {[0, 1, 2].map((i) => (
        <g key={i}>
          <Person cx={54} cy={80 + i * 34} r={7} />
          {i === 1 ? (
            <g>
              <rect x={68} y={104} width={196} height={20} rx={5} fill={color(a, 0.16)} />
              <Label x={74} y={117} size={8}>We&apos;ll go with the round logo.</Label>
            </g>
          ) : (
            <g>
              <Bar x={70} y={75 + i * 34} w={186 - i * 26} />
              <Bar x={70} y={84 + i * 34} w={120} alpha={0.3} />
            </g>
          )}
        </g>
      ))}
    </g>
  );
}

function Teams() {
  const wire = { fill: "none", stroke: color("line", 0.22), strokeWidth: 1 };
  return (
    <g>
      <path d="M 160 58 V 72 H 86 V 86 M 160 72 H 234 V 86 M 86 122 V 134 H 46 V 142 M 86 134 H 126 V 142 M 234 122 V 142" {...wire} />
      <Person cx={160} cy={40} r={15} halo="ink-strong" />
      <Person cx={86} cy={104} r={13} halo="ink-muted" />
      <Person cx={234} cy={104} r={13} halo="ink-muted" />
      <Person cx={46} cy={158} r={11} halo="ink-dim" />
      <Person cx={126} cy={158} r={11} />
      <Person cx={234} cy={158} r={11} halo="ink-dim" />
    </g>
  );
}

function Tickets({ a }: { a: string }) {
  const steps = ["Team Lead", "Manager", "Executive", "Owner", "Internal Mgmt"];
  return (
    <g>
      {steps.map((name, i) => (
        <g key={name}>
          <rect x={24 + i * 56} y={150 - i * 26} width={50} height={26 + i * 26} rx={7} fill={color(i <= 1 ? a : "surface-control", i <= 1 ? 0.2 : 1)} stroke={color("line", 0.08)} strokeWidth={0.75} />
          <Label x={49 + i * 56} y={166 - i * 26} size={6} tone={i <= 1 ? a : "ink-muted"} anchor="middle">{name}</Label>
        </g>
      ))}
      <Panel x={24} y={28} w={138} h={50} r={10} />
      <Chip x={36} y={36} w={30} label="Issue" tone={a} />
      <Bar x={36} y={56} w={112} />
      <Bar x={36} y={65} w={76} alpha={0.3} />
    </g>
  );
}

function Vault({ a }: { a: string }) {
  return (
    <g>
      <circle cx={160} cy={72} r={46} fill={color(a, 0.08)} />
      <rect x={140} y={68} width={40} height={32} rx={7} fill={color("surface-raised")} stroke={color(a)} strokeWidth={1.25} />
      <path d="M 148 68 V 58 a 12 12 0 0 1 24 0 V 68" fill="none" stroke={color(a)} strokeWidth={2} />
      <circle cx={160} cy={84} r={3} fill={color(a)} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <g key={i}>
          <rect x={85 + i * 26} y={128} width={21} height={28} rx={6} fill={color("surface-control")} stroke={i === 4 ? color(a) : color("line", 0.1)} strokeWidth={0.9} />
          {i < 4 && <circle cx={95.5 + i * 26} cy={142} r={3} fill={color("ink")} />}
        </g>
      ))}
      <Label x={160} y={176} size={7} tone="ink-dim" anchor="middle">Enter your 6-digit passcode</Label>
    </g>
  );
}

function Profile({ id }: { id: string }) {
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-banner`} x1="0" x2="1" y1="0" y2="1">
          <stop offset="0" stopColor={color("surface-active")} />
          <stop offset="1" stopColor={color("surface-sunken")} />
        </linearGradient>
      </defs>
      <Panel x={50} y={20} w={220} h={160} r={14} />
      <path d="M 50 34 a 14 14 0 0 1 14 -14 h 192 a 14 14 0 0 1 14 14 v 46 h -220 z" fill={`url(#${id}-banner)`} />
      <circle cx={92} cy={82} r={24} fill={color("surface-raised")} />
      <Person cx={92} cy={82} r={20} halo="ink-muted" />
      <Label x={68} y={126} size={11} weight={500}>Your name</Label>
      <Label x={68} y={139} size={7.5} tone="ink-muted">Senior designer</Label>
      <Bar x={68} y={150} w={184} />
      <Bar x={68} y={160} w={120} alpha={0.3} />
    </g>
  );
}

function Settings({ a }: { a: string }) {
  const rows: [string, boolean][] = [["Task due reminders", true], ["Message sound", true], ["Reduce motion", false], ["24-hour clock", true]];
  return (
    <g>
      <Panel x={24} y={26} w={80} h={148} r={12} />
      {["General", "Notifications", "Calendar", "AI access", "Security"].map((name, i) => (
        <g key={name}>
          {i === 1 && <rect x={30} y={59} width={68} height={20} rx={6} fill={color("surface-hover")} />}
          <Label x={38} y={46 + i * 26} size={7} tone={i === 1 ? "ink" : "ink-dim"}>{name}</Label>
        </g>
      ))}
      <Panel x={114} y={26} w={182} h={148} r={12} />
      {rows.map(([name, on], i) => (
        <g key={name}>
          <Label x={130} y={55 + i * 33} size={8.5}>{name}</Label>
          <rect x={254} y={45 + i * 33} width={26} height={14} rx={7} fill={on ? color(a) : color("surface-highest")} />
          <circle cx={on ? 273 : 261} cy={52 + i * 33} r={5} fill={color("base")} />
        </g>
      ))}
    </g>
  );
}

function AiAccess({ a }: { a: string }) {
  return (
    <g>
      <Panel x={30} y={24} w={260} h={152} r={12} fill="surface-sunken" />
      <rect x={46} y={38} width={104} height={20} rx={10} fill={color(a, 0.15)} />
      <circle cx={58} cy={48} r={3} fill={color(a)} />
      <Label x={67} y={51} size={7.5} tone={a}>Read only · 30 days</Label>
      <rect x={46} y={72} width={190} height={30} rx={10} fill={color("surface-control")} />
      <Label x={58} y={91} size={8}>What&apos;s due this week?</Label>
      <rect x={84} y={110} width={190} height={52} rx={10} fill={color(a, 0.12)} />
      <Label x={96} y={127} size={8}>2 tasks are overdue,</Label>
      <Label x={96} y={139} size={8}>3 are due this week,</Label>
      <Label x={96} y={151} size={8}>and 1 is blocked.</Label>
    </g>
  );
}

function Admin() {
  const card = (x: number, y: number, name: string, halo?: string) => (
    <g>
      <Panel x={x} y={y} w={76} h={32} r={8} />
      <Person cx={x + 16} cy={y + 16} r={7} halo={halo} />
      <Label x={x + 30} y={y + 19} size={7}>{name}</Label>
    </g>
  );
  return (
    <g>
      {Array.from({ length: 8 }, (_, row) =>
        Array.from({ length: 13 }, (_, col) => <circle key={`${row}-${col}`} cx={16 + col * 24} cy={16 + row * 24} r={0.8} fill={color("line", 0.16)} />)
      )}
      <path d="M 160 58 C 160 76 84 66 84 86 M 160 58 C 160 76 236 66 236 86 M 84 118 V 138" fill="none" stroke={color("line", 0.3)} strokeWidth={1} />
      {card(122, 26, "Owner", "ink-strong")}
      <g>
        <rect x={46} y={86} width={76} height={32} rx={8} fill={color("surface-hover", 0.85)} stroke={color("line", 0.2)} strokeWidth={0.75} />
        <Label x={84} y={105} size={7.5} anchor="middle">Design</Label>
      </g>
      {card(198, 86, "Manager", "ink-muted")}
      {card(46, 138, "Team Lead", "ink-dim")}
    </g>
  );
}

function Plans({ a }: { a: string }) {
  const tiers: [string, string][] = [["Free", "R0"], ["Starter", "R539"], ["Growth", "R1,439"]];
  return (
    <g>
      {tiers.map(([name, price], i) => {
        const featured = i === 2;
        return (
          <g key={name}>
            <rect x={30 + i * 90} y={featured ? 22 : 34} width={80} height={featured ? 156 : 132} rx={11} fill={color("surface-raised")} stroke={featured ? color(a) : color("line", 0.1)} strokeWidth={featured ? 1.25 : 0.75} />
            <Label x={42 + i * 90} y={featured ? 44 : 54} size={8} tone="ink-muted">{name}</Label>
            <Label x={42 + i * 90} y={featured ? 66 : 76} size={15} weight={300}>{price}</Label>
            {[0, 1, 2].map((row) => (
              <g key={row}>
                <Tick cx={46 + i * 90} cy={(featured ? 86 : 94) + row * 18} tone="ink" />
                <Bar x={56 + i * 90} y={(featured ? 84 : 92) + row * 18} w={36 - row * 5} />
              </g>
            ))}
          </g>
        );
      })}
    </g>
  );
}

/* ── The sky ──────────────────────────────────────────────────────── */

/** The same stars for a guide on every render, and on the server. */
function starsFor(slug: string) {
  let seed = [...slug].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) % 2147483646, 7) || 1;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: 46 }, () => ({
    x: Math.round(rand() * 3200) / 10,
    y: Math.round(rand() * 1700) / 10,
    r: rand() > 0.88 ? 0.8 : 0.42,
    a: Math.round((0.18 + rand() * 0.6) * 100) / 100,
  }));
}

/* ── The frame ────────────────────────────────────────────────────── */

export function GuideScene({ slug, className }: { slug: string; className?: string }) {
  const id = useId().replace(/:/g, "");
  const a = INK;

  const scenes: Record<string, ReactNode> = {
    "first-day": <FirstDay a={a} />,
    dashboard: <Dashboard a={a} />,
    projects: <Projects />,
    tasks: <Tasks />,
    "project-files": <ProjectFiles a={a} />,
    calendar: <Calendar a={a} />,
    messages: <Messages a={a} />,
    calls: <Calls a={a} />,
    transcripts: <Transcripts a={a} />,
    teams: <Teams />,
    tickets: <Tickets a={a} />,
    vault: <Vault a={a} />,
    profile: <Profile id={id} />,
    settings: <Settings a={a} />,
    "ai-access": <AiAccess a={a} />,
    admin: <Admin />,
    plans: <Plans a={a} />,
  };

  return (
    <svg viewBox="0 0 320 200" aria-hidden className={className} style={{ fontFamily: "var(--font-sans)" }}>
      <defs>
        {/* The light peaks on the limb and dies away along it, as in panel 08. */}
        <linearGradient id={`${id}-limb`} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0.05" stopColor={color("ink-strong", 0)} />
          <stop offset="0.62" stopColor={color("ink-strong", 0.95)} />
          <stop offset="1" stopColor={color("ink-strong", 0.25)} />
        </linearGradient>
        <linearGradient id={`${id}-body`} gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="156" y2="204">
          <stop offset="0" stopColor={color("surface-active", 0.9)} />
          <stop offset="1" stopColor={color("base")} />
        </linearGradient>
        <filter id={`${id}-haze`} x="-10%" y="-30%" width="120%" height="160%">
          <feGaussianBlur stdDeviation={5} />
        </filter>
        <clipPath id={`${id}-frame`}>
          <rect width={320} height={200} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${id}-frame)`}>
        <rect width={320} height={200} fill={color("base", 0.5)} />
        {starsFor(slug).map((star) => (
          <circle key={`${star.x},${star.y}`} cx={star.x} cy={star.y} r={star.r} fill={color("ink-strong", star.a)} />
        ))}
        <circle cx={214} cy={436} r={280} fill={`url(#${id}-body)`} />
        <circle cx={214} cy={436} r={280} fill="none" stroke={`url(#${id}-limb)`} strokeWidth={9} opacity={0.6} filter={`url(#${id}-haze)`} />
        <circle cx={214} cy={436} r={280} fill="none" stroke={`url(#${id}-limb)`} strokeWidth={0.9} />
        <ellipse cx={258} cy={36} rx={118} ry={30} transform="rotate(-24 258 36)" fill="none" stroke={color("line", 0.1)} strokeWidth={0.75} />
      </g>
      {scenes[slug]}
      <circle cx={306} cy={12} r={2.2} fill={color(SIGNAL)} />
    </svg>
  );
}
