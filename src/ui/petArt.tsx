// The pets' drawings: five anime characters of our own, a cat and a ghost, 100 x 140. Thin line art
// and flat cel shading (a colour, its shadow and a light), no gradients except in the eyes. Each is a
// jointed figure with the same joints (data-j), so every movement in petMoves.ts works for all of them.

import { useId, type ReactNode } from "react";
import type { Pet } from "../theme/settings";

const SKIN = "#ffe6d8";
const SKIN_SHADE = "#f3bda8";
const LINE = "#33202f";

/** A colour, its shadow, and its lines. */
type Tone = { base: string; shade: string; line: string; shine?: string };

/** One big anime eye, drawn looking right; the left one is this mirrored. Lights are added after, unmirrored. */
const Eye = ({ g, half }: { g: string; half?: boolean }) => (
  <>
    <path d="M-4.7 -1Q-2 -5.4 2 -5Q5.2 -4.2 5.3 -0.6Q4.5 4.3 0.6 5Q-3.7 4.6 -4.7 -1z" fill="#fff" />
    <path d="M-4.7 -1Q-2 -5.4 2 -5Q5.2 -4.2 5.3 -0.6L5.2 0.6Q4 -2.6 1.4 -2.8Q-2.4 -2.8 -4.7 -1z" fill="#c9bfd8" />
    <ellipse cx="0.2" cy="0.2" rx="3.4" ry="4.7" fill={`url(#${g}i)`} />
    <ellipse cx="0.2" cy="-0.3" rx="1.3" ry="2.1" fill="#150c1c" />
    <path d="M-2.2 2.6Q0.2 5.4 2.6 2.6Q1.6 4.8 0.2 4.8T-2.2 2.6z" fill="#fff" opacity="0.55" />
    {half && <path d="M-5.4 -6H6V-1.7Q0 -3.4 -5.2 -0.6z" fill={SKIN} />}
    <path d={half ? "M-5.2 0Q-2 -3 2 -3Q5 -2.6 6.6 -0.6L7.6 -1.4Q7 0.6 5.6 0.8Q4 -1.2 1.6 -1.5Q-2.4 -1.6 -5.2 0z" : "M-5.2 -0.2Q-3.2 -6 1.8 -6.1Q5.6 -5.4 6.7 -1.3L8 -2.6Q7.4 0.2 5.7 0.8Q4.9 -3.3 1.6 -4.1Q-2.6 -4.3 -5.2 -0.2z"} fill={LINE} />
    <path d={half ? "M-3.4 -5Q1 -6.4 5 -4.6" : "M-3 -7.4Q1 -8.8 5 -6.8"} fill="none" stroke={LINE} strokeWidth="0.45" strokeLinecap="round" opacity="0.7" />
    <path d="M-0.6 5.5Q2.8 5.5 4.6 3.2" fill="none" stroke={LINE} strokeWidth="0.55" strokeLinecap="round" />
  </>
);

type FaceShape = { g: string; iris: [string, string]; half?: boolean; at?: [number, number, number]; brow?: string; tall?: number; lips?: number };

/** Eyes, brows, cheeks, nose and mouth. `at` is the middle x, the eyes' y and half the distance between them. */
function Face({ g, iris, half, at = [50, 41.5, 7.9], brow, tall = 1, lips = 9.4 }: FaceShape) {
  const [x, y, gap] = at;
  return (
    <>
      <defs><linearGradient id={`${g}i`} x1="0" y1="0" x2="0" y2="1"><stop offset="0.15" stopColor={iris[0]} /><stop offset="0.95" stopColor={iris[1]} /></linearGradient></defs>
      <g className="eyes">
        {[-1, 1].map((side) => <g key={side} transform={`translate(${x + side * gap} ${y}) scale(${side} ${tall})`}><Eye g={g} half={half} /></g>)}
        {[-1, 1].map((side) => <g key={side} fill="#fff"><ellipse cx={x + side * gap - 1.2} cy={y + (half ? -0.4 : -1.9)} rx="1.15" ry={half ? 0.9 : 1.5} /><circle cx={x + side * gap + 1.4} cy={y + 2.1} r="0.6" /></g>)}
      </g>
      <path className="shut" d={`M${x - gap - 5} ${y}q5 3.6 9.6 0.2M${x + gap - 4.6} ${y + 0.2}q4.6 3.4 9.6 -0.2`} fill="none" stroke={LINE} strokeWidth="1.2" strokeLinecap="round" />
      {brow && <path d={`M${x - gap - 5} ${y - 8.6}Q${x - gap} ${y - 11.4} ${x - gap + 4.4} ${y - 9.4}M${x + gap - 4.4} ${y - 9.4}Q${x + gap} ${y - 11.4} ${x + gap + 5} ${y - 8.6}`} fill="none" stroke={brow} strokeWidth="0.9" strokeLinecap="round" />}
      <g stroke="#f0808a" strokeWidth="0.55" strokeLinecap="round" opacity="0.8"><path d={`M${x - gap - 3.6} ${y + 8.6}l1 -1.8M${x - gap - 1.8} ${y + 8.8}l1 -1.8M${x - gap} ${y + 8.6}l1 -1.8M${x + gap - 1} ${y + 8.6}l1 -1.8M${x + gap + 0.8} ${y + 8.8}l1 -1.8M${x + gap + 2.6} ${y + 8.6}l1 -1.8`} /></g>
      <path className="hum" d={`M${x - 2.2} ${y + lips}q2.2 1.5 4.4 0`} fill="none" stroke={LINE} strokeWidth="0.75" strokeLinecap="round" />
      <g className="ah"><path d={`M${x - 2.7} ${y + lips - 0.8}q2.7 -0.8 5.4 0q-0.5 4.6 -2.7 4.6t-2.7 -4.6z`} fill="#8c2740" stroke={LINE} strokeWidth="0.5" /><path d={`M${x - 1.6} ${y + lips + 2.8}q1.6 -1.4 3.2 0q-0.6 1 -1.6 1t-1.6 -1z`} fill="#ff8f9c" /></g>
    </>
  );
}

