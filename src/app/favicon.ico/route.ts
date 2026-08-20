const FAVICON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
  <rect width="64" height="64" rx="14" fill="#1f1c2c"/>
  <path d="M16 16h32v32H16z" fill="#7d66be"/>
  <path d="M23 22h18v5H28v4h11v5H28v6h13v5H23z" fill="#fff"/>
  <circle cx="47" cy="17" r="7" fill="#df7a93"/>
</svg>`;

export function GET() {
  return new Response(FAVICON_SVG, {
    headers: {
      'Cache-Control': 'public, max-age=86400, immutable',
      'Content-Type': 'image/svg+xml; charset=utf-8',
    },
  });
}
