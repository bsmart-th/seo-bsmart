// JSON-LD (schema.org) builders. Rendered by SeoHead.astro.
import { telHref, type Site } from './settings';

const base = import.meta.env.SITE;
const businessId = new URL('/#business', base).href;

export function localBusiness(site: Site, logoUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'LocalBusiness',
    '@id': businessId,
    name: `${site.name} (${site.nameTh})`,
    description: site.description,
    url: new URL('/', base).href,
    logo: logoUrl,
    image: logoUrl,
    telephone: [site.mobile, site.phone].map((n) => telHref(n).replace('tel:', '')),
    address: {
      '@type': 'PostalAddress',
      streetAddress: `${site.address.street} ${site.address.subdistrict}`,
      addressLocality: `${site.address.district}${site.address.province}`,
      addressRegion: site.address.province,
      postalCode: site.address.postalCode,
      addressCountry: 'TH',
    },
    hasMap: site.mapUrl,
    sameAs: [site.facebook, site.line],
  };
}

/** Breadcrumb trail; hrefs are site-relative ("/services/") */
export function breadcrumbList(items: { name: string; href: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: item.name,
      item: new URL(item.href, base).href,
    })),
  };
}

export function serviceSchema(opts: { name: string; description: string; path: string; image?: string }) {
  return {
    '@context': 'https://schema.org',
    '@type': 'Service',
    name: opts.name,
    description: opts.description,
    url: new URL(opts.path, base).href,
    ...(opts.image ? { image: new URL(opts.image, base).href } : {}),
    areaServed: { '@type': 'City', name: 'พิษณุโลก' },
    provider: { '@id': businessId },
  };
}
