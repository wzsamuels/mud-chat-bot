// MarkovGenerator.js: client for markov-api.
// MARKOV_API is its generate endpoint, e.g. http://127.0.0.1:5001/generate.
// Personas are defined by the API (its personas.json); GET /personas lists them.

import { MARKOV_API } from './config.js'
import { logError } from './utils.js';

const MAX_TOKENS = 30;

class MarkovGenerator {
  #persona

  constructor(persona = 'modern') {
    this.#persona = persona;
  }

  commands = {
    status: () => this.status(),
    markov_persona: (args) => this.updatePersona(args),
  };

  async #personas() {
    const response = await fetch(new URL('personas', MARKOV_API));
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return response.json(); // { default, personas: [{ name, corpora, chaos }] }
  }

  status() {
    return [
      `Current AI: Markov`,
      `Current persona: ${this.#persona}`,
      `Current prompt: N/A`,
      `Current temperature: N/A`,
    ];
  }

  async updatePersona(newPersona) {
    let available;
    try {
      available = (await this.#personas()).personas.map((p) => p.name);
    } catch (error) {
      logError(error, 'Markov personas');
      return [`[ERROR]: Couldn't reach the Markov API to list personas.`];
    }

    const name = available.find((p) => p.toLowerCase() === newPersona?.trim().toLowerCase());
    if (!name) {
      return [`[ERROR]: ${newPersona || '(none)'} is not a valid persona. Try one of: ${available.join(', ')}.`];
    }
    this.#persona = name;
    return [`Persona updated to ${name}`];
  }

  async generateReply(userPrompt, maxTokens = MAX_TOKENS) {
    const payload = {
      prompt: userPrompt,
      persona: this.#persona,
      max_new_tokens: maxTokens,
    };
    try {
      const response = await fetch(MARKOV_API, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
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
