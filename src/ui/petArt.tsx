// The pets' drawings, 100 x 104. They share one body plan, so blinking, walking, sleeping and
// headphones work the same for all of them; each adds its own ears, face and tail.

import { useId, type ReactNode } from "react";
import type { Pet } from "../theme/settings";

const INK = "#2b2230";

type Coat = { light: string; base: string; dark: string; belly: string };

/** Soft light from the top left, on every round shape. */
const Shade = ({ id, light, base, dark }: { id: string } & Omit<Coat, "belly">) => (
  <radialGradient id={id} cx="0.4" cy="0.2" r="1.05">
    <stop offset="0" stopColor={light} />
    <stop offset="0.52" stopColor={base} />
    <stop offset="1" stopColor={dark} />
  </radialGradient>
);

const Eyes = ({ y = 43, gap = 13, color = INK, s = 1 }: { y?: number; gap?: number; color?: string; s?: number }) => (
  <>
    <g className="eyes">
      {[50 - gap, 50 + gap].map((x) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx={4.9 * s} ry={6 * s} fill={color} />
          <circle cx={x - 1.5 * s} cy={y - 2.3 * s} r={2 * s} fill="#fff" />
          <circle cx={x + 1.7 * s} cy={y + 2.6 * s} r={1 * s} fill="#fff" opacity="0.75" />
        </g>
      ))}
    </g>
    <path className="shut" d={`M${50 - gap - 5} ${y}q5 4.6 10 0M${50 + gap - 5} ${y}q5 4.6 10 0`} fill="none" stroke={color} strokeWidth="2.4" strokeLinecap="round" />
  </>
);
const Cheeks = ({ y = 52, gap = 20.5 }: { y?: number; gap?: number }) => (
  <g fill="#ff7f96" opacity="0.5"><ellipse cx={50 - gap} cy={y} rx="4.6" ry="2.9" /><ellipse cx={50 + gap} cy={y} rx="4.6" ry="2.9" /></g>
);
/** Closed, or open while it sings: CSS swaps the two. */
const Mouth = ({ y = 53 }: { y?: number }) => (
  <>
    <path className="hum" d={`M45.6 ${y}q2.2 3.2 4.4 0q2.2 3.2 4.4 0`} fill="none" stroke={INK} strokeWidth="1.9" strokeLinecap="round" />
    <g className="ah"><ellipse cx="50" cy={y + 4} rx="4.6" ry="5" fill={INK} /><ellipse cx="50" cy={y + 6.6} rx="2.8" ry="1.9" fill="#ff7f96" /></g>
  </>
);
const Nose = ({ y = 49.5, fill = "#e0607a" }: { y?: number; fill?: string }) => <path d={`M47 ${y}q3 -1.6 6 0q-0.5 3 -3 3.6q-2.5 -0.6 -3 -3.6z`} fill={fill} />;

const Headphones = () => (
  <g className="phones">
    <path d="M18.5 42C17 4 83 4 81.5 42" fill="none" stroke="#2d2f3a" strokeWidth="4.6" strokeLinecap="round" />
    <path d="M22 28C30 9 70 9 78 28" fill="none" stroke="#5b5f73" strokeWidth="1.4" strokeLinecap="round" />
    <rect x="12" y="34" width="11" height="19" rx="5.5" fill="var(--pet-c, #ff5c7a)" /><rect x="77" y="34" width="11" height="19" rx="5.5" fill="var(--pet-c, #ff5c7a)" />
    <rect x="14" y="37" width="3" height="9" rx="1.5" fill="#fff" opacity="0.5" /><rect x="79" y="37" width="3" height="9" rx="1.5" fill="#fff" opacity="0.5" />
  </g>
);

type Parts = {
  coat: Coat;
  tail?: ReactNode;
  ears: ReactNode; // behind the head
  mark?: ReactNode; // on the fur, under the face
  face: ReactNode;
  wear?: ReactNode; // over the body
  paws?: string;
  arms?: string;
  body?: string;
};

