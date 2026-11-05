import { getPublishedPosts } from './blog';
import { getCategories, categoryUrl } from './services';

export interface NavItem {
  label: string;
  href: string;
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
    { label: 'เกี่ยวกับเรา', href: '/about/' },
    { label: 'บริการ', href: '/services/', children: await categoryLinks() },
    { label: 'ผลงาน', href: '/work/' },
    ...(await blogLinks()),
    { label: 'ขั้นตอนสั่งงาน', href: '/how-to-order/' },
    { label: 'ติดต่อเรา', href: '/contact/' },
  ];
}

export async function getFooterNav(): Promise<{ title: string; links: NavItem[] }[]> {
  const categories = await getCategories();
  return [
    {
      title: 'เกี่ยวกับเรา',
      links: [
        { label: 'รู้จักบี-สมาร์ท', href: '/about/' },
        { label: 'เครื่องจักรของเรา', href: '/about/#machines' },
        ...(await blogLinks()),
        { label: 'ขั้นตอนสั่งงาน', href: '/how-to-order/' },
        { label: 'ติดต่อเรา', href: '/contact/' },
      ],
    },
    { title: 'บริการ', links: [{ label: 'บริการทั้งหมด', href: '/services/' }, ...(await categoryLinks())] },
    {
      title: 'ผลงาน',
      links: [
        { label: 'ผลงานทั้งหมด', href: '/work/' },
        ...categories.map((c) => ({ label: c.data.name, href: `/work/#${c.id}` })),
      ],
    },
  ];
}
