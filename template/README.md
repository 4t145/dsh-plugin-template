# __PACKAGE_NAME__

__DESCRIPTION__

一个使用 TypeScript 编写的 [DeepSeek Harness](https://deepseek-harness.github.io/deepseek-harness/) 插件。插件是一个导出 `name` 与 `apply(ctx, config)` 的模块，通过 `ctx` 注册能力（工具、事件、服务等）。

## 项目结构

```
.
├── src/
│   └── index.ts          # 插件入口：name / inject / Config / apply
├── cordis.patch.yml      # dsh.bundle 清单引用的 patch（按包名解析，安装后生效）
├── cordis.dev.patch.yml  # 本地开发覆盖层（绝对路径指向 src/index.ts）
├── tsconfig.json         # 类型检查配置
├── tsconfig.build.json   # 构建配置（输出到 lib/）
└── package.json          # 含 dsh.bundle 清单
```

## 环境要求

- Node.js >= 22.6（本地开发直接加载 `.ts` 依赖 Node 的类型剥离能力）
- dsh CLI：源码检出中执行 `pnpm dsh ...`，或已发布版本 `npx @deepseek-ai/dsh ...`

## 本地开发（热更新）

插件源码改动无需重新构建即可加载：通过 `--patch` 传入生成的 `cordis.dev.patch.yml`（其中已写入 `src/index.ts` 的绝对路径）：

```sh
# 从 deepseek-harness 源码检出运行
pnpm dsh web --patch "$PWD/cordis.dev.patch.yml"

# 或使用已发布的 dsh CLI
npx @deepseek-ai/dsh web --patch "$PWD/cordis.dev.patch.yml"
```

启动后打开 http://127.0.0.1:3080，在终端可以看到 `[__PLUGIN_NAME__] plugin loaded` 日志。配合 `@deepseek-ai/cordis-plugin-hmr`，修改 `src/index.ts` 会触发插件热替换。

> 注意：Loader 以 profile 目录为基准解析 patch 中的相对路径，因此开发 patch 必须使用绝对路径。移动项目目录后请更新 `cordis.dev.patch.yml` 中的 `name`，或重新执行 `npx @4t145/create-dsh-plugin` 生成。

## 构建

```sh
npm install
npm run build     # tsc 输出 lib/index.js + lib/index.d.ts
npm run typecheck # 仅类型检查
```

## 安装进 profile（作为 dsh.bundle）

构建完成后，把本项目作为一个组合包（bundle）安装进 profile：

```sh
# 从项目目录
dsh plugin --profile <profile> add .

# 或从父目录
dsh plugin --profile <profile> add ./__PROJECT_NAME__
```

首次使用会初始化 profile（以 `@deepseek-ai/dsh-base` 作为第一个组合包），pnpm 链接该项目，`dsh` 检测到 `dsh.bundle` 声明后将其追加进 `dsh.profile.bundles`。之后：

```sh
dsh --profile <profile> --dump-config  # 验证组合后的配置层
dsh --profile <profile>                # 启动
```

也可以发布到 npm（`npm publish` 会先执行 `prepare` 构建）后，用 `dsh plugin --profile <profile> add __PACKAGE_NAME__` 安装。

## 配置

在 profile 的 `cordis.patch.yml`（或 `--patch` 覆盖层）中覆盖本插件的配置，schema 会校验并填充默认值：

```yaml
- insert:
    - id: __PLUGIN_ID__
      name: __PACKAGE_NAME__   # 或开发时指向 src/index.ts 的绝对路径
      config:
        greeting: 'Hi there'
        excited: true
```

修改 `config` 会触发插件热替换：框架卸载旧实例并加载新实例，由于所有注册都属于 effect 会自动清理，不会残留旧注册。

## 依赖说明

- `@deepseek-ai/cordis`、`@deepseek-ai/dsh-tools`：运行时由 Harness 宿主提供（peerDependencies），本地类型检查由 devDependencies 满足。
- `@deepseek-ai/schemastery`：运行时依赖（schema 在插件加载时执行校验）。