function Animal({ g, coat, tail, ears, mark, face, wear, paws, arms, body }: Parts & { g: string }) {
  const fur = `url(#${g}f)`;
  return (
    <>
      <defs><Shade id={`${g}f`} {...coat} /></defs>
      {tail && <g className="tail">{tail}</g>}
      <g className="foot l"><ellipse cx="40" cy="97" rx="9" ry="5.5" fill={paws ?? coat.base} /></g>
      <g className="foot r"><ellipse cx="60" cy="97" rx="9" ry="5.5" fill={paws ?? coat.base} /></g>
      <path d="M50 58C66 58 71 74 70 85C69 95 60 98 50 98S31 95 30 85C29 74 34 58 50 58z" fill={body ?? fur} />
      <path d="M50 68C59 68 62 77 61 85C60 92 56 94.5 50 94.5S40 92 39 85C38 77 41 68 50 68z" fill={coat.belly} />
      <g className="arm l"><ellipse cx="32.5" cy="77" rx="5" ry="9.5" transform="rotate(20 32.5 77)" fill={arms ?? coat.base} /></g>
      <g className="arm r"><ellipse cx="67.5" cy="77" rx="5" ry="9.5" transform="rotate(-20 67.5 77)" fill={arms ?? coat.base} /></g>
      {wear}
      <g className="head">
        <g className="ears">{ears}</g>
        <path d="M50 14C71 14 82 27 82 43C82 59 69 68 50 68S18 59 18 43C18 27 29 14 50 14z" fill={fur} />
        {mark}
        {face}
        <Headphones />
      </g>
    </>
  );
}

