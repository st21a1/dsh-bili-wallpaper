/**
 * 守住「包版本」与「/state 报告的版本」一致。
 *
 * 背景：宿主半端 `/state` 返回的 `version` 是写死在 index.js 里的字符串，
 * 而真正的包版本在 package.json。两者靠 `scripts/sync-version.mjs` 手动同步，
 * 没有进任何自动化流程 —— 0.3.5 就是这么发出去的：
 * package.json 已经是 0.3.5，index.js 仍写着 0.3.4，
 * 于是插件市场、日志、用户排查时的版本号全是旧的，很难判断装没装上新版。
 *
 * 现在 build.mjs 会在不一致时直接构建失败，本测试再独立守住一次，
 * 让 `npm test` 这类只跑测试的场景也能发现漂移。
 */
import { readFileSync } from 'node:fs'

const here = new URL('..', import.meta.url)
const pkg = JSON.parse(readFileSync(new URL('package.json', here), 'utf8'))
const host = readFileSync(new URL('index.js', here), 'utf8')

let failed = 0
const check = (name, ok, detail) => {
  if (!ok) failed++
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`)
}

/* ① package.json 的 version 必须是合法的 x.y.z / x.y.z-prerelease */
const semver = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/
check('package.json 的 version 是合法 semver', semver.test(pkg.version ?? ''), pkg.version)

/* ② index.js 里必须存在 version: 'x.y.z' 字面量（/state 用它回包） */
const declared = /version:\s*'([^']+)'/.exec(host)
check("index.js 里能找到 version: '<版本>' 字面量", Boolean(declared), declared ? declared[1] : '(未找到)')

/* ③ 两者必须相等 —— 这条是本次事故的直接回归项 */
check(
  'index.js 的版本号与 package.json 一致',
  Boolean(declared) && declared[1] === pkg.version,
  declared ? `${declared[1]} vs ${pkg.version}` : '-',
)

/* ④ /state 的版本必须取自该字面量，而不是又写死一份别的字符串 */
const stateBlock = /version:\s*'[^']+'[\s\S]{0,200}?\n\s*home:/.exec(host)
check('该字面量位于 /state 的回包对象中', Boolean(stateBlock), stateBlock ? '位置正确' : '未匹配到 /state 回包')

console.log(failed ? `\n${failed} 项未通过` : '\n全部通过：包版本与 /state 报告一致')
process.exit(failed ? 1 : 0)
