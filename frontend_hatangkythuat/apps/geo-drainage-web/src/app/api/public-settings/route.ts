// Move to src/app/api/auth/public-settings/route.ts to bypass Nginx routing issues.
export async function GET() {
  return new Response("Moved to /api/auth/public-settings", { status: 301, headers: { Location: "/api/auth/public-settings" } });
}
