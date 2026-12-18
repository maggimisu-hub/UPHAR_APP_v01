import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/** Production origin used for canonical URLs, so previews never canonicalize to themselves. */
export const SITE_URL = "https://uphar-app-v01.netlify.app";

const DEFAULT_TITLE = "Uphar Shop - The Signature of Style";
const DEFAULT_DESCRIPTION =
  "Explore beauty and personal care essentials at Uphar Shop in Patratu. Browse products online and reserve for convenient in-store pickup and payment.";
const DEFAULT_IMAGE = `${SITE_URL}/uphar-monogram.png`;
const SITE_NAME = "Uphar Shop";
const MAX_DESCRIPTION_LENGTH = 160;

function upsertMeta(attribute: "name" | "property", key: string, content: string) {
  let tag = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${key}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attribute, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
}

/** Path without query string, hash or trailing slash ("/" stays "/"). */
function normalizePath(pathname: string) {
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed === "" ? "/" : trimmed;
}

function toAbsoluteUrl(url: string) {
  try {
    return new URL(url, SITE_URL).toString();
  } catch {
    return DEFAULT_IMAGE;
  }
}

function truncate(text: string, maxLength: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLength) return clean;
  return `${clean.slice(0, maxLength - 1).replace(/\s+\S*$/, "")}…`;
}

/**
 * Keeps <link rel="canonical"> and og:url pointing at the current route on the
 * production origin. Mount once inside the router (storefront layout).
 */
export function useCanonicalUrl() {
  const { pathname } = useLocation();

  useEffect(() => {
    const url = `${SITE_URL}${normalizePath(pathname)}`;
    upsertCanonical(url);
    upsertMeta("property", "og:url", url);
  }, [pathname]);
}

type PageMeta = {
  /** Page-specific title; the site name is appended. */
  title?: string;
  description?: string;
  /** Absolute or site-relative image URL for link previews. */
  image?: string;
};

/**
 * Sets the document title, description and Open Graph tags for a page and
 * restores the site defaults when the page unmounts or its values change.
 */
export function usePageMeta({ title, description, image }: PageMeta) {
  useEffect(() => {
    const fullTitle = title ? `${title} | ${SITE_NAME}` : DEFAULT_TITLE;
    const metaDescription = description?.trim()
      ? truncate(description, MAX_DESCRIPTION_LENGTH)
      : DEFAULT_DESCRIPTION;
    const metaImage = image ? toAbsoluteUrl(image) : DEFAULT_IMAGE;

    document.title = fullTitle;
    upsertMeta("name", "description", metaDescription);
    upsertMeta("property", "og:title", fullTitle);
    upsertMeta("property", "og:description", metaDescription);
    upsertMeta("property", "og:image", metaImage);

    return () => {
      document.title = DEFAULT_TITLE;
      upsertMeta("name", "description", DEFAULT_DESCRIPTION);
      upsertMeta("property", "og:title", DEFAULT_TITLE);
      upsertMeta("property", "og:description", DEFAULT_DESCRIPTION);
      upsertMeta("property", "og:image", DEFAULT_IMAGE);
    };
  }, [title, description, image]);
}
