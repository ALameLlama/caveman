import { syncSkills } from './assets.mjs';
import { COMMAND_SOURCES, loadSkillText, parseTomlCommand, readSource } from './sources.mjs';
import {
  buildSystemPrompt,
  createStateStore,
  getSessionState,
  isDisablePrompt,
  savePersistedStates,
  setSessionState,
} from './state.mjs';

const COMMAND_SKILLS = {
  'caveman:compress': 'caveman-compress',
};

export function getSessionKey(input = {}) {
  return input.sessionID || input.sessionId || 'default';
}

export function commandTemplate(skill, args = '') {
  if (skill === 'caveman') {
    const mode = args.trim() || 'full';
    return `Activated caveman skill. Selected level: ${mode}.`;
  }

  return loadSkillText(skill);
}

export function resolveCommandSkill(command = '') {
  return COMMAND_SKILLS[command] || command;
}

export function getCommandName(command) {
  if (typeof command === 'string') {
    return command;
  }

  if (command && typeof command.name === 'string') {
    return command.name;
  }

  return '';
}

export function isOwnedCommand(commandName) {
  return Object.hasOwn(COMMAND_SOURCES, commandName);
}

export function latestUserText(messages = []) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];

    if (message?.role !== 'user' || !Array.isArray(message.content)) {
      continue;
    }

    for (const part of message.content) {
      if (part?.type === 'text' && typeof part.text === 'string') {
        return part.text;
      }
    }
  }

  return '';
}

export function injectPrompt(messages, prompt) {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];

    if (message?.role !== 'user') {
      continue;
    }

    const content = Array.isArray(message.content) ? [...message.content] : [];
    const firstTextIndex = content.findIndex(
      (part) => part?.type === 'text' && typeof part.text === 'string'
    );

    if (firstTextIndex === -1) {
      content.unshift({ type: 'text', text: prompt });
    } else {
      content[firstTextIndex] = {
        ...content[firstTextIndex],
        text: `${prompt}\n\n${content[firstTextIndex].text}`,
      };
    }

    return messages.map((entry, entryIndex) => (
      entryIndex === index ? { ...message, content } : entry
    ));
  }

  return messages;
}

export async function CavemanPlugin(ctx = {}) {
  const env = ctx.env || process.env;
  const store = createStateStore(env);

  await syncSkills({ env });

  return {
    config(config = {}) {
      const commands = { ...(config.command || {}) };

      for (const [name, source] of Object.entries(COMMAND_SOURCES)) {
        const contents = readSource(source);
        commands[name] = source.endsWith('.toml')
          ? parseTomlCommand(contents)
          : { template: contents };
      }

      return { ...config, command: commands };
    },

    async 'installation.updated'() {
      return syncSkills({ env });
    },

    async 'tui.command.execute'(input = {}) {
      const commandName = getCommandName(input.command);

      if (!isOwnedCommand(commandName)) {
        return undefined;
      }

      if (commandName !== 'caveman') {
        return { template: commandTemplate(resolveCommandSkill(commandName), input.args) };
      }

      const sessionID = getSessionKey(input);
      const requestedMode = (input.args || '').trim().toLowerCase();
      const nextState = setSessionState(store, sessionID, {
        enabled: requestedMode ? requestedMode !== 'off' : true,
        mode: requestedMode || 'full',
      });

      savePersistedStates(store, env);

      return { template: commandTemplate('caveman', nextState.mode) };
    },

    async 'experimental.chat.messages.transform'(input = {}) {
      const messages = input.messages || [];
      const sessionID = getSessionKey(input);
      const text = latestUserText(messages);

      if (isDisablePrompt(text)) {
        setSessionState(store, sessionID, { enabled: false });
        savePersistedStates(store, env);
        return { ...input, messages };
      }

      const state = getSessionState(store, sessionID);

      if (!state.enabled) {
        return { ...input, messages };
      }

      return {
        ...input,
        messages: injectPrompt(messages, buildSystemPrompt(state.mode)),
      };
    },
  };
}

export default CavemanPlugin;
