# Context 本地适配

版本 0.93.0+mathmodel.3，目标内核固定 0.2.2-rc.5。上游基线 dsh-context 0.93.0（commit 113ea7a41eae7e5b648b52006b393abc57045a6a）。

## 本轮策略：整体采纳上游 0.93.0，注册者归属修复已上游原生化

上一轮（0.85.1+mathmodel.2 / rc.3）本地保留 `src/host/attribution.ts` 注册者归属修复，并对官方 lib 做定点补丁，使 `tools.register` 的归属落到真实调用方（traced receiver 的 `ctx.fiber.name`）而非最近一次访问的插件，并在卸载时还原。

上游 0.93.0 的 lib 已原生包含同一修复：`ts`（解包 `cordis.original`）、`ns`（是否 traced view）、`rs`（取 traced receiver 的 fiber 名）与 `os(e,t)` 归属包装器逻辑与本地 attribution 完全一致——`o=rs(this)??a; o&&o!=='root'&&o!==i||(o=as(Error().stack))`，按真实接收者归属、卸载时 `c.register===l&&(c.register=s)` 还原。本地进阶被上游取代，无精华丢失。

因此本轮整体采纳上游 0.93.0 官方预构建 lib（不再本地编译、不再定点补丁）：

- 删除过时的本地 `src/host/attribution.ts`（及整个 src 树）：上游只发布 lib，归属修复已内联于 lib，本地源码不再需要。
- `lib/`、`locale/`、`icon.svg`、`README*.md`、`LICENSE`、`cordis.patch.yml` 全部取上游 0.93.0；`cordis.patch.yml` 本地与上游逐字节一致。
- `package.json` 取上游 0.93.0 基线（宽松 range 已接受 rc.5），仅保留本地标记：版本后缀 `+mathmodel.3`、`files` 保留 `MATHMODEL-PATCHES.md`（移除已删除的 `src/host/attribution.ts`）、`dsh.compatibility.dshReleases` 显式标注 `0.2.2-rc.5+`、`mathmodelAdaptation` 溯源块。

## 回归测试

`tests/reviewed-plugin-fixes.test.mjs` 的 Context 白盒夹具已重定基到上游 0.93.0 压缩产物的标识符（`ts`/`rs`/`as`/`is`/`Ko`/`Jo`），保留两条行为断言：register 转发完整选项与 traced receiver；交错注册归属真实调用方并在卸载时还原。六条回归测试全部通过。

## 完整性锁定

`scripts/reviewed-plugin-lock.json` 的 dsh-context 条目按 `reviewedPluginDigest`（SHA-256，排除 node_modules/.git/test/tests）重新计算 sha256，version=0.93.0+mathmodel.3，provenance.base=0.93.0、host=0.2.2-rc.5、commits=[113ea7a4…]。本地审计文档（本文件）随插件目录留存，供审计。