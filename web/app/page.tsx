import Menu from "@/components/Menu";

export default function Home() {
  return (
    <main className="flex min-h-full flex-col items-center justify-center gap-10 p-6 text-center">
      <div>
        <h1 className="text-5xl font-bold text-taxi sm:text-7xl">Quête d&apos;Akwa</h1>
        <p className="mt-3 text-lg text-sable">Une ville. Des histoires. Toute une vie.</p>
      </div>
      <Menu />
      <p className="text-xs text-white/60">NOVA 3D · Données © les contributeurs d&apos;OpenStreetMap (ODbL)</p>
    </main>
  );
}
