# Fusion 本地适配

版本 0.2.12+mathmodel.3，目标内核固定 0.2.2-rc.5。上游基线 dsh-model-fusion 0.2.12（commit e4f02836d7392dbeb063ac4e10f35be53809eba4）。

## 本轮策略：吸收上游 rc.5 原生 host，仅保留客户端注入

上一轮（0.2.11+mathmodel.2 / rc.3）本地自行把 host 桥接到 rc.3：展平 startActivation、精确 activation.dispose 回收、作用域 NativeToolExecutor、批次工具执行、LlmError.fromFailure、dsh-tools 导入路径修正。上游 0.2.12 的 host 已是 rc.5 原生实现，原生提供 scope.tools.restrict/get/schemas/resolve、批次 execute、具名子代理树（rootOf）与 activation 生命周期，上述本地桥接全部被上游取代。

因此本轮 host 与客户端产物整体采纳上游 0.2.12 预构建 lib（不再本地编译），src 同步为上游 rc.5 原生源码供审计。本地唯一保留的进阶是客户端注入修复：

- `src/client/index.ts` 第 13 行 `export const inject` 与第 24 行 `ctx.inject(['modelDirectories', …])` 均补入 `sessions`、`remote`、`remote.session`，使桌面数学建模版的 Fusion 配置 dock 能访问会话/远程数据。
- `lib/client.js`（上游压缩产物，反引号形态）对应两处 `const inject=[\`slots\`]` 与 `ctx.inject([\`modelDirectories\`]` 同步补入这三项；上游新增的 `ctx.inject([\`locale\`])` 语言绑定原样保留。

## 随上游移除

`src/host/tool-table.ts` 与 `lib/types/host/tool-table.d.ts` 已删除：上游 0.2.12 移除了 projectRoleTools/fusionToolDiagnostic，改由 rc.5 原生 scope.tools.restrict 承担工具角色限制，非本地进阶。

## 依赖与引脚

package.json 依赖集合与上游 0.2.12 完全一致（devDependencies 73、peerDependencies 28），按本地严格引脚约定渲染：dsh 家族精确 0.2.2-rc.5；cordis 开发期精确 4.1.0、peer ~4.1.0；schemastery 开发期精确 3.19.0、peer ~3.19.0；engines.node >=24.9.0、engines.dsh 精确 0.2.2-rc.5。随上游乐弃 dsh-invariants(dev) 与 dsh-tool-executor-native(peer)，补入上游新增 dsh-goal/dsh-error/dsh-working-directory(dev) 及 tsdown/lightningcss 构建工具声明。

## 完整性锁定

源码与构建产物分别锁定哈希于 `scripts/fusion-prebuilt-lock.json`（sourceSha256 = treeDigest(src)，libSha256 = treeDigest(lib)）；build-runtime.mjs 的 assertFusionLock 在哈希不符时中断构建。本轮 lib 为上游官方预构建产物 + 上述定向客户端补丁，非本地编译。本地审计文档（本文件、REBENCH_DEVIN/ROUND3/ROUND4.md）不随 FUSION_ASSETS 进入 profile。