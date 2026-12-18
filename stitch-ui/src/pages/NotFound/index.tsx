import { useEffect } from "react";

import Button from "../../components/Button";
import { usePageMeta } from "../../lib/seo";

export default function NotFound() {
  usePageMeta({ title: "Page not found" });

  // Keep unknown URLs out of search results while this page is shown.
  useEffect(() => {
    const tag = document.createElement("meta");
    tag.name = "robots";
    tag.content = "noindex";
    document.head.appendChild(tag);
    return () => tag.remove();
  }, []);

  return (
    <section className="container-shell py-24 text-center">
      <p className="text-xs font-medium uppercase tracking-[0.24em] text-muted">404</p>
      <h1 className="mt-3 text-[1.75rem] font-bold leading-[1.25] text-primary">This page could not be found.</h1>
      <p className="mx-auto mt-4 max-w-md text-sm leading-7 text-muted">
        The link may be old or mistyped. Browse the collection or go back to the home page.
      </p>
      <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Button href="/shop">Shop the collection</Button>
        <Button href="/" variant="secondary">
          Back to home
        </Button>
      </div>
    </section>
  );
}
