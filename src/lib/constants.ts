// Technical settings that editors should not change from the admin.

/** Google Tag Manager container used by the shop (also on the old WordPress site). Set to '' to disable. */
export const GTM_ID = 'GTM-5CZW8GHK';

/** Analytics only runs on this host, so local previews and test copies never send hits. */
export const LIVE_HOST = 'b-smartprint.com';

/** Icons from IconSprite.astro that editors can pick for the "why B-Smart" tiles. Keep in sync with src/admin/schema/collections.ts. */
export const ICONS = ['layers', 'printer', 'award', 'wrench', 'chat', 'badge', 'check', 'phone', 'pin'] as const;
