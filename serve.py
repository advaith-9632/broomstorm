#!/usr/bin/env python3
"""Local server for the Broomstorm game:  python3 serve.py  ->  http://localhost:8140"""
import http.server, functools, os
PORT = int(os.environ.get('PORT', 8140))
class H(http.server.SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'   # keep connections open: a page load asks for ~80 files
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.mjs': 'text/javascript'}
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def log_message(self, *a): pass
class S(http.server.ThreadingHTTPServer):
    request_queue_size = 128         # Python's default of 5 drops requests in a burst
S(('127.0.0.1', PORT), functools.partial(H, directory=os.path.dirname(os.path.abspath(__file__)))).serve_forever()
