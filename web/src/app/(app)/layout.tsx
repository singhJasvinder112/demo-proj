import { Hydrate, Toaster } from "@/components/Providers";
import { MobileNav, Sidebar } from "@/components/Sidebar";
import { LiveCallPill } from "@/components/LiveCall";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Hydrate>
      <div className="flex min-h-screen bg-cream-50">
        <Sidebar />
        <div className="min-w-0 flex-1">
          <MobileNav />
          <main className="grain min-h-screen px-4 py-6 md:px-8 md:py-8">
            <div className="mx-auto max-w-[1240px]">{children}</div>
          </main>
        </div>
      </div>
      <LiveCallPill />
      <Toaster />
    </Hydrate>
  );
}
