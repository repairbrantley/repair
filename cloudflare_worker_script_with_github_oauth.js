// Cloudflare Worker with Static Assets + GitHub OAuth for Decap CMS
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Handle /api/auth for Decap CMS GitHub Login
    if (url.pathname === "/api/auth") {
      const code = url.searchParams.get("code");

      // Step 1: No code yet -> redirect user to GitHub login screen
      if (!code) {
        const githubAuthUrl =
          "https://github.com/login/oauth/authorize" +
          `?client_id=${encodeURIComponent(env.GITHUB_CLIENT_ID)}` +
          "&scope=repo,user";
        return Response.redirect(githubAuthUrl, 302);
      }

      // Step 2: GitHub sent back a code -> exchange it for an access token
      try {
        const tokenRes = await fetch("https://github.com/login/oauth/access_token", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            accept: "application/json",
          },
          body: JSON.stringify({
            client_id: env.GITHUB_CLIENT_ID,
            client_secret: env.GITHUB_CLIENT_SECRET,
            code,
          }),
        });

        const data = await tokenRes.json();

        if (data.error) {
          return new Response(
            `GitHub OAuth Error: ${data.error_description || data.error}`,
            { status: 400, headers: { "content-type": "text/plain" } }
          );
        }

        // Step 3: Send the token back to the Decap CMS popup window and close it
        const payload = JSON.stringify({
          token: data.access_token,
          provider: "github",
        });

        const html = `<!DOCTYPE html>
<html>
  <body>
    <script>
      (function () {
        function receiveMessage(e) {
          window.opener.postMessage(
            'authorization:github:success:${payload}',
            e.origin
          );
          window.removeEventListener("message", receiveMessage, false);
        }
        window.addEventListener("message", receiveMessage, false);
        window.opener.postMessage("authorizing:github", "*");
      })();
    </script>
  </body>
</html>`;

        return new Response(html, {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        });
      } catch (err) {
        return new Response(`Server Error: ${err.message}`, { status: 500 });
      }
    }

    // For every other URL (index.html, /admin/, images, etc.), serve the static site
    return env.ASSETS.fetch(request);
  },
};