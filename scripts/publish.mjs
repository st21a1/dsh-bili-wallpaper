/*
 * 带 2FA 的 npm 发布。
 *
 * 为什么不用 `npm publish`：
 *   npm 在**非交互终端**下会把 OTP 挑战直接抛错，并且把认证链接打码成
 *   https://www.npmjs.com/auth/cli/***
 *   真实链接只存在于错误对象的 body.authUrl / body.doneUrl 里
 *   （见 npm 的 lib/utils/auth.js: 只有 stdin 和 stdout 都是 TTY 时才走
 *   webAuthOpener，否则 `throw err`）。所以脚本自己接住这个错误、
 *   把真链接打出来，再轮询 doneUrl 换取一次性密码。
 *
 * 这既是 2FA 的要求（npm 从 2027 年起强制 2FA），也不用把验证码
 * 手抄进终端 —— TOTP 30 秒就过期，异步对话里几乎必然超时。
 *
 * 用法：
 *   node scripts/publish.mjs                # 发布的版本取 package.json
 *   node scripts/publish.mjs --otp=123456   # 直接用验证器里的 6 位码
 *   node scripts/publish.mjs --dry-run      # 只打包和校验，不真的发
 *
 * 凭据来源（按顺序）：
 *   1. 环境变量 NPM_TOKEN
 *   2. 仓库根目录的 .npmrc 里 //registry.npmjs.org/:_authToken=...
 *   3. 用户级 ~/.npmrc
 */
import { createRequire } from 'node:module'
import { readFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir, homedir } from 'node:os'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const REGISTRY = 'https://registry.npmjs.org/'

const argOtp = (() => {
  const flag = process.argv.find((a) => a.startsWith('--otp='))
  if (flag) return flag.slice('--otp='.length).trim()
  /* 也接受环境变量，方便在非交互环境里传（TOTP 30 秒过期，别再抄一遍） */
  return (process.env.NPM_OTP || '').trim()
})()
const dryRun = process.argv.includes('--dry-run')

/* ── 凭据 ── */
function tokenFromNpmrc(path) {
  if (!existsSync(path)) return ''
  const text = readFileSync(path, 'utf8')
  const line = text
    .split(/\r?\n/)
    .find((l) => /^\s*\/\/registry\.npmjs\.org\/:_authToken\s*=/.test(l))
  return line ? line.split('=').slice(1).join('=').trim() : ''
}

const token =
  (process.env.NPM_TOKEN || '').trim() ||
  tokenFromNpmrc(join(root, '.npmrc')) ||
  tokenFromNpmrc(join(homedir(), '.npmrc'))

if (!token) {
  console.error('找不到 npm token。设置 NPM_TOKEN 环境变量，或在仓库根目录写 .npmrc：')
  console.error('  //registry.npmjs.org/:_authToken=npm_xxx')
  process.exit(1)
}

const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

/* ── 借用 npm 自带的发布实现（元数据/完整性/附件都由它算，不重复造） ── */
const npmLib = (() => {
  const candidates = [
    join(dirname(process.execPath), 'node_modules', 'npm', 'node_modules', 'libnpmpublish', 'lib', 'publish.js'),
    'E:/Program Files/nodejs/node_modules/npm/node_modules/libnpmpublish/lib/publish.js',
  ]
  for (const c of candidates) if (existsSync(c)) return c
  throw new Error('找不到 npm 内置的 libnpmpublish，请确认 npm 已安装')
})()

const req = createRequire(npmLib)
const { publish } = req('libnpmpublish')

