// The Solana libraries expect Node's Buffer.
import { Buffer } from "buffer";

(globalThis as unknown as { Buffer: typeof Buffer }).Buffer ??= Buffer;

// The Solana libraries also expect Node's "global".
(globalThis as unknown as { global: typeof globalThis }).global ??= globalThis;
