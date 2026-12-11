import DmvPageHeader from "@/components/dmv-page-header";

export const metadata = {title: "Apparel", description: "Preview official DMV Attack apparel and team gear before opening the full online store."};

const featuredGear = [
  {
    name: "Championship Ring Tee",
    price: "$58",
    image: "https://cdn.shopify.com/s/files/1/0719/0626/3196/files/CEE57C02-D5EC-4EED-80AE-704C109C281B_2.jpg?v=1796440045",
    href: "https://dmvattack.myshopify.com/products/championship-ring-tee",
    note: "Black and white options",
  },
  {
    name: "DMV ATTACK DryBlend Tee",
    price: "$25",
    image: "https://cdn.shopify.com/s/files/1/0719/0626/3196/files/Screenshot2026-11-07at12.54.13AM_48898776-064e-4a03-8d1d-51a1327fb4d3.png?v=1794159669",
    href: "https://dmvattack.myshopify.com/products/gildan%C2%AE-dryblend%C2%AE-50-cotton-50-poly-t-shirt-1",
    note: "Everyday team gear",
  },
  {
    name: "DMV ATTACK Fleece Hoodie",
    price: "$45",
    image: "https://cdn.shopify.com/s/files/1/0719/0626/3196/files/Screenshot2026-11-07at12.48.21AM.png?v=1794030632",
    href: "https://dmvattack.myshopify.com/products/gildan%C2%AE-heavy-blend%E2%84%A2-hoodie",
    note: "Available in multiple colors",
  },
  {
    name: "DMV ATTACK 7″ Training Shorts",
    price: "$35",
    image: "https://cdn.shopify.com/s/files/1/0719/0626/3196/files/Screenshot2026-11-07at1.03.53AM.png?v=1794031545",
    href: "https://dmvattack.myshopify.com/products/sport-tek%C2%AE-posicharge%C2%AE-competitor%E2%84%A2-7-short",
    note: "Training collection",
  },
  {
    name: "DMV ATTACK Trucker Cap",
    price: "$40",
    image: "https://cdn.shopify.com/s/files/1/0719/0626/3196/files/Screenshot2026-11-07at1.19.38AM.png?v=1794032444",
    href: "https://dmvattack.myshopify.com/products/112-richardson-trucker-cap",
    note: "Official team cap",
  },
  {
    name: "Nike Brasilia Large Duffel",
    price: "$70",
    image: "https://cdn.shopify.com/s/files/1/0719/0626/3196/files/Screenshot2026-11-07at12.04.42AM.png?v=1794027976",
    href: "https://dmvattack.myshopify.com/products/nike-brasilia-large-duffel",
    note: "Team travel gear",
  },
];

export default function ApparelPage() {
  return (
    <main className="min-h-screen bg-black text-white">
      <DmvPageHeader
        eyebrow="DMV Attack"
        title="Apparel"
        description="DMV Attack apparel is built around the same standard as the program: competitive, clean, and made to represent the DMV."
      />

      <section className="mx-auto max-w-7xl px-4 py-12 md:px-8 md:py-16">
        <div className="mb-8 max-w-3xl">
          <div className="text-xs font-black uppercase tracking-[0.2em] text-lime-400">Attack The World</div>
          <h2 className="mt-3 text-3xl font-black uppercase md:text-5xl">Featured gear</h2>
          <p className="mt-4 text-sm leading-7 text-white/65 md:text-base">
            Take a look at some of the gear in our collection. Tap an item to see its available options in the online store.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3">
          {featuredGear.map((item) => (
            <a
              key={item.name}
              href={item.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] transition hover:border-lime-400/50 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-400"
            >
              <div className="aspect-[4/5] overflow-hidden bg-[#11130f] p-3 sm:p-5">
                <img
                  src={item.image}
                  alt={item.name}
                  loading="lazy"
                  className="h-full w-full object-contain transition duration-500 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-3 sm:p-5">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-xs font-black uppercase leading-5 sm:text-sm">{item.name}</h3>
                  <span className="shrink-0 text-xs font-bold text-lime-400 sm:text-sm">{item.price}</span>
                </div>
                <p className="mt-2 text-[10px] leading-4 text-white/45 sm:text-xs">{item.note}</p>
                <span className="mt-4 inline-flex text-[10px] font-black uppercase tracking-wider text-lime-400 sm:text-xs">View in store ↗</span>
              </div>
            </a>
          ))}
        </div>

        <div className="mt-10 rounded-3xl border border-lime-400/20 bg-gradient-to-br from-lime-400/10 to-white/[0.02] p-6 sm:p-8 md:flex md:items-center md:justify-between md:gap-8">
          <div>
            <h2 className="text-2xl font-black uppercase md:text-3xl">See the full collection</h2>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-white/65">
              Browse all DMV Attack apparel, team gear, sizes and colors in the online store.
            </p>
          </div>
          <a
            href="https://dmvattack.myshopify.com/collections/all"
            target="_blank"
            rel="noopener noreferrer"
            className="mt-6 inline-flex justify-center rounded-xl bg-lime-400 px-6 py-3 text-xs font-black uppercase tracking-wider text-black transition hover:bg-lime-300 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-lime-400 md:mt-0"
          >
            Shop all apparel
          </a>
        </div>
      </section>
    </main>
  );
}
