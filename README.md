# kite-x402-batch-bundler

[![KiteAI Ecosystem](https://img.shields.io/badge/Ecosystem-KiteAI-blue.svg)](https://gokite.ai)
[![Protocol](https://img.shields.io/badge/Protocol-x402-purple.svg)](https://x402.org)
[![Network](https://img.shields.io/badge/Network-Kite_Testnet_(2368)-green.svg)](https://rpc-testnet.gokite.ai)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

> Optimal Transaction Packing & Calldata Compression Bundler for Kite Testnet

---

## 🌟 Overview

**`kite-x402-batch-bundler`** is an open-source, production-grade protocol component designed for the **KiteAI** autonomous agent economy. Built directly on top of the **HTTP 402 (x402)** micro-settlement standard and Kite Chain (`eip155:2368`), this module provides seamless, cryptographic payment verification, state synchronization, and verifiable computation for decentralized AI agents.

### 🎯 Key Highlights
* **Native x402 Integration**: Out-of-the-box support for RFC-compliant HTTP 402 payment challenges and instantaneous signed receipt generation.
* **Autonomous Agent Readiness**: Designed for unattended AI worker swarms, orchestrators, and automated DeFi / DePIN pipelines.
* **Tamper-Resistant Verification**: Cryptographically anchored digests ensuring data integrity across high-concurrency RPC invocations.
* **Zero External Bloat**: Clean TypeScript architecture with minimal dependencies, optimized for edge nodes and serverless runtimes.

---

## 🏗️ Architecture

```
[ AI Agent Client / Consumer ]
            |
            | 1. HTTP Request (No Payment)
            v
[ X402BatchBundler Gateway ]
            |
            | 2. HTTP 402 Payment Required (WWW-Authenticate: x402 ...)
            v
[ Client signs x402 Receipt (Kite Chain) ]
            |
            | 3. Retry with X-Payment-Receipt: <signature>
            v
[ X402BatchBundler Verified Execution & State Anchor ]
```

**How the handshake works:**
1. The client sends the operation request without payment. The bundler responds with `402 Payment Required` and a `WWW-Authenticate: x402 ...` challenge containing the required amount and settlement details.
2. The client signs an x402 receipt against Kite Chain (`eip155:2368`) and retries the same request with the signature in the `X-Payment-Receipt` header.
3. The bundler verifies the receipt, executes the operation, and returns the result together with a `payloadDigest` that anchors the execution state.

### Handshake at a glance

| Step | Request | Response | Client responsibility |
| ---- | ------- | -------- | --------------------- |
| 1 | `POST /operation` (no payment header) | `402 Payment Required` + `WWW-Authenticate: x402 ...` | Parse the challenge and read the required amount / settlement details. |
| 2 | — | — | Sign an x402 receipt for the challenge against `eip155:2368`. |
| 3 | Retry the **same** request with `X-Payment-Receipt: <signature>` | `200 OK` + `{ payloadDigest, ... }` | Persist `payloadDigest` to reconcile the result later. |

**Notes for integrators:**
* The retry in step 3 must reuse the exact request body from step 1; the receipt is bound to that payload.
* `payloadDigest` is deterministic for a given operation and receipt, so it can be used as an idempotency key when storing results.
* A `402` response is expected on the first attempt and is **not** an error — only treat it as a failure if the challenge cannot be parsed or the receipt is rejected on retry.

---

## 📦 Installation

```bash
# Clone the repository
git clone https://github.com/excitingrefre/kite-x402-batch-bundler.git
cd kite-x402-batch-bundler

# Install dependencies
npm install
```

**Prerequisites:**
* Node.js 18+ (or a compatible TypeScript runtime)
* A funded Kite Testnet account and its private key
* Network access to `https://rpc-testnet.gokite.ai`

---

## 🚀 Quick Start

```typescript
import { X402BatchBundler, X402PaymentHandler } from "@excitingrefre/kite-x402-batch-bundler";

// 1. Configure the Agent
const config = {
  agentId: "agent-alpha-01",
  accountAddress: "0xYourKiteAddress...",
  rpcEndpoint: "https://rpc-testnet.gokite.ai",
  settlementThreshold: 1000000n,
  timeoutMs: 5000,
};

// 2. Initialize the Engine
const engine = new X402BatchBundler(config, process.env.AGENT_PRIVATE_KEY!);
engine.initialize();

// 3. Process an autonomous task
const result = engine.processOperation({
  action: "agent_inference",
  parameters: { model: "deepseek-r1", context_window: 8192 }
});

console.log("Execution Digest:", result.payloadDigest);
```

**What to expect:**
* `engine.initialize()` connects to the configured RPC endpoint and prepares the bundler state. Call it once before processing operations.
* `engine.processOperation(...)` returns an object whose `payloadDigest` uniquely identifies the executed operation. Log or persist this digest to reconcile results later.
* The private key is read from `AGENT_PRIVATE_KEY`; export it in your shell or load it from your secret manager before running the snippet.

**Troubleshooting:**
* `ECONNREFUSED` / timeout errors usually mean `rpcEndpoint` is unreachable or `timeoutMs` is too low for the current network conditions.
* Signature or receipt errors typically indicate a mismatched `accountAddress` / private key pair or an unfunded testnet account.
* `402` responses on the first attempt are normal; if a retry with `X-Payment-Receipt` still returns `402`, the receipt was likely signed for a different payload or challenge.
* If `payloadDigest` changes between identical calls, confirm the request body is byte-for-byte identical and that the same receipt is being reused.

---

## 🧪 Testing

Run the included unit test suite:

```bash
npx ts-node test/engine.test.ts
```

All core state transitions and x402 payment handshakes are fully covered with deterministic assertions.

---

## 📄 License

This project is licensed under the **MIT License** - see the [LICENSE](LICENSE) file for details. Built with ❤️ for the KiteAI Autonomous Economy.
