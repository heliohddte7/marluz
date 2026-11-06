import { Link } from "@tanstack/react-router";
import hero from "@/assets/hero-demo.jpg";

export function HeroBanner() {
  return (
    <section className="relative">
      <img src={hero} alt="Peças de renda sobre linho" width={1600} height={912} className="h-[70vh] min-h-[420px] w-full object-cover" />
      <div className="absolute inset-0 flex items-end bg-gradient-to-t from-foreground/40 to-transparent">
        <div className="mx-auto w-full max-w-7xl px-4 pb-12 md:px-8 md:pb-20">
          <p className="text-xs uppercase tracking-[0.3em] text-background">Nova coleção</p>
          <h1 className="mt-3 max-w-xl text-5xl leading-none text-background md:text-7xl">Delicadeza que se sente.</h1>
          <Link to="/produtos" className="mt-8 inline-block bg-background px-8 py-3 text-xs uppercase tracking-widest text-foreground transition hover:bg-blush">
            Explorar coleção
          </Link>
        </div>
      </div>
      <span className="absolute right-3 top-3 bg-background/80 px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">Imagem demonstrativa</span>
    </section>
  );
}
