import { NextRequest, NextResponse } from "next/server";
import { exchangeCode, isOurState } from "@/lib/google/oauth";
import { handleCalendarConnect } from "./connect";

/**
 * Google's redirect target for calendar OAuth (CALENDAR_CALLBACK_URL). Two flows share it:
 * - a signed `state` from /api/platform/integrations/google-calendar/connect: store the
 *   connection (see ./connect.ts);
 * - no `state`: the semester planner's popup, which posts a one-off access token to its opener.
 */
export async function GET(request: NextRequest) {
  const state = request.nextUrl.searchParams.get("state");
  if (isOurState(state)) return handleCalendarConnect(request, state);

  try {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code');
    const error = searchParams.get('error');

    if (error) {
      const html = `
        <!DOCTYPE html>
        <html>
          <head>
            <title>Authentication Failed</title>
          </head>
          <body>
            <script>
              if (window.opener) {
                window.opener.postMessage(
                  {
                    type: 'GOOGLE_AUTH_ERROR',
                    error: ${JSON.stringify(error)}
                  },
                  window.location.origin
                );
              }
              window.close();
            </script>
            <p>Authentication failed. This window will close automatically.</p>
          </body>
        </html>
      `;

      return new NextResponse(html, {
        headers: { 'Content-Type': 'text/html' },
      });
    }

    if (!code) {
      const html = `
        <!DOCTYPE html>
        <html>
          <head>
            <title>Authentication Failed</title>
          </head>
          <body>
            <script>
              if (window.opener) {
                window.opener.postMessage(
                  {
                    type: 'GOOGLE_AUTH_ERROR',
                    error: 'no_code'
                  },
                  window.location.origin
                );
              }
              window.close();
            </script>
            <p>Authentication failed. This window will close automatically.</p>
          </body>
        </html>
      `;

      return new NextResponse(html, {
        headers: { 'Content-Type': 'text/html' },
      });
    }

    // Exchange code for tokens on the server side, with the platform's one OAuth client.
    const result = await exchangeCode(code);

    if (!result.ok) {
      platform.error('Token exchange error:', result.error);

      const html = `
        <!DOCTYPE html>
        <html>
          <head>
            <title>Authentication Failed</title>
          </head>
          <body>
            <script>
              if (window.opener) {
                window.opener.postMessage(
                  {
                    type: 'GOOGLE_AUTH_ERROR',
                    error: 'token_exchange_failed'
                  },
                  window.location.origin
                );
              }
              window.close();
            </script>
            <p>Authentication failed. This window will close automatically.</p>
          </body>
        </html>
      `;

      return new NextResponse(html, {
        headers: { 'Content-Type': 'text/html' },
      });
    }

    const { tokens } = result;

    // Send access token back to opener
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Authentication Successful</title>
        </head>
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage(
                {
                  type: 'GOOGLE_AUTH_SUCCESS',
                  accessToken: ${JSON.stringify(tokens.access_token)}
                },
                window.location.origin
              );
            }
            window.close();
          </script>
          <p>Authentication successful! This window will close automatically.</p>
        </body>
      </html>
    `;

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html' },
    });

  } catch (error) {
    platform.error('OAuth callback error:', error);
    const html = `
      <!DOCTYPE html>
      <html>
        <head>
          <title>Authentication Failed</title>
        </head>
        <body>
          <script>
            if (window.opener) {
              window.opener.postMessage(
                { type: 'GOOGLE_AUTH_ERROR', error: 'auth_failed' },
                window.location.origin
              );
            }
            window.close();
          </script>
          <p>Authentication failed. This window will close automatically.</p>
        </body>
      </html>
    `;

    return new NextResponse(html, {
      headers: { 'Content-Type': 'text/html' },
    });
  }
}