const Headphones = ({ wide = 18.5, y = 41, top = 8, always }: { wide?: number; y?: number; top?: number; always?: boolean }) => (
  <g className={always ? undefined : "phones"} strokeLinejoin="round">
    <path d={`M${50 - wide} ${y - 3}C${49 - wide} ${top - 2} ${51 + wide} ${top - 2} ${50 + wide} ${y - 3}`} fill="none" stroke="#1f1f2b" strokeWidth="3.2" />
    <path d={`M${51 - wide} ${y - 12}C${53 - wide} ${top + 1} ${47 + wide} ${top + 1} ${49 + wide} ${y - 12}`} fill="none" stroke="#6b6f86" strokeWidth="0.8" />
    {[-1, 1].map((s) => (
      <g key={s} transform={`translate(${50 + s * wide} ${y}) scale(${s} 1)`}>
        <path d="M-2.6 -7Q2 -8 3.6 -5V5Q2 8 -2.6 7z" fill="#2a2a38" stroke="#14141c" strokeWidth="0.7" />
        <path d="M1 -6Q4.4 -5.4 4.4 0T1 6z" fill="var(--pet-c, #ff5c7a)" stroke="#14141c" strokeWidth="0.6" />
      </g>
    ))}
  </g>
);

/** One joint: a layer of its own, the size of the whole figure, that turns around `at`. */
const Part = ({ j, at, children }: { j?: string; at?: [number, number]; children: ReactNode }) => (
  <span className="pet-part" data-j={j} style={at && { transformOrigin: `${at[0]}% ${((at[1] + 18) / 1.4).toFixed(2)}%` }}>
    <svg viewBox="0 -18 100 140" aria-hidden="true"><g strokeLinejoin="round" strokeLinecap="round">{children}</g></svg>
  </span>
);

/** The joints together. Hair and tails lie behind the legs, but lean with the upper body. */
const Figure = ({ back, legs, front, children }: { back?: ReactNode; legs: ReactNode; front?: boolean; children: ReactNode }) => (
  <span className="pet-rig" data-j="root">
    <span className="pet-up" data-j="upper">{back}</span>
    {!front && legs}
    <span className="pet-up" data-j="upper">{children}</span>
    {front && legs}
  </span>
);

type Look = {
  hair: Tone;
  iris: [string, string];
  back?: ReactNode; // behind everything
  fringe: string; // the hair over the face
  locks?: string; // its shadows
  glow?: string; // its band of light
  wear: ReactNode; // from the neck down, over the bare body
  legs?: ReactNode;
  shoes: Tone;
  arm: Tone;
  held?: ReactNode;
  inHand?: ReactNode;
  extra?: ReactNode;
  half?: boolean;
  tall?: number;
  phones?: boolean;
  longHair?: boolean; // down to the feet, so it may not grow with the head
};

const LEG = { l: "M42.4 90L49.6 91L48.8 116L47.8 141H43.2L42 116z", r: "M57.6 90L50.4 91L51.2 116L52.2 141H56.8L58 116z" };
const SHOE = { l: "M42.8 137H48.2L48.8 143Q48.8 146.4 46 146.4H39.8Q38.2 144.6 40.4 143Q42.6 141 42.8 137z", r: "M57.2 137H51.8L51.2 143Q51.2 146.4 54 146.4H60.2Q61.8 144.6 59.6 143Q57.4 141 57.2 137z" };
const ARM = "M41.2 65.5Q37.4 66 36.2 70.5L32.6 81.5Q32 84 33.4 86L38 95.5L41.2 94L37.8 84.5L42.2 74z";
// Drawn with natural proportions, then given a big head and short legs: about two and a half heads tall.
const HEAD = 1.16; // its height; it grows a little more in width, for a short, round face
const bigger = (tall: number) => `translate(50 60) scale(1.3 ${tall}) translate(-50 -56.5)`;
const mirrored = "translate(100 0) scale(-1 1)";

