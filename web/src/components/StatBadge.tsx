interface StatBadgeProps {
  value: string;
  label: string;
  className?: string;
}

/*
 * Rendered on the light surface (#d9d9d9): plain `text-primary` is 6.1:1
 * there. The label uses /70 (5.4:1) instead of /60 (4.1:1) to stay AA.
 */
export default function StatBadge({ value, label, className = "" }: StatBadgeProps) {
  return (
    <div className={`text-center ${className}`}>
      <div aria-hidden className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-primary" />
      <div className="font-heading text-4xl font-bold text-primary sm:text-5xl">
        {value}
      </div>
      <p className="mt-2 text-sm text-[#1a1a1a]/70">{label}</p>
    </div>
  );
}
