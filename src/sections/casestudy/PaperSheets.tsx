import React, { useRef } from "react";
import { motion, useScroll, useSpring, useTransform } from "framer-motion";

const SHEET = "absolute left-0 top-0 w-full aspect-[612/792] rounded-[3px] shadow-2xl";

// The paper itself, two of its pages lying on the desk: they come up to face
// you and fan out as they scroll into view, and open the PDF. `container` is
// the case study's own scroller.
const PaperSheets = ({ pages, href, container }: { pages: [string, string]; href: string; container: React.RefObject<HTMLDivElement | null> }) => {
  const box = useRef<HTMLAnchorElement>(null);
  const { scrollYProgress } = useScroll({ container, target: box, offset: ["start end", "center center"] });
  const open = useSpring(scrollYProgress, { stiffness: 140, damping: 30, mass: 0.4 });
  const rotateX = useTransform(open, [0, 1], [46, 0]);
  const front = useTransform(open, [0, 1], [0, -4]);
  const back = useTransform(open, [0, 1], [0, 7]);
  const aside = useTransform(open, [0, 1], ["0%", "44%"]);

  return (
    <div className="[perspective:1600px] lg:flex lg:justify-center">
      <motion.a
        ref={box}
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label="Open the paper (PDF)"
        data-cursor="Read"
        style={{ rotateX, transformOrigin: "50% 100%" }}
        className="group relative block w-[62%] max-w-[25rem] aspect-[612/792] lg:-translate-x-[18%]"
      >
        <motion.img src={pages[1]} alt="" loading="lazy" style={{ rotate: back, x: aside, y: "3%" }} className={SHEET} />
        <motion.img src={pages[0]} alt="" loading="lazy" style={{ rotate: front }} className={SHEET} />
      </motion.a>
    </div>
  );
};

export default PaperSheets;
