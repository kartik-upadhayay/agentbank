// The agent signs every payment request with its own private key. The bank checks the
// signature against the public key registered in the UAP registry (layer L1).

import { signObject, verifyObject } from "../crypto/sign.js";
import type { PaymentRequest, UnsignedPaymentRequest } from "../types.js";

export function signRequest(req: UnsignedPaymentRequest, agentSecretKeyB64: string): PaymentRequest {
  return { ...req, agentSignature: signObject(req, agentSecretKeyB64) };
}

export function verifyRequestSignature(req: PaymentRequest, agentPublicKeyB64: string): boolean {
  const { agentSignature, ...unsigned } = req;
  return verifyObject(unsigned, agentSignature, agentPublicKeyB64);
}
