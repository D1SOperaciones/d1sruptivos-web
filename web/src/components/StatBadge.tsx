interface StatBadgeProps {
  value: string;
  label: string;
  className?: string;
}

export default function StatBadge({ value, label, className = "" }: StatBadgeProps) {
  return (
    <div className={`text-center ${className}`}>
      <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-primary" />
      <div className="font-heading text-4xl font-bold text-primary sm:text-5xl">
        {value}
      </div>
      <p className="mt-2 text-sm text-[#1a1a1a]/60">{label}</p>
    </div>
  );
}
