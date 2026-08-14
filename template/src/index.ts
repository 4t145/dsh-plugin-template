import type { Context } from '@deepseek-ai/cordis'
import Schema from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'

/**
 * 插件名称：用于日志、HMR 与 cordis.yml 中的行标识。
 */
export const name = '__PLUGIN_NAME__'

/**
 * 声明插件依赖的服务。Cordis 会等待 `tools` 注册表就绪后才调用 apply()，
 * 因此 apply() 中可以直接使用 ctx.tools 注册工具。
 * 其他可用服务示例：['tools', 'llm', 'cmdlineArgs']。
 */
export const inject = ['tools']

/**
 * 插件配置。Harness 的约定：任何在不同部署中可能需要不同值的参数，
 * 都必须定义为配置字段（在 patch 的 config 中覆盖，或使用 schema 默认值），
 * 不要硬编码。
 */
export interface Config {
  /** 问候语 */
  greeting: string
  /** 是否以大写形式输出（激动模式） */
  excited: boolean
}

/**
 * 与 Config 同名的 Schemastery schema。
 * 插件加载时 Cordis 用它校验配置，并填充未提供字段的默认值。
 * 注意：不要导出普通对象作为 Config，它不满足 Cordis 要求的 Standard Schema 接口。
 */
export const Config: Schema<Config> = Schema.object({
  greeting: Schema.string().default('Hello'),
  excited: Schema.boolean().default(false),
})

export function apply(ctx: Context, config: Config) {
  // 通过 ctx 注册的一切（事件监听、工具、定时器）在插件卸载时都会自动清理，
  // 无需手动 removeListener / clearInterval。
  ctx.tools.register(defineTool({
    name: 'greet',
    description: 'Greet someone by name.',
    parameters: {
      name: { type: 'string', required: true, description: 'The name to greet' },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args) {
      const text = `${config.greeting}, ${args.name}!`
      return config.excited ? text.toUpperCase() : text
    },
  }))

  // 需要手动清理的资源（如网络连接），用 ctx.effect 告诉框架如何清理：
  // ctx.effect(() => {
  //   const timer = setInterval(() => console.log('heartbeat'), 5000)
  //   return () => clearInterval(timer)
  // })

  console.log(`[${name}] plugin loaded (greeting: ${config.greeting})`)
}