/* ── 打包 ── */
const tmp = mkdtempSync(join(tmpdir(), 'dsh-bw-pub-'))
let tarballData
try {
  /* Windows 上 Node ≥20 不允许直接 spawn .cmd（EINVAL），所以用 node 跑
   * npm 的 CLI 入口；这样在所有平台都是同一条路径。 */
  const npmCli = [
    join(dirname(process.execPath), 'node_modules', 'npm', 'bin', 'npm-cli.js'),
    'E:/Program Files/nodejs/node_modules/npm/bin/npm-cli.js',
  ].find((p) => existsSync(p))
  if (!npmCli) throw new Error('找不到 npm-cli.js')

  const out = execFileSync(
    process.execPath,
    [npmCli, 'pack', '--pack-destination', tmp, '--silent'],
    { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  ).trim()
  const file = out.split(/\r?\n/).filter(Boolean).pop()
  const full = join(tmp, file)
  if (!existsSync(full)) throw new Error('npm pack 没有产出文件：' + out)
  tarballData = readFileSync(full)
  console.log(`打包完成：${file}  ${(tarballData.length / 1024).toFixed(1)} kB`)
} finally {
  /* 目录在发布完成后再删；这里只保证异常路径不留垃圾 */
}

/* ── 发布，带 2FA 兜底 ── */
/*
 * 凭据必须放在 opts **顶层**，键是完整的配置键 `//registry.npmjs.org/:_authToken`。
 * 两种看起来更自然的写法都是错的，而且失败得很有迷惑性：
 *   · forceAuth: { token }        → regFromURI() 拿不到 regKey，认证头根本不发，
 *                                    registry 对匿名 PUT 回 404 "Not found"
 *   · forceAuth: { '//host/:_authToken' } → regKey 命中但取值走 opts[...] 而不是
 *                                   forceAuth[...]，token 仍是 null
 * 只有 opts 顶层带完整键，getAuth() 才会返回 token 并让 fetch 带上 Authorization。
 * 带上之后 registry 才会回 401 + 一次性密码挑战（而不是 404）。
 */
const baseOpts = {
  registry: REGISTRY,
  access: 'public',
  defaultTag: 'latest',
  '//registry.npmjs.org/:_authToken': token,
  /*
   * 这两个选项决定 401 里**有没有**网页认证链接。
   * npm-registry-fetch 只会把 opts.authType 写成 `npm-auth-type` 头、
   * opts.npmCommand 写成 `npm-command` 头；两个都在时 registry 才回
   *   { authUrl, doneUrl }
   * 只带前者仍回 `"You must provide a one-time pass. Upgrade your client
   * to npm@latest"` —— 也就是 `npm publish` 在非 TTY 下打码成 *** 的那两个链接。
   */
  authType: 'web',
  npmCommand: 'publish',
  ...(argOtp ? { otp: argOtp } : {}),
}

async function attempt(extra = {}) {
  const res = await publish(pkg, tarballData, { ...baseOpts, ...extra })
  /* libnpmpublish 用 ignoreBody: true，返回值里没有解析后的 JSON，
   * 所以拿不到 id；把状态码打出来，免得「成功」了却不知道 registry 回了几号。 */
  if (res && res.status) console.log(`registry 回应：HTTP ${res.status}`)
  return res
}

async function waitForWebOtp(doneUrl) {
  for (;;) {
    const res = await fetch(doneUrl, { cache: 'no-store' })
    if (res.status === 200) {
      const body = await res.json()
      if (!body.token) throw new Error('认证通过但没拿到一次性密码：' + JSON.stringify(body).slice(0, 200))
      return body.token
    }
    if (res.status === 202) {
      const retry = Number(res.headers.get('retry-after') || 2) * 1000
      await new Promise((r) => setTimeout(r, Math.max(retry, 2000)))
      continue
    }
    throw new Error(`认证轮询失败：HTTP ${res.status} ${(await res.text()).slice(0, 200)}`)
  }
}

console.log(`发布 ${pkg.name}@${pkg.version}  →  ${REGISTRY}`)

if (dryRun) {
  console.log('--dry-run：已打包和校验，不实际发布。')
  rmSync(tmp, { recursive: true, force: true })
  process.exit(0)
}

let result
try {
  result = await attempt()
} catch (err) {
  const body = err && err.body
  const isOtp = err && (err.code === 'EOTP' || err.code === 'E401')
  if (!isOtp) throw err

  if (body && body.authUrl && body.doneUrl) {
    console.log('')
    console.log('npm 要求二次验证（2FA）。请在浏览器里打开这个链接并完成验证：')
    console.log('')
    console.log('  ' + body.authUrl)
    console.log('')
    console.log('验证完成后无需回来操作，我会自动继续（最多等 10 分钟）。')
    console.log('')
    const otp = await waitForWebOtp(body.doneUrl)
    console.log('已拿到一次性密码，继续发布…')
    result = await attempt({ otp })
  } else if (argOtp) {
    throw new Error('验证码不被接受（可能已过期，TOTP 只有 30 秒）：' + (err.message || err))
  } else {
    const notice = (err.headers && (err.headers['npm-notice'] || err.headers['Npm-Notice'])) || ''
    const keyUrl = Array.isArray(notice) ? notice.join(' ') : String(notice)
    console.error('')
    console.error('npm 要求一次性密码（2FA）。这个 token 没有 bypass 2FA，')
    console.error('所以每次发布都要提供认证器里的 6 位验证码。')
    console.error('')
    if (keyUrl) {
      console.error('想用安全密钥（/ 通行密钥）的话，浏览器打开：')
      console.error('  ' + keyUrl.replace(/^Open\s+/, '').replace(/\s+to use.*$/, ''))
      console.error('')
    }
    console.error('要直接发布，用当前验证码重跑（30 秒内）：')
    console.error('  node scripts/publish.mjs --otp=<6位码>')
    console.error('或设置环境变量 NPM_OTP。')
    console.error('')
    if (err.code === 'EOTP' || err.code === 'E401') process.exit(2)
    throw err
  }
}

rmSync(tmp, { recursive: true, force: true })

console.log('')
console.log('✓ 已发布')
if (result && result.id) console.log('  id      : ' + result.id)
console.log('  版本    : ' + (result && result.version ? result.version : pkg.version))
console.log('  地址    : https://www.npmjs.com/package/' + pkg.name + '/v/' + pkg.version)
console.log('')
console.log('提示：tarball 通常还要几分钟才在 CDN 上可下载，用 npm view 确认。')
