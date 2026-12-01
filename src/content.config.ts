import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// Un proyecto = un archivo .md en src/content/projects/ (+ `npm run media` para sus medios).
const projects = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/projects' }),
  schema: z.object({
    title: z.string(),
    order: z.number(),
    featured: z.boolean().default(false),
    year: z.number(),
    client: z.string(),
    role: z.string(),
    tools: z.array(z.string()),
    summary: z.string(),
    credits: z.string().optional(),
    color: z.string().default('#1b1916'), // fondo del capítulo
    ink: z.string().default('#f3ecdf'), // texto del capítulo
    accents: z.array(z.string()).optional(), // colores secundarios (formas y transiciones)
    logo: z.string().optional(), // ruta en /public, blanco sobre transparente
    quote: z.string().optional(), // frase del proyecto; *palabra* va en énfasis
    motif: z.enum(['metaballs']).optional(), // fondo animado propio del proyecto
    media: z.object({ dir: z.string() }),
  }),
});

export const collections = { projects };
