import Link from "next/link";

export default function NotFound() {
  return (
    <main className="flex min-h-[70vh] flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-sm font-semibold uppercase tracking-widest text-brand">404</p>
      <h1 className="text-3xl font-bold sm:text-4xl">This basket is empty</h1>
      <p className="max-w-md text-muted-foreground">
        The page you are looking for does not exist or has moved. Fresh vegetables are still waiting
        for you on the home page.
      </p>
      <Link
        href="/"
        className="rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-white transition hover:opacity-90"
      >
        Back to Vegetable Kart
      </Link>
    </main>
  );
}
