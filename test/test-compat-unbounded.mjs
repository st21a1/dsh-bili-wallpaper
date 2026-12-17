/**
 * 守住「不因 DSH 版本被拒」这条约束。
 *
 * 背景：`engines.dsh` 一旦声明，就成为唯一判据（v0.2.1-alpha.3 起生效），
 * 而 0.x 上的 `^` 会归一化成 `>=0.2.0-rc.1 <0.3.0-0`，等于给后续每个
 * DSH 大版本都埋一次拒绝。历史事故：0.3.0 发布后插件被判定
 * `incompatible-version`，整个组合包被跳过。
 *
 * 因此本测试锁死三件事：
 *   1. 不声明 `engines.dsh`；
 *   2. 不声明任何 `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` 的 peerDependencies
 *      （缺少 engines.dsh 时，判定会退回 peer 规则，所以 peer 同样能造成版本上限）；
 *   3. `engines` 若存在必须是对象，且不能含 dsh 键。
 *
 * 这条约束的判定依据来自 DSH 自身 `dsh-app-boot` 的 `unmetRequirements()`：
 * 无 engines.dsh 且无 dsh peer 时直接返回 `{}`，`evaluatePluginCompatibility()`
 * 返回 undefined，即对运行时版本不作任何限制。
 */
import { readFileSync } from 'node:fs'

const here = new URL('..', import.meta.url)
const pkg = JSON.parse(readFileSync(new URL('package.json', here), 'utf8'))

let failed = 0
const check = (name, ok, detail) => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`)
}

/* ① engines 里不能出现 dsh */
const engines = pkg.engines
check('engines 存在时必须是对象', engines === undefined || (engines !== null && typeof engines === 'object' && !Array.isArray(engines)), engines === undefined ? '(未声明)' : typeof engines)
check(
  '不声明 engines.dsh（否则成为唯一判据并封住版本上限）',
  engines === undefined || !Object.hasOwn(engines, 'dsh'),
  engines === undefined ? '(无 engines)' : JSON.stringify(engines),
)

/* ② peerDependencies 里不能有任何 DSH 包 */
const peers = pkg.peerDependencies ?? {}
const dshPeers = Object.keys(peers).filter((n) => n === '@deepseek-ai/dsh' || n.startsWith('@deepseek-ai/dsh-'))
check(
  '无 @deepseek-ai/dsh* peerDependencies（缺失 engines.dsh 时会退回 peer 判定）',
  dshPeers.length === 0,
  dshPeers.length ? dshPeers.join(', ') : '(无)',
)

/* ③ 不能靠 workspace: 之类的协议绕过（workspace: 在 engines.dsh 中一律视为不兼容） */
const engineValues = Object.values(engines ?? {})
check(
  'engines 的值都不是 workspace: 协议',
  !engineValues.some((v) => typeof v === 'string' && v.startsWith('workspace:')),
  engineValues.join(', ') || '(空)',
)

/* ④ 客户端 inject 只能指向 0.3.x 真实存在的包（陈旧名字会导致边被静默跳过） */
const KNOWN_CLIENT_PACKAGES = new Set([
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-locale',
  '@deepseek-ai/dsh-client-ui-settings',
  '@deepseek-ai/dsh-client-connection',
  '@deepseek-ai/dsh-client-modules',
])
const inject = pkg.dsh?.client?.inject ?? []
const unknown = inject.filter((n) => !KNOWN_CLIENT_PACKAGES.has(n))
check(
  'dsh.client.inject 指向真实存在的客户端包',
  unknown.length === 0,
  unknown.length ? '未知: ' + unknown.join(', ') : inject.join(', '),
)

/* ⑤ 客户端 inject 必须覆盖插件实际用到的服务提供方 */
check(
  'inject 包含 slots / locale / settings 三个提供方',
  ['@deepseek-ai/dsh-client-ui-slots', '@deepseek-ai/dsh-client-locale', '@deepseek-ai/dsh-client-ui-settings'].every((n) => inject.includes(n)),
  inject.length + ' 项',
)

console.log(failed ? `\n${failed} 项未通过` : '\n全部通过：对 DSH 版本无任何约束')
process.exit(failed ? 1 : 0)
