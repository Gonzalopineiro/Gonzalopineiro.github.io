/**
 * Concise engineering notes per project (shown on demand via the minimal archival sheet).
 */

export const PROJECT_NOTES = {
  filmsim: {
    index: '02/05',
    title: 'FilmSim',
    subtitle: 'Physics-based 35mm film emulation · Apple Metal & WebGPU',
    constraint:
      'Reproduce authentic silver-halide tone, optical halation, and organic grain at interactive darkroom speed (< 50 ms) in the browser without faking it with LUTs or overlay noise.',
    bullets: [
      'Models 16 spectral bands, H&D characteristic density curves, and optical halation scattering through the film base directly on GPU.',
      'Staged GPU buffer caching lets photographers tweak exposure, push/pull, and paper print curves in < 50 ms without recomputing the full negative.',
      'Zero-backend client-side WebGPU single-page app ported from a Python / Apple Metal prototype — handles RAW DNG and high-res exports locally.',
    ],
    stack: ['WebGPU', 'WGSL', 'Apple Metal', 'Python', 'JavaScript', 'Color Science'],
    link: { label: 'Open film-sim-web.vercel.app', url: 'https://film-sim-web.vercel.app' },
  },
  respondm: {
    index: '03/05',
    title: 'ResponDM',
    subtitle: 'Multi-tenant LLM-agent platform · Production SaaS',
    constraint:
      'Run reliable autonomous sales/support agents across Instagram, WhatsApp, and Messenger for real SMBs without duplicate replies, tool-call leaks, or broken human handoffs.',
    bullets: [
      'Scaled from n8n prototypes to 8 live businesses (6 paying): 4,463 conversations and 59,250 messages processed with 87.5% autonomous resolution.',
      'Cut Instagram reply times from ~4 hours to ~1 minute (saving 45–60 min/day per business) using a NestJS/Prisma/Postgres control plane and FastAPI/Redis Streams/pgvector RAG data plane.',
      'Shipped live self-hosted integrations with TiendaNube, Fudo, and Meta Business APIs plus deterministic human-takeover locks to eliminate double replies.',
    ],
    stack: ['TypeScript', 'NestJS', 'FastAPI', 'PostgreSQL', 'pgvector', 'Redis Streams', 'Claude API', 'OpenRouter'],
    link: { label: 'Visit respondm.app', url: 'https://respondm.app' },
  },
  mcp: {
    index: '04/05',
    title: 'MCP Engine',
    subtitle: 'Streamable HTTP MCP servers · Live /demo/<slug> provisioning',
    constraint:
      'Collapse custom agent demos from days of manual configuration into a single automated Claude Code workflow.',
    bullets: [
      'Built a Streamable HTTP MCP server (@modelcontextprotocol/sdk) invoked directly from Claude Code to research a prospect and synthesize their knowledge base.',
      'Spins up isolated, shareable /demo/<slug> agents wired with realistic mock tools, per-token cost tracking, and signup conversion attribution.',
      'Authored companion self-hosted MCP integrations for TiendaNube e-commerce catalogs and Fudo restaurant menus/orders.',
    ],
    stack: ['TypeScript', '@modelcontextprotocol/sdk', 'Streamable HTTP', 'Claude Code', 'Node.js'],
    link: { label: 'View github.com/Gonzalopineiro', url: 'https://github.com/Gonzalopineiro' },
  },
};
