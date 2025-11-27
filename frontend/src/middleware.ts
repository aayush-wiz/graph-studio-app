import type { NextRequest } from 'next/server'
import { NextResponse } from 'next/server'

// Strip the `gsheets` query param early to avoid any server-side render edge cases
// on the root route. The client will probe connection status and fetch sheets.
export function middleware(req: NextRequest) {
  const url = req.nextUrl.clone()

  // If any request carries ?gsheets=..., drop it from the URL
  if (url.searchParams.has('gsheets')) {
    url.searchParams.delete('gsheets')
    // Use a redirect to the same path without the param to keep history clean
    return NextResponse.redirect(url)
  }

  return NextResponse.next()
}

export const config = {
  // Apply to all routes except Next internals and static assets
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
}