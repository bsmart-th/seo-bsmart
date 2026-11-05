import { defineCollection, reference } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';
import { ICONS } from './lib/constants';

// Everything under src/content can be edited in the admin (public/admin/config.yml).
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
      /** H1 and <title> (" | บี-สมาร์ท" is added) — keep it under ~55 characters */
      title: z.string().max(70),
      /** Meta description and the summary on post cards — roughly 90–160 characters */
      description: z.string().min(60).max(180),
      date: z.coerce.date(),
      /** Set when a post is revised; used as dateModified */
      updated: optional(z.coerce.date()),
      cover: image(),
      coverAlt: optional(z.string()),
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
  schema: z.object({
    name: z.string(),
    nameTh: z.string(),
    tagline: z.string(),
    taglineEn: z.string(),
    description: z.string(),
    mobile: z.string(),
    phone: z.string(),
    line: z.url(),
    facebook: z.url(),
    mapUrl: z.url(),
    address: z.object({
      street: z.string(),
      subdistrict: z.string(),
      district: z.string(),
      province: z.string(),
      postalCode: z.string(),
    }),
    process: z.array(z.object({ title: z.string(), text: z.string() })).min(1),
  }),
});

const home = defineCollection({
  loader: glob({ pattern: 'home.yml', base: './src/content/settings' }),
  schema: ({ image }) =>
    z.object({
      /** Optional background video for the hero, e.g. "/videos/hero.mp4" (stored in public/videos) */
      heroVideo: z.string().default(''),
      heroSlides: z.array(z.object({ image: image(), position: z.string().default('50% 50%') })).min(1),
      stats: z.array(z.object({ value: z.string(), suffix: z.string().default(''), label: z.string() })),
      featuredWork: z.array(z.object({ service: reference('services'), image: image() })),
      whyTiles: z.array(
        z.object({ icon: z.enum(ICONS), line1: z.string(), line2: z.string().default(''), image: image() }),
      ),
      /** Client logos for the orange band; the section is hidden while this is empty */
      clients: z.array(z.object({ name: z.string(), logo: image() })).default([]),
      aboutImage: image(),
      /** Optional YouTube link shown on the about page */
      aboutVideo: z.string().default(''),
      ctaImage: image(),
    }),
});

export const collections = { categories, services, work, blog, machines, site, home };
