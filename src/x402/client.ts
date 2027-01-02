import crypto from "crypto";
import { X402PaymentRequirement, X402Receipt } from "../types";

export class X402PaymentHandler {
  private readonly privateKey: string;
  public readonly accountAddress: string;

  constructor(privateKey: string, accountAddress: string) {
    this.privateKey = privateKey;
    this.accountAddress = accountAddress;
  }

  /**
   * Parse a `WWW-Authenticate` header from an HTTP 402 Payment Required response
   * into an {@link X402PaymentRequirement}.
   *
   * The header is expected to be a comma-separated list of `key=value` pairs
   * (for example `x402 payee=0xabc, amount=100, token=0xdef, nonce=1, expiry=1700000000000`).
   * Recognized keys are `payee`, `amount`, `token`, `nonce`, and `expiry`; any
   * unrecognized pairs are ignored. Defaults of `scheme: "x402"`, `chainId: 2368`,
   * and `network: "kite-testnet"` are applied before parsing.
   *
   * Malformed segments (empty segments, pairs without `=`, or pairs with an
   * empty value) are skipped rather than coerced, so a trailing comma or a
   * stray token never produces `undefined`/`NaN` fields. Non-numeric `amount`
   * or `expiry` values are likewise skipped.
   *
   * @param headerValue - Raw `WWW-Authenticate` header value from the 402 response.
   * @returns The parsed payment requirement. Fields absent from the header are
   *          left undefined, so callers should validate required fields before use.
   */
  public parseChallenge(headerValue: string): X402PaymentRequirement {
    const parts = headerValue.split(",").map((s) => s.trim());
    const result: Partial<X402PaymentRequirement> = {
      scheme: "x402",
      chainId: 2368,
      network: "kite-testnet",
    };

    for (const part of parts) {
      if (!part) continue;

      const [key, val] = this.parseHeaderPair(part);
      if (!key || val === undefined || val === "") continue;

      if (key === "payee") result.payee = val;
      if (key === "amount") {
        try {
          result.amount = BigInt(val);
        } catch {
          // skip malformed numeric amount
        }
      }
      if (key === "token") result.tokenAddress = val;
      if (key === "nonce") result.nonce = val;
      if (key === "expiry") {
        const expiry = parseInt(val, 10);
        if (!Number.isNaN(expiry)) result.expiry = expiry;
      }
    }

    return result as X402PaymentRequirement;
  }

  /**
   * Splits a single `key=value` header pair and strips surrounding quotes.
   *
   * Both the key and value are trimmed of whitespace, and any leading/trailing
   * double quotes are removed from each component.
   *
   * @param part - A single comma-separated header segment, e.g. `amount="100"`.
   * @returns A `[key, value]` tuple. If no `=` is present, `value` is `undefined`.
   */
  private parseHeaderPair(part: string): [string, string] {
    const [key, val] = part.split("=").map((v) => v.trim().replace(/^"|"$/g, ""));
    return [key, val];
  }

  /**
   * Generate a signed cryptographic receipt satisfying the given x402 challenge.
   *
   * A random receipt id is created, the current timestamp is captured, and an
   * HMAC-SHA256 signature is computed over the receipt id, payer, payee, amount,
   * nonce, and timestamp using the handler's private key. The returned receipt
   * can be presented to the payee to prove payment intent.
   *
   * @param req - The parsed payment requirement from {@link parseChallenge}.
   * @returns A signed {@link X402Receipt} bound to this handler's account address.
   */
  public generateReceipt(req: X402PaymentRequirement): X402Receipt {
    const receiptId = `rcpt_${crypto.randomBytes(12).toString("hex")}`;
    const timestamp = Date.now();
    const digestPayload = `${receiptId}:${this.accountAddress}:${req.payee}:${req.amount}:${req.nonce}:${timestamp}`;
    const signature = crypto.createHmac("sha256", this.privateKey).update(digestPayload).digest("hex");

    return {
      receiptId,
      payer: this.accountAddress,
      payee: req.payee,
      amount: req.amount,
      signature,
      timestamp,
    };
  }

  /**
   * Verify receipt authenticity on the payee side.
   *
   * The receipt is considered valid only when all of the following hold:
   * - The receipt payee matches the requirement payee (case-insensitive).
   * - The receipt amount is greater than or equal to the required amount.
   * - The current time is not past the requirement expiry.
   * - A non-empty signature is present.
   *
   * Note: this performs structural and freshness checks only; it does not
   * recompute the HMAC signature against the payer's key.
   *
   * @param receipt - Receipt produced by {@link generateReceipt}.
   * @param req - The original payment requirement to validate against.
   * @returns `true` if the receipt satisfies the checks above, otherwise `false`.
   */
  public verifyReceipt(receipt: X402Receipt, req: X402PaymentRequirement): boolean {
    if (receipt.payee.toLowerCase() !== req.payee.toLowerCase()) return false;
    if (receipt.amount < req.amount) return false;
    if (Date.now() > req.expiry) return false;
    return Boolean(receipt.signature && receipt.signature.length > 0);
  }
}
