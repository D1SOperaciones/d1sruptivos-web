interface StatBadgeProps {
  value: string;
  label: string;
  className?: string;
}

export default function StatBadge({ value, label, className = "" }: StatBadgeProps) {
  return (
    <div
      className={`rounded-2xl border border-white/10 bg-[#242424] p-6 text-center ${className}`}
    >
      <div className="font-heading text-3xl font-bold text-primary-on-dark-large sm:text-4xl">
        {value}
      </div>
      <p className="mt-2 text-sm text-white/60">{label}</p>
    </div>
  );
}
