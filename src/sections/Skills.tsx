import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { useScroll, useTransform } from 'framer-motion';
import LiteStill from '../components/LiteStill';
import SectionHeader from '../components/SectionHeader';
import { LG } from '../lib/breakpoints';
import { isSoftwareRendering } from '../lib/rendering';
import { useMedia } from '../lib/useMedia';
import Sentence, { paintedAt } from './skills/Sentence';
import UsedIn from './skills/UsedIn';
import { stageState } from '../stage/store';
import { PAGE } from '../lib/layout';

const Tower = lazy(() => import('./skills/Tower'));

// The sentence paints over this stretch of the pinned scene's scroll.
const PAINT = [0.06, 0.86];
/** Where in that scroll a tool's word is painted. */
const litAt = (tool: string) => PAINT[0] + paintedAt(tool) * (PAINT[1] - PAINT[0]);

// The stack's layers, top to bottom, and the tool in the sentence whose
// lighting up brings each one in: a floor of the tower, or on a phone a ring
// of the 3D stage's. The top one is there from the start.
const LAYER_TOOLS = ['FastAPI', 'Docker', 'PyTorch'];
stageState.layerAt = [-1, ...LAYER_TOOLS.map(litAt)];

const Skills = () => {
  const sceneRef = useRef<HTMLDivElement>(null);
  const { scrollYProgress } = useScroll({ target: sceneRef, offset: ['start start', 'end end'] });
  const paint = useTransform(scrollYProgress, PAINT, [0, 1]);
  const wide = useMedia(`(min-width: ${LG}px)`);
  // The tower is made once the visitor is on the way.
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!sceneRef.current || isSoftwareRendering()) return;
    const watch = new IntersectionObserver(([entry]) => entry.isIntersecting && setNear(true), { rootMargin: '1800px 0px' });
    watch.observe(sceneRef.current);
    return () => watch.disconnect();
  }, []);

  return (
    <section id="skills" data-chapter="skills" className="relative pt-20 md:pt-24">
      <div className={PAGE}>
        <SectionHeader index="03" label="Skills" title={"What I\n*build with*"} />
      </div>

      {/* The sentence holds still while it paints; the stack beside it
          builds a layer each time a layer's tool lights up. */}
      <div ref={sceneRef} data-progress="skills" className="relative h-[230vh]">
        <div className="sticky top-0 h-[100dvh] flex items-center">
          <div className={`${PAGE} flex items-center justify-between`}>
            <div className="lg:w-[62%]">
              <Sentence progress={paint} />
            </div>
            <LiteStill shape="rings" className="hidden lg:block w-[34%]" />
          </div>
          {/* From the sentence's end to the window's edge. */}
          {near && wide && (
            <div className="absolute inset-y-0 right-0 left-[calc(50%+min(50vw,36rem)*0.24)]">
              <Suspense fallback={null}>
                <Tower progress={scrollYProgress} litAt={litAt} />
              </Suspense>
            </div>
          )}
        </div>
      </div>

      <div className={`${PAGE} pb-16`}>
        <UsedIn />
      </div>
    </section>
  );
};

export default Skills;