const ART: Record<Exclude<Pet, "off">, (g: string) => ReactNode> = {
  // The app's own: the record from the Kairos logo, with a face on its label.
  kai: (g) => (
    <>
      <defs>
        <linearGradient id={`${g}l`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#8a5cff" /><stop offset="0.55" stopColor="#ff5a9d" /><stop offset="1" stopColor="#ffa64d" /></linearGradient>
        <radialGradient id={`${g}d`} cx="0.36" cy="0.26" r="0.9"><stop offset="0" stopColor="#4a4456" /><stop offset="0.6" stopColor="#25212d" /><stop offset="1" stopColor="#141118" /></radialGradient>
      </defs>
      <g className="foot l"><path d="M41 76V95" stroke="#6d6480" strokeWidth="6" strokeLinecap="round" /><ellipse cx="39" cy="97" rx="9" ry="5" fill="var(--pet-c, #ff5c7a)" /></g>
      <g className="foot r"><path d="M59 76V95" stroke="#6d6480" strokeWidth="6" strokeLinecap="round" /><ellipse cx="61" cy="97" rx="9" ry="5" fill="var(--pet-c, #ff5c7a)" /></g>
      <g className="arm l"><path d="M21 62Q10 68 11 78" fill="none" stroke="#6d6480" strokeWidth="6" strokeLinecap="round" /><circle cx="11" cy="79" r="4.6" fill="#fff" /></g>
      <g className="arm r"><path d="M79 62Q90 68 89 78" fill="none" stroke="#6d6480" strokeWidth="6" strokeLinecap="round" /><circle cx="89" cy="79" r="4.6" fill="#fff" /></g>
      <g className="head">
        <circle cx="50" cy="45" r="37" fill={`url(#${g}d)`} />
        <g fill="none" stroke="#fff"><circle cx="50" cy="45" r="33.5" opacity="0.1" /><circle cx="50" cy="45" r="30" opacity="0.08" /><circle cx="50" cy="45" r="36.4" opacity="0.16" strokeWidth="1.2" />
          <path d="M22 31A31.5 31.5 0 0137 16.5M78 59A31.5 31.5 0 0163 73.5" opacity="0.4" strokeWidth="3.4" strokeLinecap="round" /></g>
        <circle cx="50" cy="45" r="25" fill={`url(#${g}l)`} />
        <Eyes y={42} gap={11} s={1.05} /><Cheeks y={51} gap={16} /><Mouth y={51} />
        <g transform="translate(50 42) scale(1.14) translate(-50 -42)"><Headphones /></g>
      </g>
    </>
  ),
  cat: (g) => (
    <Animal
      g={g}
      coat={{ light: "#ffcb85", base: "#f6a549", dark: "#d97b2b", belly: "#fff3e0" }}
      paws="#fff3e0"
      tail={<><path d="M68 90C88 92 92 76 84 66" fill="none" stroke="#e8923a" strokeWidth="8" strokeLinecap="round" /><path d="M86.5 71Q86 68 84 66" fill="none" stroke="#fff3e0" strokeWidth="8" strokeLinecap="round" /></>}
      ears={<><path d="M19 38C17 22 18 10 22 7C27 6 37 13 42 20zM81 38C83 22 82 10 78 7C73 6 63 13 58 20z" fill="#eb963e" /><path d="M23.5 27C22.5 19 23 14 24.5 12.5C28 13 33 17 35 20zM76.5 27C77.5 19 77 14 75.5 12.5C72 13 67 17 65 20z" fill="#ffb3ad" /></>}
      mark={<><path d="M50 14.5V24M41 16L43 24M59 16L57 24M19 40L26 42M19 48L26 47.5M81 40L74 42M81 48L74 47.5" stroke="#cf6f22" strokeWidth="3.2" strokeLinecap="round" /><path d="M50 46C58 46 63 50 63 56C63 63 57 67.5 50 67.5S37 63 37 56C37 50 42 46 50 46z" fill="#fff3e0" /></>}
      face={<><Eyes /><Cheeks /><Nose /><Mouth /></>}
    />
  ),
  dog: (g) => (
    <Animal
      g={g}
      coat={{ light: "#fffaf1", base: "#f7e6cc", dark: "#dcb98d", belly: "#ffffff" }}
      tail={<path d="M68 88C80 88 86 80 84 72" fill="none" stroke="#a9693a" strokeWidth="8" strokeLinecap="round" />}
      ears={null}
      mark={<><path d="M52 15C70 14 82 26 81.5 42C78 55 66 56 59 50C52 43 50 26 52 15z" fill="#b9753f" /><path d="M50 44C60 44 65 49 65 55C65 63 58 67.5 50 67.5S35 63 35 55C35 49 40 44 50 44z" fill="#fff" /></>}
      face={<>
        <path className="flop l" d="M27 18C13 17 8 34 11 50C13 59 24 58 26 48C27 40 31 29 34 22z" fill="#8a5029" /><path className="flop r" d="M73 18C87 17 92 34 89 50C87 59 76 58 74 48C73 40 69 29 66 22z" fill="#8a5029" />
        <Eyes y={41} /><Cheeks y={51} gap={18} /><path d="M46.5 55.5h7v4a3.5 3.8 0 01-7 0z" fill="#f2738a" /><ellipse cx="50" cy="48.5" rx="4.8" ry="3.4" fill={INK} /><ellipse cx="48.5" cy="47.5" rx="1.5" ry="0.8" fill="#fff" opacity="0.7" /><Mouth y={54} />
      </>}
      wear={<><path d="M33 67Q50 77 67 67V73Q50 83 33 73z" fill="var(--pet-c, #e2445c)" /><circle cx="50" cy="80" r="4" fill="#ffd257" /><path d="M48 80h4" stroke="#b98a1c" strokeWidth="1.4" /></>}
    />
  ),
  bunny: (g) => (
    <Animal
      g={g}
      coat={{ light: "#ffffff", base: "#f3e9f2", dark: "#cdb6cf", belly: "#ffffff" }}
      tail={<circle cx="71" cy="88" r="7.5" fill="#fff" />}
      ears={<><path d="M37 26C27 14 24 -8 32 -11C41 -12 45 8 45 24z" fill="#eadcea" /><path d="M37.5 19C32 9 30 -3 33.5 -5C38 -5 40.5 8 41 19z" fill="#ffb1c6" /><g transform="translate(100 0) scale(-1 1) rotate(-5 37 24)"><path d="M37 26C27 14 24 -8 32 -11C41 -12 45 8 45 24z" fill="#eadcea" /><path d="M37.5 19C32 9 30 -3 33.5 -5C38 -5 40.5 8 41 19z" fill="#ffb1c6" /></g></>}
      face={<><Eyes y={44} /><Cheeks y={53} /><path d="M47.3 57h5.4v3.2a1 1 0 01-1 1h-3.4a1 1 0 01-1-1z" fill="#fff" stroke="#d9c6da" strokeWidth="0.7" /><Nose /><Mouth y={54} /></>}
      wear={<path d="M50 72C44 67 38 68 38 72S44 77 50 73C56 77 62 76 62 72S56 67 50 72z" fill="var(--pet-c, #8f7bea)" />}
    />
  ),
  fox: (g) => (
    <Animal
      g={g}
      coat={{ light: "#ffa45f", base: "#f0732e", dark: "#c44d16", belly: "#fff4e8" }}
      paws="#4a2a26"
      arms="#4a2a26"
      tail={<><path d="M64 92C78 100 97 90 94 70C93 62 87 58 85 60C86 72 78 78 66 80z" fill="#e5652a" /><path d="M94 70C93 62 87 58 85 60C85.5 65 84.5 68 82.5 71C86 74 91 74 94 72z" fill="#fff4e8" /></>}
      ears={<><path d="M18 40C12 22 13 7 17 3C24 4 38 13 44 21zM82 40C88 22 87 7 83 3C76 4 62 13 56 21z" fill="#e5652a" /><path d="M14 16C14 9 15 5 17 3C20 3.5 24 5.5 28 8zM86 16C86 9 85 5 83 3C80 3.5 76 5.5 72 8z" fill="#4a2a26" /><path d="M22 28C20 20 20 14 21 12C26 14 32 18 35 21zM78 28C80 20 80 14 79 12C74 14 68 18 65 21z" fill="#ffd9c2" /></>}
      mark={<path d="M18.5 47C27 43 37 46 43 49C46 46 54 46 57 49C63 46 73 43 81.5 47C79 60 67 68 50 68S21 60 18.5 47z" fill="#fff4e8" />}
      face={<><Eyes y={42} /><Cheeks y={54} /><ellipse cx="50" cy="50" rx="3.8" ry="2.7" fill={INK} /><Mouth y={54.5} /></>}
    />
  ),
  panda: (g) => (
    <Animal
      g={g}
      coat={{ light: "#ffffff", base: "#f6f4f2", dark: "#cfcac8", belly: "#ffffff" }}
      paws="#33323c"
      arms="#33323c"
      ears={<><circle cx="24" cy="19" r="10.5" fill="#33323c" /><circle cx="76" cy="19" r="10.5" fill="#33323c" /><circle cx="25" cy="20" r="5" fill="#56535f" /><circle cx="75" cy="20" r="5" fill="#56535f" /></>}
      mark={<><ellipse cx="36" cy="43" rx="9.5" ry="11" transform="rotate(28 36 43)" fill="#3b3944" /><ellipse cx="64" cy="43" rx="9.5" ry="11" transform="rotate(-28 64 43)" fill="#3b3944" /></>}
      face={<><g className="eyes" fill="#fff"><ellipse cx="37" cy="43" rx="5.6" ry="6.5" /><ellipse cx="63" cy="43" rx="5.6" ry="6.5" /></g><g className="on-dark"><Eyes s={0.9} /></g><Cheeks y={56} gap={21} /><ellipse cx="50" cy="51" rx="3.9" ry="2.7" fill={INK} /><Mouth y={55} /></>}
      wear={<><path d="M66 66C72 60 80 62 82 58C84 66 78 73 68 72z" fill="#5fb760" /><path d="M66 71L80 60" stroke="#3f8d45" strokeWidth="1.5" /></>}
    />
  ),
  penguin: (g) => (
    <>
      <defs><Shade id={`${g}f`} light="#5f7fb4" base="#34507f" dark="#1d2f52" /></defs>
      <g className="foot l"><path d="M31 97C31 91 48 91 48 97C48 101 31 101 31 97z" fill="#f79a2f" /></g>
      <g className="foot r"><path d="M52 97C52 91 69 91 69 97C69 101 52 101 52 97z" fill="#f79a2f" /></g>
      <g className="arm l"><path d="M24 56C12 64 10 80 14 86C21 84 27 76 28 66z" fill="#2a4270" /></g>
      <g className="arm r"><path d="M76 56C88 64 90 80 86 86C79 84 73 76 72 66z" fill="#2a4270" /></g>
      <path d="M50 12C74 12 82 32 81 58C80 84 70 97 50 97S20 84 19 58C18 32 26 12 50 12z" fill={`url(#${g}f)`} />
      <path d="M50 33C56 22 75 25 74 43C73 52 72 58 72 66C71 84 62 93 50 93S29 84 28 66C28 58 27 52 26 43C25 25 44 22 50 33z" fill="#fff" />
      <g className="head"><Eyes y={43} gap={12} /><Cheeks y={52} gap={18.5} /><g className="ah"><path d="M44.5 51C45 63 55 63 55.5 51z" fill="#7c2f1c" /><path d="M46.5 58Q50 62.5 53.5 58Q50 55.5 46.5 58z" fill="#ff8f86" /></g><path d="M43 49C46 45.5 54 45.5 57 49C55 54 52 56.5 50 56.5S45 54 43 49z" fill="#f79a2f" /><path d="M44 49.5Q50 52.5 56 49.5" fill="none" stroke="#cf7414" strokeWidth="1.3" /><Headphones /></g>
      <path d="M23 64Q50 77 77 64L78 71Q50 85 22 71z" fill="var(--pet-c, #ef5b6c)" /><path d="M60 74L71 72L74 88L64 90z" fill="var(--pet-c, #d94558)" /><path d="M65 87l1 5M69 86l1 5M73 85l1 5" stroke="var(--pet-c, #d94558)" strokeWidth="2" strokeLinecap="round" />
    </>
  ),
  ghost: (g) => (
    <>
      <defs><Shade id={`${g}f`} light="#ffffff" base="#efeaff" dark="#b9a9f2" /></defs>
      <g className="arm l"><path d="M22 60C12 58 7 66 11 71C16 75 24 71 26 66z" fill="#ddd4ff" /></g>
      <g className="arm r"><path d="M78 60C88 58 93 66 89 71C84 75 76 71 74 66z" fill="#ddd4ff" /></g>
      <path d="M50 11C71 11 82 27 82 47V88C82 98 75 98 71 91C68 86 63 86 60.5 91C57 98 53 100 50 95C47 100 43 98 39.5 91C37 86 32 86 29 91C25 98 18 98 18 88V47C18 27 29 11 50 11z" fill={`url(#${g}f)`} />
      <path d="M28 34C30 24 38 19 45 19" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
      <g className="head"><Eyes y={45} s={1.15} /><Cheeks y={55} gap={21.5} /><g className="ah oh"><ellipse cx="50" cy="58" rx="5.2" ry="6" fill={INK} /><ellipse cx="50" cy="61" rx="3.2" ry="2.2" fill="#ff7f96" /></g><Headphones /></g>
    </>
  ),
  robot: (g) => (
    <>
      <defs><Shade id={`${g}f`} light="#ffffff" base="#d5e0ef" dark="#94a8c6" /><linearGradient id={`${g}s`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1b2540" /><stop offset="1" stopColor="#2f3f66" /></linearGradient></defs>
      <g className="foot l"><rect x="32" y="90" width="15" height="11" rx="5" fill="#64769a" /></g>
      <g className="foot r"><rect x="53" y="90" width="15" height="11" rx="5" fill="#64769a" /></g>
      <g className="arm l"><rect x="20" y="68" width="10" height="20" rx="5" fill="#8ea2c2" transform="rotate(14 25 78)" /></g>
      <g className="arm r"><rect x="70" y="68" width="10" height="20" rx="5" fill="#8ea2c2" transform="rotate(-14 75 78)" /></g>
      <rect x="29" y="62" width="42" height="32" rx="12" fill={`url(#${g}f)`} />
      <path d="M50 85C43 80.5 41 77 43 74.5C45 72.5 48.5 73 50 76C51.5 73 55 72.5 57 74.5C59 77 57 80.5 50 85z" fill="var(--pet-c, #ff5c7a)" />
      <g className="head">
        <path d="M50 14V5" stroke="#7d90b1" strokeWidth="3" /><circle cx="50" cy="4" r="4.5" fill="#ffd257" />
        <rect x="16" y="14" width="68" height="51" rx="19" fill={`url(#${g}f)`} /><rect x="23" y="21" width="54" height="37" rx="14" fill={`url(#${g}s)`} />
        <path d="M29 31C30 27 33 25 37 25" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" opacity="0.4" />
        <Eyes y={38} color="#62f5cf" s={0.95} /><Cheeks y={47} gap={19} /><rect className="ah" x="44" y="45.5" width="12" height="9" rx="4" fill="#62f5cf" /><path className="hum" d="M44.5 47.5Q50 53 55.5 47.5" fill="none" stroke="#62f5cf" strokeWidth="2.2" strokeLinecap="round" /><g transform="translate(50 40) scale(1.1 1.12) translate(-50 -40)"><Headphones /></g>
      </g>
    </>
  ),
};

export function PetArt({ pet }: { pet: Pet }) {
  const g = useId();
  return pet === "off" ? null : <svg viewBox="0 -12 100 116" aria-hidden="true">{ART[pet](g)}</svg>;
}
