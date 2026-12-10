import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { ICONS } from './lib/constants';

// Everything under src/content can be edited in the admin (fields: src/admin/schema/collections.ts).
// Images are written as "@assets/uploads/<file>", an alias for src/assets/uploads/.

/** The admin writes "" when an optional relation is cleared; treat that as empty. */
const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess((value) => (value === '' || value === null ? undefined : value), schema.optional());

const categories = defineCollection({
  loader: glob({ pattern: '*.yml', base: './src/content/categories' }),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      order: z.number().int(),
      h1: z.string(),
      title: z.string().max(70),
      tagline: z.string(),
      description: z.string().min(60),
      cover: image(),
    }),
});

// One Markdown file per service; the file name is the URL: /services/<file name>/
const services = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/services' }),
  schema: z.object({
    name: z.string(),
    category: reference('categories'),
    order: z.number().int(),
    h1: z.string(),
    /** <title> — keep it under ~60 characters */
    title: z.string().max(70),
    /** Meta description — roughly 90–160 characters */
    description: z.string().min(60).max(180),
    summary: z.string(),
    highlights: z.array(z.string()).min(3).max(6),
    faq: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
  }),
});

// Portfolio: one file per job. Drafts (for example, jobs sent from the ERP) stay hidden until approved.
const work = defineCollection({
  loader: glob({ pattern: '*.yml', base: './src/content/work' }),
  schema: ({ image }) =>
    z.object({
      title: optional(z.string()),
      service: optional(reference('services')),
      date: z.coerce.date(),
      draft: z.boolean().default(false),
      images: z.array(z.object({ image: image(), alt: optional(z.string()) })).min(1),
    }),
});

// Blog: one Markdown file per post; the file name is the URL: /blog/<file name>/
const blog = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/blog' }),
  schema: ({ image }) =>
    z.object({
      /** "case" = a job done for a client, "guide" = know-how; labels in src/lib/blog.ts */
      type: z.enum(['guide', 'case']).default('guide'),
      /** A client job is only published once the client has agreed to show their shop and photos */
      clientConsent: z.boolean().default(false),
      /** H1 and <title> (" | บี-สมาร์ท" is added) — keep it under ~55 characters */
      title: z.string().max(70),
      /** Meta description and the summary on post cards — roughly 90–160 characters */
      description: z.string().min(60).max(180),
      date: z.coerce.date(),
      /** Set when a post is revised; used as dateModified */
      updated: optional(z.coerce.date()),
      cover: image(),
      coverAlt: optional(z.string()),
      /** Which part of the cover stays in view when it is cropped to 16:9, as CSS object-position */
      coverPosition: z.preprocess((value) => value || '50% 50%', z.string()),
      /** Services the post is about: linked at the end of the post, and the post is listed on those service pages */
      services: z.preprocess((value) => (value === '' || value == null ? [] : value), z.array(reference('services')).max(3)),
      draft: z.boolean().default(false),
    }),
});

const machines = defineCollection({
  loader: glob({ pattern: '*.yml', base: './src/content/machines' }),
  schema: ({ image }) =>
    z.object({
      name: z.string(),
      model: z.string().default(''),
      detail: z.string(),
      image: image(),
      order: z.number().int(),
    }),
});

// Single-file settings
const site = defineCollection({
  loader: glob({ pattern: 'site.yml', base: './src/content/settings' }),
  schema: ({ image }) => z.object({
    name: z.string(),
    nameTh: z.string(),
    tagline: z.string(),
    taglineEn: z.string(),
    description: z.string(),
    mobile: z.string(),
    phone: z.string(),
    line: z.url(),
    /** QR picture of the LINE link, shown on the contact page from tablet size up. Replace it when the link changes. */
    lineQr: optional(image()),
    facebook: z.url(),
    mapUrl: z.url(),
    address: z.object({
      street: z.string(),
      subdistrict: z.string(),
      district: z.string(),
      province: z.string(),
      postalCode: z.string(),
    }),
    /** Opening hours and days off, as the shop writes them. Empty = not shown on the contact page. */
    hours: z.string().default(''),
    closedDays: z.string().default(''),
    /** One line under the address on the contact page: where the shop delivers and installs */
    deliveryNote: z.string().default(''),
    /** Ordering steps: "text" is the one-liner at the end of every page, "detail" the longer text on /how-to-order/ */
    process: z.array(z.object({ title: z.string(), text: z.string(), detail: z.string().default('') })).min(1),
  }),
});

