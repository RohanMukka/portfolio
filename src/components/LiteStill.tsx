import React, { lazy, Suspense } from "react";
import { isSoftwareRendering } from "../lib/rendering";

export type LiteShapeName = "network" | "rings" | "crystal" | "ring";

const LiteShape = lazy(() => import("./LiteShape"));

// A still of a section's 3D shape, for machines without a graphics card;
// nothing where the 3D stage draws it. Its script loads only there.
const LiteStill = ({ shape, className }: { shape: LiteShapeName; className: string }) =>
  isSoftwareRendering() ? (
    <div className={`pointer-events-none ${className}`} aria-hidden="true">
      <Suspense fallback={null}>
        <LiteShape shape={shape} />
      </Suspense>
    </div>
  ) : null;

export default LiteStill;
