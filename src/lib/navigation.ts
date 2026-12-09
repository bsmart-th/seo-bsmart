import { getPublishedPosts } from './blog';
import { LABEL_ORDER_URL } from './labels/catalog';
import { getCategories, getServicesByCategory, categoryUrl, serviceUrl } from './services';
import { getSite } from './settings';

export interface NavItem {
  label: string;
  href: string;
  /** Opens in a new tab (LINE) */
  external?: boolean;
  /**
   * Opens as a panel under the header on wide screens (NavFlyout.astro).
   * The first group is the main one: large type there, and the only one listed in the phone menu.
   */
  menu?: NavGroup[];
}

export interface NavGroup {
  title: string;
  links: NavItem[];
}

/** The service categories, then the page that lists every service */
async function serviceLinks(): Promise<NavItem[]> {
  const categories = (await getCategories()).map((c) => ({ label: c.data.name, href: categoryUrl(c.id) }));
  return [...categories, { label: 'บริการทั้งหมด', href: '/services/' }];
}

/** The first two services of each category, in the order the shop gave them */
async function firstServices(): Promise<NavItem[]> {
  return (await getServicesByCategory()).flatMap(({ services }) =>
    services.slice(0, 2).map((s) => ({ label: s.data.name, href: serviceUrl(s.id) })),
  );
}

async function orderLinks(): Promise<NavItem[]> {
  return [
    { label: 'สั่งฉลากออนไลน์', href: LABEL_ORDER_URL },
    { label: 'ขั้นตอนสั่งงาน', href: '/how-to-order/' },
    { label: 'ขอใบเสนอราคา', href: (await getSite()).line, external: true },
  ];
}

/** The blog link appears once there is at least one published post. */
async function blogLinks(): Promise<NavItem[]> {
  return (await getPublishedPosts()).length > 0 ? [{ label: 'บทความ', href: '/blog/' }] : [];
}

export async function getMainNav(): Promise<NavItem[]> {
  const serviceMenu: NavGroup[] = [
    { title: 'บริการ', links: await serviceLinks() },
    { title: 'บริการแนะนำ', links: await firstServices() },
    { title: 'สั่งงาน', links: await orderLinks() },
  ];
  return [
    { label: 'บริการ', href: '/services/', menu: serviceMenu },
    { label: 'ผลงาน', href: '/work/' },
    ...(await blogLinks()),
    { label: 'สั่งฉลากออนไลน์', href: LABEL_ORDER_URL },
    { label: 'ขั้นตอนสั่งงาน', href: '/how-to-order/' },
    { label: 'เกี่ยวกับเรา', href: '/about/' },
    { label: 'ติดต่อเรา', href: '/contact/' },
  ];
}

export async function getFooterNav(): Promise<NavGroup[]> {
  const site = await getSite();
  return [
    { title: 'บริการ', links: await serviceLinks() },
    { title: 'สั่งงาน', links: await orderLinks() },
    {
      title: site.nameTh,
      links: [
        { label: 'เกี่ยวกับเรา', href: '/about/' },
        { label: 'เครื่องจักรของเรา', href: '/about/#machines' },
        { label: 'ผลงาน', href: '/work/' },
        ...(await blogLinks()),
        { label: 'ติดต่อเรา', href: '/contact/' },
      ],
    },
  ];
}
