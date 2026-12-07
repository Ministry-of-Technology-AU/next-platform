import "server-only"

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto"

/**
 * AES-256-GCM for Google refresh tokens before they reach Strapi (MeetCat PRD §9).
 * Stored form: "v1:<iv>:<tag>:<ciphertext>", each part base64url. The version prefix lets a
 * new key or algorithm be introduced later without breaking tokens already stored.
 *
 * The key is 32 random bytes, base64, in GOOGLE_TOKEN_ENCRYPTION_KEY. Read once here; any
 * call fails closed when it's missing or the wrong length.
 */

const RAW_KEY = process.env.GOOGLE_TOKEN_ENCRYPTION_KEY
const VERSION = "v1"
const IV_BYTES = 12

function key(): Buffer {
    if (!RAW_KEY) throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY is not set")
    const buffer = Buffer.from(RAW_KEY, "base64")
    if (buffer.length !== 32) throw new Error("GOOGLE_TOKEN_ENCRYPTION_KEY must be 32 bytes, base64")
    return buffer
}

export function encryptToken(plain: string): string {
    const iv = randomBytes(IV_BYTES)
    const cipher = createCipheriv("aes-256-gcm", key(), iv)
    const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()])
    const tag = cipher.getAuthTag()
    return [VERSION, iv.toString("base64url"), tag.toString("base64url"), ciphertext.toString("base64url")].join(":")
}

/** The plain token, or null when the stored value is malformed or was encrypted with another key. */
export function decryptToken(stored: string): string | null {
    const [version, iv, tag, ciphertext] = stored.split(":")
    if (version !== VERSION || !iv || !tag || !ciphertext) return null
    try {
        const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"))
        decipher.setAuthTag(Buffer.from(tag, "base64url"))
        return Buffer.concat([decipher.update(Buffer.from(ciphertext, "base64url")), decipher.final()]).toString("utf8")
    } catch (error) {
        // A missing key is a deploy problem, not a bad token: let it surface.
        if (error instanceof Error && error.message.startsWith("GOOGLE_TOKEN_ENCRYPTION_KEY")) throw error
        return null
    }
}
