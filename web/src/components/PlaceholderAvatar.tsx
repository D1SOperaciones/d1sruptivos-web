import Image from "next/image";

interface PlaceholderAvatarProps {
  photo?: string;
  alt: string;
  className?: string;
}

export default function PlaceholderAvatar({
  photo,
  alt,
  className = "",
}: PlaceholderAvatarProps) {
  return (
    <div
      className={`relative aspect-square w-full overflow-hidden rounded-2xl border border-dashed border-white/15 bg-[#242424] ${className}`}
    >
      {photo ? (
        <Image
          src={photo}
          alt={alt}
          fill
          sizes="(max-width: 640px) 50vw, 240px"
          className="object-cover"
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center p-4 text-center text-xs text-white/40">
          [PLACEHOLDER: foto]
        </div>
      )}
    </div>
  );
}
