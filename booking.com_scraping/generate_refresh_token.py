import json
import os
import secrets
import threading
import webbrowser
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlparse

import requests


BASE_DIR = Path(__file__).resolve().parent
CLIENT_SECRET_FILE = os.getenv(
    "GOOGLE_CLIENT_SECRET_FILE",
    str(BASE_DIR / "client_secret.json"),
)
SCOPES = [
    "https://mail.google.com/",
]


class OAuthCallbackHandler(BaseHTTPRequestHandler):
    server_version = "OAuthCallback/1.0"

    def do_GET(self):
        parsed = urlparse(self.path)
        params = parse_qs(parsed.query)
        self.server.callback_path = parsed.path
        self.server.query_params = params

        if "error" in params:
            body = "Google OAuth returned an error. You can close this tab."
            status_code = 400
        elif "code" in params:
            body = "Authorization received. You can close this tab and return to the terminal."
            status_code = 200
        else:
            body = "No authorization code was received. You can close this tab."
            status_code = 400

        self.send_response(status_code)
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        self.wfile.write(body.encode("utf-8"))

    def log_message(self, format, *args):
        return


def find_client_secret_file() -> Path:
    env_path = os.getenv("GOOGLE_CLIENT_SECRET_FILE", "").strip()
    candidates = []

    if env_path:
        candidates.append(Path(env_path))

    candidates.append(Path(CLIENT_SECRET_FILE))
    candidates.extend(BASE_DIR.glob("client_secret*.json"))
    candidates.extend((Path.home() / "Downloads").glob("client_secret*.json"))

    seen = set()
    for candidate in candidates:
        try:
            resolved = candidate.expanduser()
        except Exception:
            resolved = candidate
        key = str(resolved)
        if key in seen:
            continue
        seen.add(key)
        if resolved.exists():
            return resolved

    raise FileNotFoundError(
        "Client secret file not found. Set GOOGLE_CLIENT_SECRET_FILE or place the JSON in the "
        f"project folder or Downloads folder. Looked for files like: {CLIENT_SECRET_FILE}"
    )


def load_client_config(client_secret_file: str | Path | None = None):
    client_secret_path = Path(client_secret_file) if client_secret_file else find_client_secret_file()
    if not client_secret_path.exists():
        raise FileNotFoundError(
            "Client secret file not found. Set GOOGLE_CLIENT_SECRET_FILE or place the JSON at "
            f"{client_secret_path}"
        )

    with client_secret_path.open("r", encoding="utf-8") as fh:
        data = json.load(fh)

    config = data.get("web") or data.get("installed")
    if not config:
        raise ValueError("The client secret JSON must contain either a 'web' or 'installed' section.")

    redirect_uris = config.get("redirect_uris") or []
    if not redirect_uris:
        raise ValueError("No redirect URIs found in the client secret JSON.")

    redirect_uri = redirect_uris[0]
    return {
        "client_id": config["client_id"],
        "client_secret": config["client_secret"],
        "redirect_uri": redirect_uri,
        "auth_uri": config.get("auth_uri", "https://accounts.google.com/o/oauth2/auth"),
        "token_uri": config.get("token_uri", "https://oauth2.googleapis.com/token"),
    }


def start_callback_server(host: str, port: int):
    server = HTTPServer((host, port), OAuthCallbackHandler)
    server.query_params = {}
    server.callback_path = ""
    thread = threading.Thread(target=server.handle_request, daemon=True)
    thread.start()
    return server, thread


def build_auth_url(config, state: str):
    query = {
        "client_id": config["client_id"],
        "redirect_uri": config["redirect_uri"],
        "response_type": "code",
        "scope": " ".join(SCOPES),
        "access_type": "offline",
        "prompt": "consent",
        "include_granted_scopes": "true",
        "state": state,
    }
    return f'{config["auth_uri"]}?{urlencode(query)}'


def exchange_code_for_tokens(config, code: str):
    response = requests.post(
        config["token_uri"],
        data={
            "code": code,
            "client_id": config["client_id"],
            "client_secret": config["client_secret"],
            "redirect_uri": config["redirect_uri"],
            "grant_type": "authorization_code",
        },
        timeout=30,
    )

    try:
        data = response.json()
    except ValueError:
        data = {"raw_response": response.text}

    if not response.ok:
        raise RuntimeError(
            f"Token exchange failed with HTTP {response.status_code}: "
            f"{json.dumps(data, ensure_ascii=False)}"
        )

    return data


def request_refresh_token_interactive(
    client_secret_file: str | Path | None = None,
    timeout_seconds: int = 300,
    open_browser: bool = True,
):
    config = load_client_config(client_secret_file)
    parsed_redirect = urlparse(config["redirect_uri"])
    host = parsed_redirect.hostname or "localhost"
    port = parsed_redirect.port or 80

    if parsed_redirect.scheme != "http" or not parsed_redirect.hostname:
        raise ValueError(
            "This helper expects an http://localhost-style redirect URI in the client secret JSON."
        )

    state = secrets.token_urlsafe(24)
    auth_url = build_auth_url(config, state)

    server, thread = start_callback_server(host, port)
    print("Opening Google consent screen in your browser...")
    print(f"If it does not open, visit:\n{auth_url}\n")
    if open_browser:
        webbrowser.open(auth_url)

    thread.join(timeout=timeout_seconds)
    server.server_close()

    params = server.query_params
    if not params:
        raise TimeoutError("Timed out waiting for the Google OAuth callback.")

    if params.get("state", [""])[0] != state:
        raise RuntimeError("State mismatch in OAuth callback.")

    if "error" in params:
        raise RuntimeError(f"OAuth consent failed: {params['error'][0]}")

    code = params.get("code", [""])[0]
    if not code:
        raise RuntimeError("No authorization code received from Google.")

    token_data = exchange_code_for_tokens(config, code)
    refresh_token = token_data.get("refresh_token")

    if not refresh_token:
        raise RuntimeError(
            "Google did not return a refresh token. Revoke the app's access in your Google "
            "account and run this helper again so consent is re-issued."
        )

    return refresh_token


def main():
    refresh_token = request_refresh_token_interactive()

    print("\nRefresh token generated successfully.\n")
    print(f"GOOGLE_REFRESH_TOKEN={refresh_token}\n")
    print("Paste that value into your .env file.")


if __name__ == "__main__":
    main()
