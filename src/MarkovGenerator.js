// MarkovGenerator.js: client for markov-api.
// MARKOV_API is its generate endpoint, e.g. http://127.0.0.1:5001/generate.
// Personas are presets defined by the API (its personas.json). @weights and
// @chaos override the current persona's settings. GET /personas lists the
// personas and the corpora that can be mixed.
// The settings are shared by everyone and saved in data/markov.json.

import fs from 'fs';
import path from 'path';
import { MARKOV_API } from './config.js'
import { logError } from './utils.js';

const SETTINGS_FILE_PATH = path.join(process.cwd(), 'data', 'markov.json');
const MAX_TOKENS = 30;
const MAX_WEIGHT = 1000; // the API's limit

const UNREACHABLE = `[ERROR]: Couldn't reach the Markov API.`;

function formatWeights(corpora) {
  return Object.entries(corpora).map(([name, weight]) => `${name}=${weight}`).join(' ');
}

// "0.4" -> 0.4; null for anything that isn't a plain non-negative number.
function parseNumber(text) {
  return /^(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null;
}

class MarkovGenerator {
  #persona
  #corpora = null; // { name: weight }, or null to use the persona's
  #chaos = null; // 0-1, or null to use the persona's

  constructor(persona = 'modern') {
    this.#persona = persona;
    this.#loadSettings();
  }

  commands = {
    status: () => this.status(),
    markov_persona: (args) => this.updatePersona(args),
    weights: (args) => this.updateWeights(args),
    chaos: (args) => this.updateChaos(args),
  };

  // { default, corpora: [name], personas: [{ name, corpora, chaos }] },
  // or null (logged) if the API can't be reached.
  async #fetchInfo() {
    try {
      const response = await fetch(new URL('personas', MARKOV_API));
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      logError(error, 'Markov personas');
      return null;
    }
  }

  // The settings in effect: the persona's, with any overrides applied. Like the
  // API, falls back to the default persona if the current one no longer exists.
  #effective(info) {
    const find = (name) => info.personas.find((p) => p.name === name);
    const persona = find(this.#persona) ?? find(info.default);
    return {
      corpora: this.#corpora ?? persona?.corpora ?? {},
      chaos: this.#chaos ?? persona?.chaos ?? 'default',
    };
  }

  async status() {
    const customized = this.#corpora || this.#chaos !== null;
    const lines = [
      `Current AI: Markov`,
      `Current persona: ${this.#persona}${customized ? ' (customized)' : ''}`,
    ];
    const info = await this.#fetchInfo();
    if (!info) return [...lines, UNREACHABLE];
    const { corpora, chaos } = this.#effective(info);
    return [...lines, `Current weights: ${formatWeights(corpora)}`, `Current chaos: ${chaos}`];
  }

  // Load a preset, dropping any @weights and @chaos overrides.
  async updatePersona(newPersona) {
    const info = await this.#fetchInfo();
    if (!info) return [UNREACHABLE];

    const wanted = newPersona?.trim().toLowerCase();
    const persona = info.personas.find((p) => p.name.toLowerCase() === wanted);
    if (!persona) {
      const available = info.personas.map((p) => p.name).join(', ');
      return [`[ERROR]: ${newPersona || '(none)'} is not a valid persona. Try one of: ${available}.`];
    }
    this.#persona = persona.name;
    this.#corpora = null;
    this.#chaos = null;
    this.#saveSettings();
    return [`Persona updated to ${persona.name} (weights: ${formatWeights(persona.corpora)}, chaos: ${persona.chaos})`];
  }

  // "soda=3 gutenberg=1" replaces the whole mix; no arguments shows it.
  async updateWeights(args) {
    const info = await this.#fetchInfo();
    if (!info) return [UNREACHABLE];

    if (!args) {
      return [
        `Current weights: ${formatWeights(this.#effective(info).corpora)}`,
        `Available: ${info.corpora.join(', ')}. Set them with e.g. @weights ${info.corpora.slice(0, 2).map((c, i) => `${c}=${3 - 2 * i}`).join(' ')}`,
      ];
    }

    const corpora = {};
    for (const part of args.replace(/\s*=\s*/g, '=').split(/[\s,]+/).filter(Boolean)) {
      const [name, value, ...extra] = part.split('=');
      const weight = parseNumber(value ?? '');
      if (extra.length > 0 || weight === null || weight > MAX_WEIGHT) {
        return [`[ERROR]: Couldn't read "${part}". Use corpus=weight, with a weight from 0 to ${MAX_WEIGHT}.`];
      }
      const corpus = info.corpora.find((c) => c.toLowerCase() === name.toLowerCase());
      if (!corpus) {
        return [`[ERROR]: ${name || '(none)'} is not a valid corpus. Try: ${info.corpora.join(', ')}.`];
      }
      corpora[corpus] = weight;
    }
    if (!Object.values(corpora).some((weight) => weight > 0)) {
      return [`[ERROR]: At least one weight must be above 0.`];
    }

    this.#corpora = corpora;
    this.#saveSettings();
    return [`Weights updated: ${formatWeights(corpora)}`];
  }

  async updateChaos(args) {
    if (!args) {
      const info = await this.#fetchInfo();
      return [info ? `Current chaos: ${this.#effective(info).chaos}` : UNREACHABLE];
    }
    const chaos = parseNumber(args);
    if (chaos === null || chaos > 1) {
      return [`[ERROR]: Chaos must be a number between 0 and 1.`];
    }
    this.#chaos = chaos;
    this.#saveSettings();
    return [`Chaos updated: ${chaos}`];
  }

  #loadSettings() {
    try {
      if (!fs.existsSync(SETTINGS_FILE_PATH)) return;
      const settings = JSON.parse(fs.readFileSync(SETTINGS_FILE_PATH, 'utf8'));
      this.#persona = settings.persona ?? this.#persona;
      this.#corpora = settings.corpora ?? null;
      this.#chaos = settings.chaos ?? null;
    } catch (error) {
      logError(error, 'Error loading Markov settings');
    }
  }

  #saveSettings() {
    try {
      fs.mkdirSync(path.dirname(SETTINGS_FILE_PATH), { recursive: true });
      const settings = { persona: this.#persona, corpora: this.#corpora, chaos: this.#chaos };
      fs.writeFileSync(SETTINGS_FILE_PATH, JSON.stringify(settings, null, 2), 'utf8');
    } catch (error) {
      logError(error, 'Error saving Markov settings');
    }
  }

  async generateReply(userPrompt, maxTokens = MAX_TOKENS) {
    const payload = {
      prompt: userPrompt,
      persona: this.#persona,
      max_new_tokens: maxTokens,
    };
    if (this.#corpora) payload.corpora = this.#corpora;
    if (this.#chaos !== null) payload.chaos = this.#chaos;
    try {
      const response = await fetch(MARKOV_API, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
      const data = await response.json();
      return [data.response.trim().replace(/(\r\n|\n|\r)/gm, " ")];
    } catch (error) {
      console.error('Error generating reply:', error);
      logError(error, 'Markov reply');
      return [`[ERROR]: Failed to generate reply.`];
    }
  }
}

export default MarkovGenerator
