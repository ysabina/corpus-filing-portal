"""Vercel entry point: Vercel's Python runtime serves the FastAPI `app` found here."""
from corpus.api.main import app

__all__ = ["app"]
