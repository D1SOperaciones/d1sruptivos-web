export default function Tag({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-full bg-primary px-3 py-1 text-xs font-semibold tracking-wide text-white">
      {children}
    </span>
  );
}
