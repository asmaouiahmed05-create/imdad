import Image from "next/image";

export function BrandIdentity({ className }: { className?: string } = {}) {
  return (
    <div
      className={`max-w-full overflow-hidden rounded-xl bg-white ${className ?? "w-[200px]"}`}
    >
      <Image
        src="/brand/progestic-logo.png"
        alt="PROgestic Enterprise Management System"
        width={1280}
        height={720}
        unoptimized
        className="block h-auto w-full object-contain"
      />
    </div>
  );
}
