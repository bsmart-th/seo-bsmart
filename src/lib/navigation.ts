import { getPublishedPosts } from './blog';
import { LABEL_ORDER_URL } from './labels/catalog';
import { getCategories, categoryUrl } from './services';
import { getSite } from './settings';

export interface NavItem {
  label: string;
  href: string;
  /** Opens in a new tab (LINE) */
  external?: boolean;
  children?: NavItem[];
}

async function categoryLinks(): Promise<NavItem[]> {
  return (await getCategories()).map((c) => ({ label: c.data.name, href: categoryUrl(c.id) }));
}

/** The blog link appears once there is at least one published post. */
async function blogLinks(): Promise<NavItem[]> {
  return (await getPublishedPosts()).length > 0 ? [{ label: 'บทความ', href: '/blog/' }] : [];
}

export async function getMainNav(): Promise<NavItem[]> {
  return [
    { label: 'บริการ', href: '/services/', children: await categoryLinks() },
    { label: 'ผลงาน', href: '/work/' },
    ...(await blogLinks()),
    { label: 'สั่งฉลากออนไลน์', href: LABEL_ORDER_URL },
    { label: 'ขั้นตอนสั่งงาน', href: '/how-to-order/' },
    { label: 'เกี่ยวกับเรา', href: '/about/' },
    { label: 'ติดต่อเรา', href: '/contact/' },
  ];
}

export async function getFooterNav(): Promise<{ title: string; links: NavItem[] }[]> {
  const site = await getSite();
  return [
    { title: 'บริการ', links: [...(await categoryLinks()), { label: 'บริการทั้งหมด', href: '/services/' }] },
    {
      title: 'สั่งงาน',
      links: [
        { label: 'สั่งฉลากออนไลน์', href: LABEL_ORDER_URL },
        { label: 'ขั้นตอนสั่งงาน', href: '/how-to-order/' },
        { label: 'ขอใบเสนอราคา', href: site.line, external: true },
      ],
    },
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
