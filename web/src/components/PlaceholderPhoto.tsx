interface PlaceholderPhotoProps {
  label: string;
  className?: string;
}

export default function PlaceholderPhoto({ label, className = "" }: PlaceholderPhotoProps) {
  return (
    <div
      className={`flex aspect-[4/3] w-full items-center justify-center rounded-2xl border border-dashed border-text/15 bg-card p-6 text-center text-xs text-text/60 ${className}`}
    >
      [PLACEHOLDER: {label}]
    </div>
  );
}
