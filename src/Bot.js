import fs from 'fs';
import path from 'path';

import { logError } from './utils.js';
import MarkovGenerator from './MarkovGenerator.js'
import LLMGenerator from './LLMGenerator.js';
import SLMGenerator from './SLMGenerator.js';

const helpMessage = [ 
  "ChatBot has some commands to extend it's functionality. Not all commands are available for all AI models.",
  "@ai [llm/slm/markov] - Switches the current AI model to either LLM, SLM, or Markov. The default is Markov.",
  "@prompt [prompt] - Set's ChatBot's system prompt to [prompt].",
  "@temp [value] - Sets the temperature for AI responses (0.0 to 2.0).",
  "@random_prompt - LLM only: switches to a random built-in system prompt.",
  "@clear - LLM only: clears ChatBot's recent chat history.",
  "@status - Shows ChatBot's current settings for the active AI model.",
  "@weights [corpus=weight ...] - Markov only: replaces the whole mix of training texts, e.g. @weights soda=3 gutenberg=1. Any left out are dropped. With no arguments, shows the mix and what's available.",
  "@chaos [value] - Markov only: sets how wild replies are (0.0 to 1.0).",
  "@about - Explains how Markov mode works, and what weights and chaos do."
];

const aboutMessage = [
  "Markov mode doesn't understand what you say. It finds some of your words in its training texts, then builds a sentence out from them one word at a time, each time picking a word that appeared next to the same 3 words somewhere in those texts.",
  "Weights set how likely each text is to supply the next word: at soda=3 gutenberg=1, soda has 3 times the pull, though a text that uses those 3 words more often also gets picked more.",
  "Chaos is the chance of matching only 2 words instead of 3, which allows more possible next words: 0 is the most coherent, 1 is the wildest."
];

export class Bot {
  #llm;
  #slm;
  #markov;
  #activeGenerator;

  systemCommands = {
    ai: (args) => this.setGenerator(args),
    help: (args) => helpMessage,
    about: (args) => aboutMessage,
  };

  constructor(generator = 'markov') {
    if (!['llm', 'slm', 'markov'].includes(generator)) {
      throw new Error(`Invalid generator type: ${generator}. Must be either 'llm', 'slm', or 'markov'.`);
    }

    this.#llm = new LLMGenerator();
    this.#slm = new SLMGenerator();
    this.#markov = new MarkovGenerator();

    switch (generator) {
      case 'llm':
        this.#activeGenerator = this.#llm;
        break;
      case 'slm':
        this.#activeGenerator = this.#slm;
        break;
      case 'markov':
        this.#activeGenerator = this.#markov;
        break;
    } 
  }
  
  async generateReply(text) {
    if (text.startsWith('@')) {
      return this.#executeCommand(text);
    }

    return this.#activeGenerator.generateReply(text)
  }

  #executeCommand(text) {
    const commandRegex = /^@(\w+)(?:\s+(.*))?/;
    const match = text.match(commandRegex);
    if (!match) {
      return ["I couldn't parse that command."]
    }
    const cmd = match[1].toLowerCase();
    const args = match[2] ? match[2].trim() : '';

    if(this.systemCommands[cmd]) {
      return this.systemCommands[cmd](args);
    } else if (this.#activeGenerator.commands?.[cmd]) {
      return this.#activeGenerator.commands[cmd](args);
    } else {
      return [`Unknown command for this AI model: @${cmd}`];
    }
  }

  setGenerator(generator) {
    const gen = generator?.toLowerCase().trim();
    console.log(gen)

    if (!gen || (gen !== 'llm' && gen !== 'markov' && gen !== 'slm')) {
      return [`This command requires an argument of either "llm", "markov", or "slm".`];
    }
      
    if (gen === 'markov') {
      this.#activeGenerator = this.#markov;
      return [`Active generator set to Markov.`];
    } else if (gen === 'slm') {
      this.#activeGenerator = this.#slm;
      return [`Active generator set to SLM.`];
    } else {
      this.#activeGenerator = this.#llm;
      return [`Active generator set to LLM.`]
    }
  }
};

export default Bot;