import { NextRequest, NextResponse } from 'next/server';

const SITE_PASSWORD = process.env.SITE_PASSWORD || 'ianliu';
const COOKIE_NAME = 'site-auth';

export function middleware(request: NextRequest) {
  // Skip auth for the login API endpoint and static assets
  if (
    request.nextUrl.pathname === '/api/login' ||
    request.nextUrl.pathname.startsWith('/_next') ||
    request.nextUrl.pathname.startsWith('/favicon') ||
    request.nextUrl.pathname.match(/\.(ico|svg|png|jpg|css|js)$/)
  ) {
    return NextResponse.next();
  }

  const authCookie = request.cookies.get(COOKIE_NAME);
  if (authCookie?.value === SITE_PASSWORD) {
    return NextResponse.next();
  }

  // Return a simple login page
  return new NextResponse(loginPage(), {
    status: 401,
    headers: { 'Content-Type': 'text/html' },
  });
}

function loginPage() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Login - Banana Studio</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0a0a0a;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      color: #fafafa;
    }
    .card {
      background: #18181b;
      border: 1px solid #27272a;
      border-radius: 16px;
      padding: 40px;
      width: 100%;
      max-width: 380px;
      text-align: center;
    }
    h1 { font-size: 24px; margin-bottom: 8px; }
    p { font-size: 14px; color: #a1a1aa; margin-bottom: 24px; }
    input {
      width: 100%;
      padding: 12px 16px;
      background: #27272a;
      border: 1px solid #3f3f46;
      border-radius: 10px;
      color: #fafafa;
      font-size: 14px;
      outline: none;
      margin-bottom: 16px;
    }
    input:focus { border-color: #f5a623; }
    button {
      width: 100%;
      padding: 12px;
      background: #f5a623;
      color: #0a0a0a;
      border: none;
      border-radius: 10px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    button:hover { background: #d4911e; }
    .error { color: #ef4444; font-size: 13px; margin-bottom: 12px; display: none; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Banana Studio</h1>
    <p>Enter password to continue</p>
    <p class="error" id="error">Incorrect password</p>
    <form id="form">
      <input type="password" id="password" placeholder="Password" autocomplete="current-password" autofocus />
      <button type="submit">Enter</button>
    </form>
  </div>
  <script>
    document.getElementById('form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const password = document.getElementById('password').value;
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      if (res.ok) {
        window.location.reload();
      } else {
        document.getElementById('error').style.display = 'block';
      }
    });
  </script>
</body>
</html>`;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image).*)'],
};
