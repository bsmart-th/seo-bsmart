// The ways to reach the shop, as shown on the contact page. Numbers and links come from site.yml.
import { telHref, type Site } from './settings';

export interface Channel {
  id: 'line' | 'mobile' | 'phone' | 'facebook';
  /** Small line above the name */
  label: string;
  /** The big line: a number or a name */
  value: string;
  /** What this way is good for */
  text: string;
  /** Words on the button */
  action: string;
  href: string;
  /** Opens in a new tab */
  external?: boolean;
}

/** "https://www.facebook.com/Bsmart2002" → "Bsmart2002" */
const facebookName = (link: string) => new URL(link).pathname.replaceAll('/', '') || 'Facebook';

export const contactChannels = (site: Site): Channel[] => [
  { id: 'line', label: 'LINE', value: site.nameTh, text: 'ส่งรูป ไฟล์งาน และรายละเอียดได้ในแชตเดียว', action: 'แอด LINE', href: site.line, external: true },
  { id: 'mobile', label: 'มือถือ', value: site.mobile, text: 'โทรสอบถามและขอราคา', action: 'โทรเลย', href: telHref(site.mobile) },
  { id: 'phone', label: 'โทรศัพท์ร้าน', value: site.phone, text: 'เบอร์สำนักงาน', action: 'โทรเลย', href: telHref(site.phone) },
  { id: 'facebook', label: 'Facebook', value: facebookName(site.facebook), text: 'ดูผลงานล่าสุดและส่งข้อความ', action: 'เปิด Facebook', href: site.facebook, external: true },
];
