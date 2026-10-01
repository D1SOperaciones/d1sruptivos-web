interface PlaceholderPhotoProps {
  label: string;
  className?: string;
}

export default function PlaceholderPhoto({ label, className = "" }: PlaceholderPhotoProps) {
  return (
    <div
      className={`flex aspect-[4/3] w-full items-center justify-center rounded-2xl border border-dashed border-white/15 bg-[#242424] p-6 text-center text-xs text-white/40 ${className}`}
    >
      [PLACEHOLDER: {label}]
    </div>
  );
}
