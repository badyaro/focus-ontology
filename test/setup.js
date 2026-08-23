// SPDX-FileCopyrightText: 2026 Institute of Software Systems, NAS of Ukraine
// SPDX-License-Identifier: Apache-2.0

/**
 * setup.js — Web Crypto polyfill for node:test.
 *
 * oxigraph (WASM) calls `crypto.getRandomValues` even when the test itself
 * does not use it, and in Node that global is absent by default —
 * `Web Crypto API is unavailable`. Browsers always provide Web Crypto, so
 * this file is not needed there.
 */
import { webcrypto } from "node:crypto";

if (typeof globalThis.crypto === "undefined") {
  globalThis.crypto = webcrypto;
}
