// Part sizes for the media endpoint. Each part is base64 in one Serverless response.
// The Mini App asks for the large size first and drops to the small one if the platform
// refuses it. Both are divisible by 3, so base64 parts stay clean.
export const SMALL_CHUNK = 384 * 1024; // 393216
export const LARGE_CHUNK = 1536 * 1024; // 1.5 MB

// Only the large size is honoured when asked for; anything else gets the small size.
export function chunkFor(requested) {
    return Number(requested) === LARGE_CHUNK ? LARGE_CHUNK : SMALL_CHUNK;
}
