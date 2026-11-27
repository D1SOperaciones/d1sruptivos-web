interface EnterProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}

/**
 * Entrance animation for above-the-fold content (page heroes).
 *
 * Unlike `Reveal`, it is a Server Component driven only by CSS: the content is
 * painted with the first frame of the HTML, without waiting for JavaScript to
 * hydrate and an IntersectionObserver to fire. That keeps the LCP element
 * (hero heading / image) from being held back at `opacity: 0`. It animates
 * `transform` and starts at a non-zero opacity, so it causes no layout shift
 * and the element still counts as painted. See `.enter` in globals.css
 * (disabled with prefers-reduced-motion).
 */
export default function Enter({ children, className = "", delay = 0 }: EnterProps) {
  return (
    <div
      className={`enter ${className}`}
      style={delay ? { animationDelay: `${delay}ms` } : undefined}
    >
      {children}
    </div>
  );
}
