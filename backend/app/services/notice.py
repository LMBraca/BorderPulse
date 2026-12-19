"""Tidy CBP's free-text port notices before they're stored and shown."""
from __future__ import annotations

import re

_PUNCT = re.compile(r"[^\w]+")


def _norm(word: str) -> str:
    return _PUNCT.sub("", word).lower()


def clean_notice(text: str | None) -> str | None:
    """Drop a phrase CBP repeats back-to-back (ignoring case and punctuation), e.g.
    "Go to www.getyouhome.gov for more information Go to www.GetYouHome.gov for more information."
    becomes "Go to www.getyouhome.gov for more information." Only runs of 4+ words count, so normal
    repeated words ("very very") are left alone."""
    if not text:
        return None
    words = text.split()
    changed = True
    while changed:
        changed = False
        for n in range(len(words) // 2, 3, -1):
            for i in range(0, len(words) - 2 * n + 1):
                if [_norm(w) for w in words[i:i + n]] == [_norm(w) for w in words[i + n:i + 2 * n]]:
                    # Keep the first copy, but take the second copy's last word so a closing period survives
                    words = words[:i + n - 1] + [words[i + 2 * n - 1]] + words[i + 2 * n:]
                    changed = True
                    break
            if changed:
                break
    return " ".join(words).strip() or None
