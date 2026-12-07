"""SMTP inbox for isolated Compose acceptance tests (Python 3.11)."""
import asyncore
import re
import smtpd
import threading
from email import message_from_bytes, policy
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote

codes = {}


class Mailbox(smtpd.SMTPServer):
    def process_message(self, peer, mailfrom, rcpttos, data, **kwargs):
        message = message_from_bytes(data, policy=policy.default)
        code = re.search(r"\b\d{6}\b", message.get_content()).group()
        for recipient in rcpttos:
            codes[recipient] = code


class Inbox(BaseHTTPRequestHandler):
    def do_GET(self):
        code = codes.get(unquote(self.path[1:]))
        self.send_response(200 if code else 404)
        self.end_headers()
        if code:
            self.wfile.write(code.encode())


Mailbox(("0.0.0.0", 1025), None)
threading.Thread(target=asyncore.loop, daemon=True).start()
ThreadingHTTPServer(("0.0.0.0", 8096), Inbox).serve_forever()
