import type { ReactNode } from "react";
import { stockPhoto } from "@/lib/stock";

/** The top of a listing page: a wide photo band with the title over it, and an optional tool that overlaps its edge. */
export function PageHeader({ title, lede, photo = "Fest", children }: { title: string; lede?: string; photo?: string; children?: ReactNode }) {
  return (
    <>
      <section className="relative overflow-hidden bg-ink text-white">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={stockPhoto(photo, 1800)} alt="" referrerPolicy="no-referrer" className="absolute inset-0 h-full w-full object-cover opacity-55" />
        <div className="absolute inset-0 bg-gradient-to-r from-ink/90 via-ink/60 to-ink/20" />
        <div className="absolute inset-0 bg-gradient-to-t from-ink/70 to-transparent" />
        <div className="relative mx-auto max-w-[1240px] px-4 pb-16 pt-12 sm:px-6 sm:pb-20 sm:pt-16">
          <h1 className="font-display text-[2.75rem] font-semibold leading-[0.98] sm:text-7xl">{title}</h1>
          {lede && <p className="mt-4 max-w-xl text-lg text-white/80">{lede}</p>}
        </div>
      </section>
      {children && <div className="relative z-10 mx-auto -mt-10 max-w-[1240px] px-4 sm:px-6">{children}</div>}
    </>
  );
}