function Person({ g, hair, iris, back, fringe, locks, glow, wear, legs, shoes, arm, held, inHand, extra, half, tall, phones, longHair }: Look & { g: string }) {
  const hand = <path d="M37.6 94.4L41.2 93.2Q43 96 42.2 98.6Q41 100.8 39.2 99.4Q37.4 97.6 37.6 94.4z" fill={SKIN} stroke={LINE} strokeWidth="0.6" />;
  const sleeve = <><path d={ARM} fill={arm.base} stroke={arm.line} strokeWidth="0.7" /><path d="M36.2 70.5L32.6 81.5Q32 84 33.4 86L38 95.5L39.4 95L35.2 85Q34.6 83 35.4 81z" fill={arm.shade} /></>;
  const leg = (s: "l" | "r") => (
    <>
      <g transform="translate(0 90) scale(1 0.5) translate(0 -90)">
        <path d={LEG[s]} fill={SKIN} stroke={LINE} strokeWidth="0.6" />
        <g transform={s === "r" ? mirrored : undefined}>{legs}</g>
      </g>
      <g transform="translate(0 -25.5)">
        <path d={SHOE[s]} fill={shoes.base} stroke={shoes.line} strokeWidth="0.7" />
        <path d={s === "l" ? "M39.2 144.6H48.7Q48.6 146.4 46 146.4H39.8Q38.9 145.6 39.2 144.6z" : "M60.8 144.6H51.3Q51.4 146.4 54 146.4H60.2Q61.1 145.6 60.8 144.6z"} fill={shoes.shade} />
      </g>
    </>
  );
  return (
    <Figure
      back={back && <Part j="back" at={[50, 60]}><g transform={bigger(longHair ? 0.9 : HEAD)}>{back}</g></Part>}
      legs={<><Part j="legL" at={[45.5, 92]}>{leg("l")}</Part><Part j="legR" at={[54.5, 92]}>{leg("r")}</Part></>}
    >
      <Part><path d="M46.6 55V69H53.4V55z" fill={SKIN_SHADE} />{wear}</Part>
      <Part j="armL" at={[40.5, 67]}>{sleeve}{hand}</Part>
      {held && <Part>{held}</Part>}
      <Part j="head" at={[50, 60]}>
        <g transform={bigger(HEAD)}>
          <path d="M33.2 30C32.2 40.5 34 47.6 40.6 52Q46.6 55.6 50 55.8Q53.4 55.6 59.4 52C66 47.6 67.8 40.5 66.8 30C66 18 58 12 50 12S34 18 33.2 30z" fill={SKIN} stroke={LINE} strokeWidth="0.7" />
          <path d="M34 30C34 34 34.4 37 35 39.6Q42 33 50 33T65 39.6C65.6 37 66 34 66 30L50 16z" fill={SKIN_SHADE} opacity="0.75" />
          <path d="M50.4 46.4l-0.6 1.1" stroke="#c9806c" strokeWidth="0.7" />
          <Face g={g} iris={iris} half={half} tall={tall} />
          <path d={fringe} fill={hair.base} stroke={hair.line} strokeWidth="0.75" />
          {locks && <path d={locks} fill={hair.shade} />}
          {glow && <path d={glow} fill={hair.shine ?? "#fff"} opacity="0.85" />}
          <path d="M37.5 32.3Q42 30 46 31.7M54 31.7Q58 30 62.5 32.3" fill="none" stroke={hair.line} strokeWidth="0.8" opacity="0.75" />
          {extra}
          <Headphones always={phones} />
        </g>
      </Part>
      <Part j="armR" at={[59.5, 67]}><g transform={mirrored}>{sleeve}</g>{inHand}<g transform={mirrored}>{hand}</g></Part>
    </Figure>
  );
}

const Star = ({ x, y, r, fill }: { x: number; y: number; r: number; fill: string }) => (
  <path d={Array.from({ length: 10 }, (_, i) => { const [a, d] = [(i * Math.PI) / 5 - Math.PI / 2, i % 2 ? r * 0.46 : r]; return `${i ? "L" : "M"}${(x + Math.cos(a) * d).toFixed(2)} ${(y + Math.sin(a) * d).toFixed(2)}`; }).join("") + "z"} fill={fill} stroke={LINE} strokeWidth="0.5" />
);

