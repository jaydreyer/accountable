"""Prefixed random IDs, such as `deal_8f2k3m9q`."""

import random
import secrets
import string

_ALPHABET = string.ascii_lowercase + string.digits


def new_id(prefix: str, rng: random.Random | None = None) -> str:
    if rng is None:
        part = "".join(secrets.choice(_ALPHABET) for _ in range(10))
    else:
        part = "".join(rng.choice(_ALPHABET) for _ in range(10))
    return f"{prefix}_{part}"
