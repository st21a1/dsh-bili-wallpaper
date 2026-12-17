/*
 * npm 发布凭据到期提醒。
 *
 * 背景：npm 的 Granular Access Token 有硬性过期时间（最长一年），
 * 到期后 npm publish 会直接 401/403 —— 而这个失败发生在版本号、
 * 提交、tag、Release 全都做完之后，最容易被漏掉的就是「npm 上其实
 * 还是旧版本」。这里把 token 的到期日记在仓库里，发布前跑一遍，
 * 剩下不到 45 天就大声提醒，已过期则直接失败。
 *
 * 记录只写**到期日期**，不写 token 本身 —— 凭据永远不进仓库。
 *
 * 用法：
 *   node scripts/check-npm-token.mjs          # 检查，临期/过期时非零退出
 *   node scripts/check-npm-token.mjs --quiet  # 仅过期时非零退出
 *
 * 换 token 后记得同时更新下面的 EXPIRES。
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(dirname(fileURLToPath(import.meta.url)))

/* 换 token 时改这一行（ISO 日期，UTC） */
const EXPIRES = '2027-03-17'

const WARN_DAYS = 45
const quiet = process.argv.includes('--quiet')

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

if (!/^\d{4}-\d{2}-\d{2}$/.test(EXPIRES)) {
  console.error(`scripts/check-npm-token.mjs 里的 EXPIRES 格式不对：${EXPIRES}`)
  process.exit(1)
}

const now = Date.now()
const end = Date.parse(EXPIRES + 'T00:00:00Z')
if (Number.isNaN(end)) {
  console.error(`EXPIRES 无法解析为日期：${EXPIRES}`)
  process.exit(1)
}

const days = Math.floor((end - now) / 86400000)
const label = `npm 发布凭据到期日 ${EXPIRES}`
const want = pkg.version

if (days < 0) {
  console.error(`\n✗ ${label} —— 已过期 ${-days} 天。`)
  console.error('  npm publish 现在会失败，请重新生成 Granular Access Token：')
  console.error('  https://www.npmjs.com/settings/st21a1/tokens/granular-access-tokens/new')
  console.error('    · Permissions: Read and write')
  console.error('    · 勾选 bypass 2FA')
  console.error('    · Packages and scopes: 选 All packages（不要只选 @st21a1 这个 scope，')
  console.error('      本包名 dsh-bili-wallpaper 没有 scope，带 scope 的令牌发不出去）')
  console.error('  换好后同步更新 scripts/check-npm-token.mjs 里的 EXPIRES。\n')
  process.exit(1)
}

if (days <= WARN_DAYS) {
  console.warn(`\n⚠ ${label} —— 只剩 ${days} 天。`)
  console.warn('  建议趁这次发布顺手换一个新 token，')
  console.warn('  并同步更新 scripts/check-npm-token.mjs 里的 EXPIRES。\n')
  if (!quiet) process.exit(0)
} else if (!quiet) {
  console.log(`✓ ${label} —— 还有 ${days} 天，足够发布 ${want}。`)
}

process.exit(0)