const ART: Record<Exclude<Pet, "off">, (g: string) => ReactNode> = {
  // Nova: long twin tails, a cropped hoodie, and headphones that never come off.
  dj: (g) => {
    const tail = (
      <>
        <path d="M37 17C25 13 17 24 17 40C17 54 11 62 13 78C14 90 19 98 24 104C22 94 25 88 24 80C28 84 28 90 27 95C33 84 31 70 28 58C26 46 28 34 38 26z" fill="#8a63f2" stroke="#3d2391" strokeWidth="0.75" />
        <path d="M17 40C17 54 11 62 13 78C14 90 19 98 24 104C22 94 25 88 24 80C19 72 21 60 21 50C21 40 24 28 33 22C24 22 18 30 17 40z" fill="#5f3cc9" />
        <path d="M13.4 80C14.4 91 19 98 24 104C22 94 25 88 24 80L20 86z" fill="#ff5fb8" /><path d="M28 34Q25 42 26 50" fill="none" stroke="#d3c0ff" strokeWidth="1.3" />
      </>
    );
    return (
      <Person
        g={g}
        hair={{ base: "#8a63f2", shade: "#5f3cc9", line: "#3d2391", shine: "#d9c9ff" }}
        iris={["#07506e", "#5cf2ea"]}
        back={<>{tail}<g transform={mirrored}>{tail}</g></>}
        fringe="M32.6 44C28 24 36 7 50 7C64 7 72 24 67.4 44C66.6 40 65.4 36 63.8 32.5C63 36 61.5 38.5 59.5 40.5C60 36 59.5 32 58 28C56 33 53 36.5 49 38.5C50.5 34.5 50.5 31 49.5 27C46.5 33 42.5 37 38 39C39.5 35.5 39.8 33 39.5 30C36 34 33.8 39 32.6 44z"
        locks="M58 28C56 33 53 36.5 49 38.5C52 34 53.5 30 54 25zM39.5 30C36 34 33.8 39 32.6 44C32.2 38 34 31 37 27zM63.8 32.5C63 36 61.5 38.5 59.5 40.5C61.5 36 62 32 61.5 28z"
        glow="M36.5 22Q41 15.5 48 14.5L47 17.5L44 17L43 20L40.5 19L39.5 22.5zM51 14.5Q58 15 62.5 21L60 20.5L58.5 18.5L56.5 19L54.5 17z"
        shoes={{ base: "#f7f5ff", shade: "#ff5fb8", line: "#2a2140" }}
        arm={{ base: "#2c2838", shade: "#1b1825", line: "#0f0d16" }}
        legs={<><path d="M42.1 113L48.9 113L47.8 141H43.2z" fill="#2c2838" stroke="#0f0d16" strokeWidth="0.6" /><path d="M42.1 115.2H48.8" stroke="#5cf2ea" strokeWidth="1.2" /></>}
        wear={<>
          <path d="M42.5 78L41.5 88H58.5L57.5 78z" fill={SKIN} stroke={LINE} strokeWidth="0.6" />
          <path d="M41.3 86L39.8 99L49 100L50 95L51 100L60.2 99L58.7 86z" fill="#4a4560" stroke="#1b1825" strokeWidth="0.7" /><path d="M41.2 87.8H58.8" stroke="#ff5fb8" strokeWidth="1.5" />
          <path d="M44.5 62.5L40 65.5L40.8 81Q50 84 59.2 81L60 65.5L55.5 62.5Q50 67 44.5 62.5z" fill="#2c2838" stroke="#0f0d16" strokeWidth="0.7" /><path d="M40.8 77L40.8 81Q50 84 59.2 81V77Q50 80 40.8 77z" fill="#ff5fb8" />
          <path d="M44 62.5Q50 71 56 62.5L58 65Q50 75 42 65z" fill="#1b1825" /><path d="M47.5 69v5M52.5 69v5" stroke="#5cf2ea" strokeWidth="0.7" /><path d="M51.5 71l-3 3.6h2l-1 3 3.5 -4.1h-2z" fill="#5cf2ea" />
        </>}
        extra={<><path d="M33 19.5L37.5 15L40 19.5L35.5 24z" fill="#ff5fb8" stroke="#8c1f60" strokeWidth="0.6" /><path d="M67 19.5L62.5 15L60 19.5L64.5 24z" fill="#ff5fb8" stroke="#8c1f60" strokeWidth="0.6" /></>}
        phones
      />
    );
  },
  // Ren: wind-blown hair, an open red jacket and an electric guitar.
  guitar: (g) => (
    <Person
      g={g}
      hair={{ base: "#39507f", shade: "#22335a", line: "#121c36", shine: "#8fb0ea" }}
      iris={["#6b2c08", "#ffbe55"]}
      tall={0.86}
      back={<path d="M33 26C29 38 31 48 35 54L37 47L40 56H60L63 47L65 54C69 48 71 38 67 26z" fill="#22335a" stroke="#121c36" strokeWidth="0.75" />}
      fringe="M32.8 45C29 39 28 31 29.5 25L25.5 22L31 18.5L30 11L36.5 12L38 4L44 8L50 1.5L53.5 7L61 3.5L62 10L69 11L67.5 17L73.5 21L70 25C71.8 32 71 39 67.2 45C67 40 66 36 64 32L61.5 40L58 29L53 39.5L50.5 28L45 38.5L43.5 29.5L38.5 38L38 31C35.5 35 33.8 40 32.8 45z"
      locks="M58 29L53 39.5L54.5 25L51 17zM43.5 29.5L38.5 38L41.5 25zM64 32L61.5 40L62 26zM30 25L25.5 22L31 18.5L35 21zM70 25L73.5 21L67.5 17L64 21z"
      glow="M37 20L41 13.5L43 18L47 12L48.5 17L53 11.5L54.5 16.5L59.5 13.5L60 18.5L56 17.5L54 20L50.5 17L47.5 20.5L44 18.5L40.5 21.5z"
      shoes={{ base: "#d9384c", shade: "#fff", line: "#3c0f18" }}
      arm={{ base: "#d9384c", shade: "#a3213a", line: "#4a0d1b" }}
      legs={<><path d={LEG.l} fill="#333a55" stroke="#171b2c" strokeWidth="0.7" /><path d="M42.4 92L42 116L43.2 141H45L44.4 116L45.5 96z" fill="#21263b" /><path d="M46 113l2 1.4M45.8 116l2.2 0.8" stroke="#8d96b8" strokeWidth="0.6" /></>}
      wear={<>
        <path d="M42 86L41.8 95H58.2L58 86z" fill="#333a55" stroke="#171b2c" strokeWidth="0.7" />
        <path d="M44.5 62.5L42 65L42.5 90H57.5L58 65L55.5 62.5Q50 69 44.5 62.5z" fill="#f6f3ee" stroke="#5b5560" strokeWidth="0.7" /><path d="M54 68Q55 80 53 90H57.5L58 65z" fill="#d5cfd8" />
        <path d="M44.5 62L39.5 65.5L39 92H45L47.5 70zM55.5 62L60.5 65.5L61 92H55L52.5 70z" fill="#d9384c" stroke="#4a0d1b" strokeWidth="0.7" /><path d="M39.2 86L39 92H45L45.5 86zM60.8 86L61 92H55L54.5 86z" fill="#a3213a" />
        <path d="M44.5 62L42.5 70L47.5 70zM55.5 62L57.5 70L52.5 70z" fill="#f4707f" stroke="#4a0d1b" strokeWidth="0.5" />
      </>}
      held={<g>
        <path d="M43 64L62 86" stroke="#1f1a22" strokeWidth="1.8" />
        <g transform="rotate(-27 48 92)">
          <rect x="55" y="90.2" width="36" height="3.4" fill="#d9a566" stroke="#4a2a12" strokeWidth="0.5" /><path d="M91 88.8L99.5 86.5L98.5 94.5L91 95z" fill="#1f1a22" /><path d="M92 87.8v-1.5M94.5 87.2v-1.5M97 86.5v-1.5" stroke="#c9c6d6" strokeWidth="1" />
          <path d="M60 90L54.5 84L50 87Q46 88 42 84.5Q34 80 30.5 87Q29 93 31.5 98.5Q35 104.5 42 100.5Q47 97.5 51 98.5L56 101L58 95z" fill="#2fb7c4" stroke="#0c4f5b" strokeWidth="0.8" /><path d="M31.5 98.5Q35 104.5 42 100.5Q47 97.5 51 98.5L56 101L57 98Q48 93 40 98Q35 100 31.5 98.5z" fill="#16808f" />
          <path d="M42 88.5L54 88L53 96L42 95.5z" fill="#f6f3ee" /><path d="M44.5 89.3V94.7M49 89.3V94.7" stroke="#1f1a22" strokeWidth="1.3" /><path d="M37 91.1H92M37 92.7H92" stroke="#fff" strokeWidth="0.3" />
        </g>
      </g>}
    />
  ),
  // Lumi: very long hair, a ribbon, a stage dress and a microphone.
  idol: (g) => (
    <Person
      g={g}
      hair={{ base: "#ffa6c9", shade: "#e8719f", line: "#94305c", shine: "#ffe9f2" }}
      longHair
      iris={["#52208f", "#ff96e6"]}
      back={<><path d="M36 14C22 24 26 44 22 60C18 76 12 84 16 102C18 112 24 118 30 121C28 113 31 108 31 102C33 108 34 113 33 118C40 112 41 98 40 84H60C59 98 60 112 67 118C66 113 67 108 69 102C69 108 72 113 70 121C76 118 82 112 84 102C88 84 82 76 78 60C74 44 78 24 64 14z" fill="#ffa6c9" stroke="#94305c" strokeWidth="0.75" /><path d="M31 44C30 60 23 74 23 90C23 100 27 108 31 102C33 108 34 113 33 118C40 112 41 98 40 84L38 56zM69 44C70 60 77 74 77 90C77 100 73 108 69 102C67 108 66 113 67 118C60 112 59 98 60 84L62 56z" fill="#e8719f" /></>}
      fringe="M32.4 50C27 26 35 7 50 7C65 7 73 26 67.6 50C67 43 66 37.5 63.5 32.5C62.5 35.5 61 37.5 59 39C59.2 35 58.5 31.5 57 28.5C55.5 33 53.5 36 50.5 38.5C48 36 46 32.5 44.5 28C43 32 42.5 35 42.5 39C39.5 37 37.5 35 36.5 32C34 37.5 33 43 32.4 50z"
      locks="M57 28.5C55.5 33 53.5 36 50.5 38.5C52.5 34 53 29 52.5 24zM44.5 28C43 32 42.5 35 42.5 39C40.5 34 40.5 29 42 24zM36.5 32C34 37.5 33 43 32.4 50C31.5 42 32.5 33 35 27zM63.5 32.5C66 37.5 67 43 67.6 50C68.5 42 67.5 33 65 27z"
      glow="M36 22Q41 14.5 48.5 14L47 17.5L44.5 16.5L43 20L40.5 18.5L39 22.5zM51.5 14Q59 14.5 63.5 21.5L61 20.5L59 17.5L57 19L54.5 16.5z"
      shoes={{ base: "#ff7fb0", shade: "#fff", line: "#7d2149" }}
      arm={{ base: SKIN, shade: SKIN_SHADE, line: LINE }}
      legs={<><path d="M42.2 122L48.6 122L47.8 141H43.2z" fill="#fff" stroke="#8b7fa8" strokeWidth="0.6" /><path d="M41.5 121.5Q45.3 124 49.3 121.5L48.9 124Q45.3 126 41.9 124z" fill="#8d79ff" /></>}
      wear={<>
        <path d="M43 84L32.5 105Q36 108.5 39.5 105.5Q43 109.5 46.5 106.5Q50 110 53.5 106.5Q57 109.5 60.5 105.5Q64 108.5 67.5 105L57 84z" fill="#fff" stroke="#8b7fa8" strokeWidth="0.6" />
        <path d="M43 82L34.5 101Q38 104 41.5 101.5Q45.5 105 50 102.5Q54.5 105 58.5 101.5Q62 104 65.5 101L57 82z" fill="#8d79ff" stroke="#3f2f9c" strokeWidth="0.7" /><path d="M46 86L41.5 101.5Q43 103 45.5 103L48 86zM54 86L58.5 101.5Q57 103 54.5 103L52 86z" fill="#6350d6" />
        <path d="M44.5 63L41 66L42.5 84H57.5L59 66L55.5 63Q50 68 44.5 63z" fill="#fff" stroke="#8b7fa8" strokeWidth="0.7" /><path d="M54.5 68L55 84H57.5L59 66z" fill="#d9d0ec" /><path d="M42.4 81.5H57.6V85H42.2z" fill="#ff7fb0" stroke="#7d2149" strokeWidth="0.6" />
        <path d="M37.5 66.5Q36 71 38.5 74Q42 74.5 43 71L42 65z" fill="#fff" stroke="#8b7fa8" strokeWidth="0.6" /><path d="M62.5 66.5Q64 71 61.5 74Q58 74.5 57 71L58 65z" fill="#fff" stroke="#8b7fa8" strokeWidth="0.6" />
        <path d="M50 68.5L43.5 65.5V72.5zM50 68.5L56.5 65.5V72.5zM49 69L46.5 78L50 75L53.5 78L51 69z" fill="#ff7fb0" stroke="#7d2149" strokeWidth="0.6" /><Star x={50} y={69} r={2.2} fill="#ffd257" />
      </>}
      inHand={<g transform="rotate(16 60 97)"><path d="M58.8 88H61.4L61 103H59.2z" fill="#3a3547" stroke="#17131f" strokeWidth="0.5" /><circle cx="60.1" cy="85.5" r="3.3" fill="#d5d2e2" stroke="#4a465c" strokeWidth="0.6" /><path d="M57.2 87.6h5.8" stroke="#8d79ff" strokeWidth="1.2" /></g>}
      extra={<><path d="M64 14L55.5 7Q54 13 56.5 18zM64 14L74.5 9.5Q76 16 72 20.5zM63 15L59.5 27L64 23.5L66.5 28.5L66 15z" fill="#8d79ff" stroke="#3f2f9c" strokeWidth="0.7" /><circle cx="64.3" cy="14.5" r="2" fill="#6350d6" stroke="#3f2f9c" strokeWidth="0.5" /><Star x={37} y={25.5} r={2.8} fill="#ffd257" /></>}
    />
  ),
  // Nemu: a loose bun, round glasses, a jumper two sizes too big, and something hot to drink.
  lofi: (g) => (
    <Person
      g={g}
      hair={{ base: "#9a6a4c", shade: "#6b4430", line: "#35201a", shine: "#e6bf9d" }}
      iris={["#1f4a31", "#a5e59a"]}
      half
      back={<><path d="M33 24C27 38 28 52 32 62C34 66 37 68 40 69H60C63 68 66 66 68 62C72 52 73 38 67 24z" fill="#6b4430" stroke="#35201a" strokeWidth="0.75" /><path d="M42 8C36 2 41 -6 49 -5C57 -8 64 -1 60 6C57 11 47 13 42 8z" fill="#9a6a4c" stroke="#35201a" strokeWidth="0.75" /><path d="M44 8Q41 2 46 -2Q46 5 52 9zM59 1Q63 -3 66 -2Q63 2 60 5z" fill="#6b4430" /><path d="M48 -2Q54 -4 57 1M50 3Q54 0 57 4" fill="none" stroke="#35201a" strokeWidth="0.6" /></>}
      fringe="M32.4 53C26.5 28 34 7.5 50 7.5C66 7.5 73.5 28 67.6 53C66.8 45 65.8 38 63 31C61 34.5 58 37 54.5 38C55.5 35 55.5 32.5 54.5 29.5C51 34 46 37 40.5 38C42 35 42.5 32.5 42 29.5C37 35.5 33.5 43 32.4 53z"
      locks="M54.5 29.5C51 34 46 37 40.5 38C46 34 50 29 51 24zM63 31C61 34.5 58 37 54.5 38C58.5 34 60 29.5 59.5 25zM42 29.5C37 35.5 33.5 43 32.4 53C31 43 33 33 38 26z"
      glow="M36.5 23Q41 15.5 48.5 15L47 18L44.5 17.5L42.5 20.5L40.5 19.5L39.5 23zM52 15Q59 16 63 22L60.5 21L58.5 18.5L56 19.5z"
      shoes={{ base: "#f3e8e4", shade: "#d99a9a", line: "#5a3b3b" }}
      arm={{ base: "#efe0c4", shade: "#d2ba8f", line: "#6e5733" }}
      legs={<><path d={LEG.l} fill="#4b526e" stroke="#23273a" strokeWidth="0.7" /><path d="M42.4 92L42 116L43.2 141H45L44.4 116L45.5 96z" fill="#363c55" /></>}
      wear={<>
        <path d="M44.5 62.5L39 66L36.5 99Q43 103 50 103T63.5 99L61 66L55.5 62.5Q50 67 44.5 62.5z" fill="#efe0c4" stroke="#6e5733" strokeWidth="0.7" /><path d="M56 70Q59 86 55 102.7Q60 102 63.5 99L61 66z" fill="#d2ba8f" />
        <path d="M37 95L36.5 99Q43 103 50 103T63.5 99L63 95Q50 101 37 95z" fill="#d2ba8f" stroke="#6e5733" strokeWidth="0.5" /><path d="M43.5 62.5Q50 60 56.5 62.5L57.5 66.5Q50 71.5 42.5 66.5z" fill="#efe0c4" stroke="#6e5733" strokeWidth="0.7" /><path d="M46 74v14M50 75v14M54 74v14" stroke="#d2ba8f" strokeWidth="1" />
      </>}
      inHand={<g><path d="M57 88.5H66.5V96.5Q66.5 99 64 99H59.5Q57 99 57 96.5z" fill="#6fb3c9" stroke="#1f4b5a" strokeWidth="0.7" /><path d="M66.5 90.5Q70.5 90.5 70 94T66.5 96.5" fill="none" stroke="#1f4b5a" strokeWidth="1.1" /><path d="M57 88.5H66.5V90.5H57z" fill="#4a2f22" /><path d="M60 86q-1.5 -2.5 0 -4.5M63.5 86q-1.5 -2.5 0 -4.5" fill="none" stroke="#fff" strokeWidth="0.8" opacity="0.8" /></g>}
      extra={<g fill="#fff" fillOpacity="0.12" stroke="#2f2233" strokeWidth="0.85"><circle cx="42" cy="42" r="7" /><circle cx="58" cy="42" r="7" /><path d="M49 41.5q1 -1 2 0" fill="none" /></g>}
      phones
    />
  ),
  // Kage: a high ponytail, a long red scarf, and a record for a throwing star.
  ninja: (g) => (
    <Person
      g={g}
      hair={{ base: "#3a435e", shade: "#222a40", line: "#0d111d", shine: "#93a6d6" }}
      iris={["#7a0f2b", "#ff8873"]}
      tall={0.92}
      back={<>
        <path d="M58 9C70 -4 88 4 88 24C88 40 80 50 86 70C76 64 72 54 73 42C70 50 70 56 72 62C64 52 66 38 70 28C72 18 66 13 58 14z" fill="#3a435e" stroke="#0d111d" strokeWidth="0.75" /><path d="M88 24C88 40 80 50 86 70C76 64 72 54 73 42C75 32 80 26 79 14C85 16 88 20 88 24z" fill="#222a40" /><path d="M72 7Q80 10 80 20" fill="none" stroke="#93a6d6" strokeWidth="1.1" />
        <path d="M46 62C34 58 28 68 16 62C16 68 8 70 4 78C12 77 14 82 22 80C20 85 14 87 13 93C26 90 36 80 46 71z" fill="#dc3049" stroke="#5e0c1c" strokeWidth="0.75" /><path d="M22 80C20 85 14 87 13 93C26 90 36 80 46 71L44 67C36 74 30 78 22 80z" fill="#a31a33" />
      </>}
      fringe="M32.6 46C28 25 35 7 50 7C65 7 72 25 67.4 46C66.8 40 65.5 35 63.5 30.5L60.5 38.5C60 34 58.5 30 56 26.5L49.5 39.5C49.5 34 48.5 30 46.5 26C43.5 31.5 40 35.5 36 38C37 35 37.5 32.5 37.5 30C35 35 33.4 40 32.6 46z"
      locks="M56 26.5L49.5 39.5C52 33 52.5 27 51 20zM46.5 26C43.5 31.5 40 35.5 36 38C40 33 42 28 42.5 22zM63.5 30.5L60.5 38.5C61.5 33 61 28 59 23z"
      glow="M36.5 21Q41 14 48 13.5L46.5 17L44 16L42.5 19.5L40.5 18L39 21.5zM51 13.5Q58 14 62.5 20.5L60 19.5L58 17L56 18L54 16z"
      shoes={{ base: "#222a40", shade: "#dc3049", line: "#0a0d16" }}
      arm={{ base: "#303953", shade: "#1f263a", line: "#0d111d" }}
      legs={<><path d={LEG.l} fill="#303953" stroke="#0d111d" strokeWidth="0.7" /><path d="M42 118L48.7 118L47.8 138H43z" fill="#c9cfdf" stroke="#0d111d" strokeWidth="0.5" /><path d="M42.1 122L48.5 124M42.3 127L48.3 129M42.6 132L48.1 134" stroke="#7d87a3" strokeWidth="0.7" /></>}
      wear={<>
        <path d="M44.5 62.5L40 65.5L42 84L38.5 101L47 103L50 96L53 103L61.5 101L58 84L60 65.5L55.5 62.5z" fill="#303953" stroke="#0d111d" strokeWidth="0.7" /><path d="M55 70L55.5 86L57 101.8L61.5 101L58 84L60 65.5zM46 88L44 102.3L47 103L50 96z" fill="#1f263a" />
        <path d="M43 65L55 84M57 65L45 84" stroke="#8d9abf" strokeWidth="1.1" /><path d="M41.6 81H58.4L58.8 86.5H41.2z" fill="#dc3049" stroke="#5e0c1c" strokeWidth="0.6" /><path d="M56 86.5L61 97L57.5 96L56 99L53 86.5z" fill="#a31a33" stroke="#5e0c1c" strokeWidth="0.5" />
        <path d="M40.5 62Q50 56 59.5 62Q62.5 67 58.5 70Q50 74.5 41.5 70Q37.5 67 40.5 62z" fill="#dc3049" stroke="#5e0c1c" strokeWidth="0.75" /><path d="M40 66Q50 72 60 66Q60.5 68.5 58.5 70Q50 74.5 41.5 70Q39.5 68.5 40 66z" fill="#a31a33" />
      </>}
      inHand={<g><circle cx="63" cy="100" r="7.5" fill="#17151d" stroke="#000" strokeWidth="0.5" /><path d="M58 97.5A5.6 5.6 0 0163 94.4M68 102.5A5.6 5.6 0 0163 105.6" fill="none" stroke="#fff" strokeWidth="0.7" opacity="0.6" /><circle cx="63" cy="100" r="2.8" fill="var(--pet-c, #ff5c7a)" /><circle cx="63" cy="100" r="0.6" fill="#fff" /></g>}
      extra={<path d="M57 10.5L62 6.5L64.5 11L60 15z" fill="#dc3049" stroke="#5e0c1c" strokeWidth="0.6" />}
    />
  ),
  cat: (g) => (
    <Figure
      front
      back={<Part j="tail" at={[66, 110]}><g transform="translate(0 -25)"><path d="M64 137C84 141 92 124 86 108C83 99 74 100 76 106C82 118 76 127 63 127z" fill="#f5a04a" stroke="#6b3410" strokeWidth="0.8" /><path d="M86 108C83 99 74 100 76 106Q78 110 78.5 113L87.5 114Q87.2 111 86 108z" fill="#fff4e4" stroke="#6b3410" strokeWidth="0.6" /></g></Part>}
      legs={<><Part j="legL" at={[41, 114]}><g transform="translate(0 -25)"><path d="M34 146.4Q31.5 140 37 138.5H46Q49.5 140 48.5 146.4z" fill="#fff4e4" stroke="#6b3410" strokeWidth="0.8" /><path d="M39 146v-3M43 146v-3" stroke="#6b3410" strokeWidth="0.6" /></g></Part><Part j="legR" at={[59, 114]}><g transform="translate(0 -25)"><path d="M66 146.4Q68.5 140 63 138.5H54Q50.5 140 51.5 146.4z" fill="#fff4e4" stroke="#6b3410" strokeWidth="0.8" /><path d="M57 146v-3M61 146v-3" stroke="#6b3410" strokeWidth="0.6" /></g></Part></>}
    >
      <Part><g transform="translate(0 -25)"><path d="M36 92C31 108 30 128 33 143H67C70 128 69 108 64 92z" fill="#f5a04a" stroke="#6b3410" strokeWidth="0.8" /><path d="M57 96C62 112 62 130 60 143H67C70 128 69 108 64 92z" fill="#d87d2b" /><path d="M42 95C39 106 42 118 50 120C58 118 61 106 58 95z" fill="#fff4e4" /></g></Part>
      <Part j="armL" at={[41, 75]}><g transform="translate(0 -25)"><path d="M39 98L36 124Q36 128 40 128T44.5 124L46 102z" fill="#f5a04a" stroke="#6b3410" strokeWidth="0.7" /><path d="M36.2 121Q36 128 40 128T44.7 121z" fill="#fff4e4" /></g></Part>
      <Part><g transform="translate(0 -25)"><path d="M36 92Q50 101 64 92L65 96.5Q50 106 35 96.5z" fill="var(--pet-c, #e2445c)" stroke={LINE} strokeWidth="0.6" /><circle cx="50" cy="103" r="3" fill="#ffd257" stroke="#6b4a0c" strokeWidth="0.7" /><path d="M48 103h4" stroke="#6b4a0c" strokeWidth="0.6" /></g></Part>
      <Part j="head" at={[50, 68]}><g transform="translate(0 -25)"><path d="M27 66L23 39Q24 36.5 27 38L43 50zM73 66L77 39Q76 36.5 73 38L57 50z" fill="#f5a04a" stroke="#6b3410" strokeWidth="0.8" /><path d="M29 58L26.5 43L37 51zM71 58L73.5 43L63 51z" fill="#ffb3ad" />
        <path d="M50 46C66 46 77 56 77 70C77 76 81 78 79 82L74 83C70 92 60 96 50 96S30 92 26 83L21 82C19 78 23 76 23 70C23 56 34 46 50 46z" fill="#f5a04a" stroke="#6b3410" strokeWidth="0.8" />
        <path d="M50 46L47.5 58L45 50L42 57L40.5 48zM50 46L52.5 58L55 50L58 57L59.5 48zM23.5 71L31 72.5L24 75zM76.5 71L69 72.5L76 75z" fill="#c2661c" /><path d="M50 77C60 77 66 82 64 88C60 94 55 96 50 96S40 94 36 88C34 82 40 77 50 77z" fill="#fff4e4" />
        <g transform="translate(50 71) scale(1.24) translate(-50 -41.5)"><Face g={g} iris={["#1c6a4a", "#c5f06e"]} at={[50, 41.5, 10]} lips={11.4} /></g>
        <path d="M47.8 79.5Q50 78.5 52.2 79.5L50 82z" fill="#d9566f" stroke={LINE} strokeWidth="0.5" /><path d="M29 82L17 80M29 85L18 87M71 82L83 80M71 85L82 87" stroke="#fff" strokeWidth="0.7" opacity="0.9" />
        <g transform="translate(0 33)"><Headphones wide={28} top={10} y={40} /></g></g></Part>
      <Part j="armR" at={[59, 75]}><g transform="translate(0 -25)"><path d="M61 98L64 124Q64 128 60 128T55.5 124L54 102z" fill="#f5a04a" stroke="#6b3410" strokeWidth="0.7" /><path d="M63.8 121Q64 128 60 128T55.3 121z" fill="#fff4e4" /></g></Part>
    </Figure>
  ),
  ghost: (g) => (
    <Figure legs={null}>
      <Part><g transform="translate(0 -25)"><path d="M50 44C68 44 78 58 78 78C78 98 82 112 88 126C82 126 78 124 75 120C75 130 72 138 67 144C64 140 62 136 61 130C58 138 54 143 48 147C46 142 45 137 45 131C41 136 36 139 30 140C31 134 30 129 28 124C24 127 19 128 14 126C20 114 22 98 22 78C22 58 32 44 50 44z" fill="#f4f0ff" stroke="#57469a" strokeWidth="0.85" />
      <path d="M66 50C74 57 78 67 78 78C78 98 82 112 88 126C82 126 78 124 75 120C75 130 72 138 67 144C64 140 62 136 61 130C58 138 54 143 48 147C56 134 68 116 69 90C70 74 70 60 66 50z" fill="#c3b5f5" />
      <path d="M30 62Q34 52 43 49.5" fill="none" stroke="#fff" strokeWidth="2.6" /><path d="M36 108Q38 116 36 124M50 112Q51 122 49 130" fill="none" stroke="#a898e6" strokeWidth="0.8" /></g></Part>
      <Part j="armL" at={[27, 68]}><g transform="translate(0 -25)"><path d="M25 88C16 86 10 92 11 99C16 98 18 101 23 101C27 101 29 97 29 94z" fill="#f4f0ff" stroke="#57469a" strokeWidth="0.8" /></g></Part>
      <Part j="head" at={[50, 60]}><g transform="translate(0 -25)"><g transform="translate(50 74) scale(1.32) translate(-50 -41.5)"><Face g={g} iris={["#3a2390", "#9fd0ff"]} at={[50, 41.5, 9.6]} lips={11.4} /></g><g transform="translate(0 33)"><Headphones wide={28.5} top={9} y={42} /></g></g></Part>
      <Part j="armR" at={[73, 68]}><g transform="translate(0 -25)"><path d="M75 88C84 86 90 92 89 99C84 98 82 101 77 101C73 101 71 97 71 94z" fill="#dcd2fb" stroke="#57469a" strokeWidth="0.8" /></g></Part>
    </Figure>
  ),
};

export function PetArt({ pet }: { pet: Pet }) {
  const g = useId();
  return pet === "off" ? null : <span className="pet-art" aria-hidden="true">{ART[pet](g)}</span>;
}
