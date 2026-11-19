import type { PluginModule } from '@opencode-ai/plugin';
import { createPlugin } from './connector.js';

export default { id: 'qwen-subscription', server: createPlugin() } satisfies PluginModule;
