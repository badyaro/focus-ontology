// SPDX-FileCopyrightText: 2026 Institute of Software Systems, NAS of Ukraine
// SPDX-License-Identifier: Apache-2.0

/**
 * setup.js — поліфіл Web Crypto для node:test.
 *
 * oxigraph (WASM) звертається до `crypto.getRandomValues` навіть коли
 * функціонал самого тесту його не використовує; у Node ця глобальна змінна
 * відсутня за умовчанням — `Web Crypto API is unavailable`. У браузері
 * Web Crypto є завжди, цей файл там не потрібен.
 */
import { webcrypto } from "node:crypto";

if (typeof globalThis.crypto === "undefined") {
  globalThis.crypto = webcrypto;
}
