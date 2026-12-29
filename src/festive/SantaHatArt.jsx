import React from "react";
import "./festive.css";

// The Santa hat artwork (viewBox 0 0 64 56): a red cone that flops over to
// the right with a pom-pom, and a fluffy fur brim along y 39–51. The cone
// sways; passing a new `wiggle` value restarts a wiggle. `mirror` flops it left.
export default function SantaHatArt({ wiggle = 0, reducedMotion = false, mirror = false }) {
  const cone = reducedMotion ? undefined : wiggle ? "santa-hat-wiggle" : "santa-hat-sway";
  return (
    <g transform={mirror ? "translate(64 0) scale(-1 1)" : undefined}>
      <g key={wiggle} className={cone}>
        <path d="M6 44 Q12 20 32 11 Q48 4 57 21 L51 25 Q46 17 40 20 Q46 31 50 44 Z" fill="#C62E2E" />
        <path d="M40 20 Q46 31 50 44 L42 44 Q40 30 36 22 Z" fill="#9E2323" opacity="0.55" />
        <path d="M32 11 Q48 4 57 21 L54 22 Q46 10 34 13 Z" fill="#E04848" opacity="0.6" />
        <circle cx="56" cy="24" r="6.2" fill="#FBF8F2" />
        <circle cx="54.2" cy="22.3" r="2.2" fill="#FFFFFF" />
        <circle cx="57.5" cy="26" r="3" fill="#E9E1D5" opacity="0.6" />
      </g>
      <rect x="1.5" y="39" width="53" height="12" rx="6" fill="#FBF8F2" />
      <g fill="#FBF8F2">
        <circle cx="6" cy="40" r="3.4" /><circle cx="14" cy="38.8" r="3.4" /><circle cx="23" cy="38.4" r="3.4" />
        <circle cx="32" cy="38.6" r="3.4" /><circle cx="41" cy="39" r="3.4" /><circle cx="50" cy="40" r="3.4" />
      </g>
      <rect x="3" y="46" width="50" height="4.5" rx="2.2" fill="#E9E1D5" opacity="0.7" />
    </g>
  );
}
