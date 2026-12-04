import React, { useEffect, useRef, useState } from "react";
import cn from "classnames";
import styles from "./Marquee.module.css";

// Reading pace of the slide, and how long the text rests at each end.
const SPEED_PX_PER_S = 30;
const PAUSE_MS = 2000;

const RTL_CHAR = /[֐-ࣿיִ-﷿ﹰ-﻿]/;
const LTR_CHAR = /[A-Za-zÀ-ɏͰ-ϿЀ-ӿ]/;

// The text's own direction, from its first strong character, so Hebrew and
// English titles both start from their beginning and slide toward their end.
const textDirection = (text: string): "rtl" | "ltr" => {
  for (const char of text) {
    if (RTL_CHAR.test(char)) return "rtl";
    if (LTR_CHAR.test(char)) return "ltr";
  }
  return "rtl";
};

interface MarqueeProps {
  text: string;
  className?: string;
}

// One line of text that slides back and forth when it's too long to fit,
// the way music players show long song names (MAR-60). Text that fits stays
// still. With reduced motion it's cut off with an ellipsis instead.
export const Marquee: React.FC<MarqueeProps> = ({ text, className }) => {
  const outerRef = useRef<HTMLSpanElement>(null);
  const innerRef = useRef<HTMLSpanElement>(null);
  const [overflow, setOverflow] = useState(0);
  const [reducedMotion, setReducedMotion] = useState(false);
  const dir = textDirection(text);

  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReducedMotion(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  // How far the text overflows its box, re-measured on resize.
  useEffect(() => {
    const outer = outerRef.current;
    const inner = innerRef.current;
    if (!outer || !inner) return;

    // Rect widths: the text's is its full length even while clipped, and a
    // translate doesn't change it. Sub-pixel differences don't count.
    const measure = () => {
      const excess =
        inner.getBoundingClientRect().width - outer.getBoundingClientRect().width;
      setOverflow(excess > 1 ? Math.ceil(excess) : 0);
    };
    measure();

    // The outer box resizes with the viewport. Inline text can't be
    // observed, so re-measure once web fonts have loaded too.
    const observer = new ResizeObserver(measure);
    observer.observe(outer);
    document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [text]);

  const scrolling = overflow > 0 && !reducedMotion;

  useEffect(() => {
    const inner = innerRef.current;
    if (!scrolling || !inner?.animate) return;

    const slideMs = (overflow / SPEED_PX_PER_S) * 1000;
    const total = PAUSE_MS + slideMs;
    const shift = `translateX(${dir === "rtl" ? overflow : -overflow}px)`;

    // Rest, slide to the end, then play it backwards to slide home.
    const animation = inner.animate(
      [
        { transform: "translateX(0)", offset: 0 },
        { transform: "translateX(0)", offset: PAUSE_MS / 2 / total, easing: "ease-in-out" },
        { transform: shift, offset: 1 - PAUSE_MS / 2 / total },
        { transform: shift, offset: 1 },
      ],
      { duration: total, iterations: Infinity, direction: "alternate" }
    );
    return () => animation.cancel();
  }, [scrolling, overflow, dir, text]);

  return (
    <span
      ref={outerRef}
      dir={dir}
      className={cn(styles.marquee, { [styles.scrolling]: scrolling }, className)}
      title={text}
    >
      <span ref={innerRef} className={styles.text}>
        {text}
      </span>
    </span>
  );
};
