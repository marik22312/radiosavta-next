import React, { useEffect, useRef, useState } from "react";
import cn from "classnames";
import styles from "./Equalizer.module.css";
import {
  BAR_COUNT,
  subscribeAvailability,
  subscribeLevels,
} from "./liveAnalyser";

const prefersReducedMotion = () =>
  typeof window !== "undefined" &&
  !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

// Four-bar equalizer. Size it from the parent's className by setting
// --eq-height, --eq-bar and --eq-gap.
//
// The bars follow the live stream through the shared analyser (MAR-71). When
// analysis isn't available they fall back to the looping CSS animation, and
// with reduced motion they hold still either way.
export const Equalizer: React.FC<{ className?: string }> = ({ className }) => {
  const barsRef = useRef<Array<HTMLSpanElement | null>>([]);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const bars = barsRef.current;
    let isLive = false;

    const unsubscribeAvailability = subscribeAvailability((available) => {
      isLive = available;
      setLive(available);
      // Hand the bars back to the CSS animation.
      if (!available)
        bars.forEach((bar) => bar?.style.removeProperty("transform"));
    });
    // Stays subscribed while unavailable too, so the shared loop keeps
    // reading and notices when the audio comes back.
    const unsubscribeLevels = subscribeLevels((levels) => {
      if (!isLive) return;
      for (let i = 0; i < BAR_COUNT; i++) {
        const bar = bars[i];
        if (bar) bar.style.transform = `scaleY(${levels[i].toFixed(3)})`;
      }
    });

    return () => {
      unsubscribeAvailability();
      unsubscribeLevels();
    };
  }, []);

  return (
    <div
      className={cn(styles.eq, { [styles.live]: live }, className)}
      aria-hidden="true"
    >
      {Array.from({ length: BAR_COUNT }, (_, i) => (
        <span
          key={i}
          ref={(el) => {
            barsRef.current[i] = el;
          }}
        />
      ))}
    </div>
  );
};
