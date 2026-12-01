/** Xシェア用テキストの公開URL・ハッシュタグ付与 */

export const SHARE_HASHTAG = '#スクールアイドルダンジョン探索'

function currentOrigin(): string | null {
  if (typeof globalThis === 'undefined') return null
  const loc = (globalThis as { location?: { origin?: string } }).location
  return loc?.origin ?? null
}

/** localhost / プライベートホストでは公開URLを付けない */
export function resolvePublicSiteUrl(origin?: string | null): string | null {
  const value = origin === undefined ? currentOrigin() : origin
  if (!value) return null
  try {
    const host = new URL(value).hostname
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '0.0.0.0' ||
      host.endsWith('.local')
    ) {
      return null
    }
  } catch {
    return null
  }
  return value.replace(/\/$/, '')
}

/** 投稿本文末尾にハッシュタグと公開URLを付与 */
export function withShareFooter(body: string, origin?: string | null): string {
  const lines = [body.trimEnd(), '', SHARE_HASHTAG]
  const site = resolvePublicSiteUrl(origin)
  if (site) lines.push(site)
  return lines.join('\n')
}