// The /how-to-order/ page; its steps come from site.yml "process"
const orderPage = defineCollection({
  loader: glob({ pattern: 'how-to-order.md', base: './src/content/settings' }),
  schema: z.object({
    /** <title> — keep it under ~60 characters */
    title: z.string().max(70),
    /** Meta description — roughly 90–160 characters */
    description: z.string().min(60).max(180),
    h1: z.string(),
    summary: z.string(),
    /** "What to prepare" cards, one per kind of job */
    prepare: z
      .array(z.object({ title: z.string(), category: optional(reference('categories')), items: z.array(z.string()).min(1) }))
      .default([]),
    faq: z.array(z.object({ q: z.string(), a: z.string() })).default([]),
  }),
});

const home = defineCollection({
  loader: glob({ pattern: 'home.yml', base: './src/content/settings' }),
  schema: ({ image }) =>
    z.object({
      /** The shop's clip, played beside the title of the about page: "@assets/uploads/<file>.mp4". The name is from when it ran behind the home page. */
      heroVideo: z.string().default(''),
      /** Only the first picture is used: the cover of the clip until it plays */
      heroSlides: z.array(z.object({ image: image(), position: z.string().default('50% 50%') })).min(1),
      stats: z.array(z.object({ value: z.string(), suffix: z.string().default(''), label: z.string() })),
      /** The shop's picks: the photo on a service's card on the home page (first pick of that service), and the first photos of the work page */
      featuredWork: z.array(z.object({ service: reference('services'), image: image() })),
      whyTiles: z.array(
        z.object({ icon: z.enum(ICONS), line1: z.string(), line2: z.string().default(''), image: image() }),
      ),
      /** Client logos, shown in grey under the numbers; the section is hidden while this is empty */
      clients: z.array(z.object({ name: z.string(), logo: image() })).default([]),
      /**
       * Product photos in the label tile of the home page: cut-outs with a transparent background. The first one
       * is on show when the page opens (the picture of every kind together).
       * `name` puts the photo in the row of label kinds under the tile. `material` and `shape` say what the photo
       * shows (ids from lib/labels/catalog.ts): the photo comes up when a visitor picks that material in the price
       * check, with the material's name and hint under it (`shape` chooses among the photos of one material; no
       * material picked, or one with no photo, brings back the first photo that has no material), and its kind
       * opens the order page with both chosen.
       */
      labelShots: z
        .array(
          z.object({
            image: image(),
            alt: z.string().default(''),
            name: z.string().default(''),
            material: z.string().default(''),
            shape: z.string().default(''),
          }),
        )
        .default([]),
      aboutImage: image(),
      /** Optional YouTube link shown on the about page */
      aboutVideo: z.string().default(''),
      ctaImage: image(),
    }),
});

// Title, description and heading texts of the fixed pages; "{mobile}" and "{phone}" are filled in from site.yml
const pageText = z.object({
  title: z.string().max(70),
  description: z.string().min(60).max(180),
  h1: z.string().default(''),
  eyebrow: z.string().default(''),
  summary: z.string().default(''),
});
const pages = defineCollection({
  loader: glob({ pattern: 'pages.yml', base: './src/content/settings' }),
  schema: z.object({ home: pageText, about: pageText, services: pageText, work: pageText, blog: pageText, contact: pageText }),
});

export const collections = { categories, services, work, blog, machines, site, home, orderPage, pages };
