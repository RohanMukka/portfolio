import React from "react";
import { motion, useTransform, type MotionStyle, type MotionValue } from "framer-motion";
import { skillGroups } from "../../data/skills";

// [Name|label] marks a technology (Name must match data/skills.ts); anything
// after the closing bracket up to a space, like a comma, sticks to it.
const TEXT =
  "I write [Python], [Java], [TypeScript] and [C++], build interfaces with [React.js|React] and [Next.js], " +
  "and back them with [FastAPI], [Node.js], [Kafka] and [SQL]. I ship on [Docker], [Kubernetes], [AWS] and [Google Cloud], " +
  "automate with [Airflow] and [GitHub], and train models with [PyTorch], [TensorFlow] and [Scikit-learn|scikit-learn] — " +
  "mostly around [NLP], [Gen AI] and [AI Infra|AI infrastructure].";

const ICONS = new Map(skillGroups.flatMap((g) => g.items.map((i) => [i.name, i.icon] as const)));

type Unit = { text: string; trail: string; tech?: string };

const UNITS: Unit[] = [...TEXT.matchAll(/\[([^\]]+)\]([^\s[]*)|(\S+)/g)].map((m) => {
  if (m[3]) return { text: m[3], trail: "" };
  const [name, label] = m[1].split("|");
  return { text: label ?? name, trail: m[2], tech: name };
});

// A word's colour as it paints (--paint 0 → 1).
const PAINTED = "color-mix(in srgb, var(--text-primary) calc(var(--paint) * 100%), var(--text-tertiary))";

// The sentence as plain text, for screen readers.
const PLAIN = UNITS.map((u) => u.text + u.trail).join(" ");

// How far through the painting (0 → 1) a technology lights up.
export const paintedAt = (tech: string) => (UNITS.findIndex((u) => u.tech === tech) + 1) / UNITS.length;

const Word = ({ unit, index, total, progress }: { unit: Unit; index: number; total: number; progress: MotionValue<number> }) => {
  // Each word paints during its own slice of the painting, from the page's
  // quietest text colour (still readable: 4.8:1 or better) to full colour.
  const paint = useTransform(progress, [index / total, (index + 1) / total], [0, 1]);
  const icon = unit.tech ? ICONS.get(unit.tech) : undefined;

  return (
    <>
      <motion.span style={{ "--paint": paint, color: PAINTED } as MotionStyle} data-tool={unit.tech} className={unit.tech ? "relative group inline-block" : "inline"} aria-hidden="true">
        {unit.tech ? (
          <>
            <span className="font-extrabold underline decoration-accent/60 decoration-2 underline-offset-[0.18em] cursor-default">
              {unit.text}
            </span>
            {/* On paper in both themes, so dark brand logos (GitHub, Next.js) still read. */}
            {icon && (
              <span className="pointer-events-none absolute left-1/2 bottom-full mb-3 -translate-x-1/2 translate-y-1 opacity-0 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-200 p-2.5 rounded-xl bg-[#fbfaf6] shadow-xl border border-glass-border">
                <img src={icon} alt="" loading="lazy" decoding="async" className="block w-9 h-9 object-contain" />
              </span>
            )}
          </>
        ) : (
          unit.text
        )}
        {unit.trail}
      </motion.span>{" "}
    </>
  );
};

// The stack as one sentence in your own voice. Words fill in from quiet to
// full colour as `progress` runs 0 → 1; hovering a technology shows its logo.
// Screen readers get the plain sentence instead of the painted words.
const Sentence = ({ progress }: { progress: MotionValue<number> }) => (
  <p data-stage-safe className="font-display font-semibold text-[clamp(1.6rem,min(2.9vw,5.6vh),3.25rem)] leading-[1.18] tracking-[-0.03em] text-primary-text">
    <span className="sr-only">{PLAIN}</span>
    {UNITS.map((u, i) => (
      <React.Fragment key={i}>
        <Word unit={u} index={i} total={UNITS.length} progress={progress} />
      </React.Fragment>
    ))}
  </p>
);

// A compact full list after the sentence, for anyone scanning for a keyword.
export const SkillGroups = () => (
  <div className="grid grid-cols-2 md:grid-cols-3 gap-x-10 gap-y-8 border-t border-primary-text/10 pt-10">
    {skillGroups.map((g) => (
      <div key={g.category}>
        <h3 className="hud text-accent mb-3">{g.category}</h3>
        <p className="text-sm text-primary-secondary leading-relaxed">{g.items.map((i) => i.name).join("\u00a0· ")}</p>
      </div>
    ))}
  </div>
);

export default Sentence;
