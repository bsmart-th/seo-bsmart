import { getPublishedPosts } from './blog';
import { LABEL_ORDER_URL } from './labels/catalog';
import { getCategories, getServicesByCategory, categoryUrl, serviceUrl, ORDER_ONLINE } from './services';
import { getSite } from './settings';

export interface NavItem {
  label: string;
  href: string;
  /** Opens in a new tab (LINE) */
  external?: boolean;
  /** Header: shown in the shop's orange (the way to order online) */
  accent?: boolean;
  /** In a menu: where this can be ordered online. Its link gets a "สั่งออนไลน์" tag that goes there. */
  orderHref?: string;
  /** Header: opens as a panel under the header on wide screens (NavFlyout.astro) */
  menu?: NavMenu;
}

export interface NavGroup {
  title: string;
  /** The page the title opens, when there is one */
  href?: string;
  links: NavItem[];
}

/**
 * The panel of a header item: columns of links, a link to everything, and a card that points to one thing.
 * The phone menu lists only the titles of the columns and the link to everything.
 */
export interface NavMenu {
  groups: NavGroup[];
  all: NavItem;
  card: { title: string; text: string; action: NavItem };
}

/** The service categories, then the page that lists every service */
async function serviceLinks(): Promise<NavItem[]> {
  const categories = (await getCategories()).map((c) => ({ label: c.data.name, href: categoryUrl(c.id) }));
  return [...categories, { label: 'บริการทั้งหมด', href: '/services/' }];
}

/** One column per category: its services, in the order the shop gave them */
async function serviceGroups(): Promise<NavGroup[]> {
  return (await getServicesByCategory()).map(({ category, services }) => ({
    title: category.data.name,
    href: categoryUrl(category.id),
    links: services.map((s) => ({ label: s.data.name, href: serviceUrl(s.id), orderHref: ORDER_ONLINE[s.id] })),
  }));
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
  const serviceMenu: NavMenu = {
    groups: await serviceGroups(),
    all: { label: 'บริการทั้งหมด', href: '/services/' },
    card: {
      title: 'สั่งฉลากออนไลน์ รู้ราคาทันที',
      text: 'ฉลากสินค้าและสติกเกอร์สั่งได้เองบนเว็บ ใส่ขนาดและจำนวนแล้วเห็นราคาเลย งานอื่นขอใบเสนอราคาทาง LINE',
      action: { label: 'สั่งฉลากออนไลน์', href: LABEL_ORDER_URL },
    },
  };
  return [
    { label: 'บริการ', href: '/services/', menu: serviceMenu },
    { label: 'ผลงาน', href: '/work/' },
    ...(await blogLinks()),
    { label: 'สั่งฉลากออนไลน์', href: LABEL_ORDER_URL, accent: true },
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
