"""Print a fresh VAPID key pair for Web Push wait alerts.

Usage:  python scripts/generate_vapid_keys.py
Set the printed values as Railway variables (BP_VAPID_*). The public key is served to browsers by
GET /api/v1/alerts/config, so the frontend needs no extra variable. Keep the private key secret and
don't rotate it casually: every browser subscription is tied to the public key.
"""
import base64

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec


def b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


key = ec.generate_private_key(ec.SECP256R1())
private_raw = key.private_numbers().private_value.to_bytes(32, "big")
public_raw = key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)

print(f"BP_VAPID_PUBLIC_KEY={b64url(public_raw)}")
print(f"BP_VAPID_PRIVATE_KEY={b64url(private_raw)}")
print("BP_VAPID_SUBJECT=https://cronoborder.com   # or a mailto: contact address")
